import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { saveBlocked, type EditorMode, type EditorShellState } from '@coolms/ui-client';
import type { HostedCommand } from '../editor-host/editor-host';
import { CmsSplitButtonComponent, type SplitButtonItem } from '../split-button/cms-split-button.component';

/** Below this width the bar keeps one menu, beside Close, for everything but the mode and Save. */
const NARROW_PX = 640;

/** Where an editor is open: in a window over the page, or in the page's content area. */
export type EditorOpening = 'window' | 'content';

/** What a press in the bar asks of its host; the host runs the editor shell core with it. */
export type EditorBarCommand = 'save' | 'save-and-close' | 'save-as' | 'close' | 'toggle-opening' | { readonly mode: EditorMode };

/**
 * An editor's bar: where the file lives (a trail of links, when the host gives one) and its name, why it is read-only when it is, the switch between reading and editing
 * (where the person may edit), Save as a split button (Save and close, Save as behind its arrow, each refusal with
 * its reason), the editor's downloads in a menu, and Close. Narrow, one menu beside Close holds the downloads, the
 * editor's further commands and the further ways to save. Esc closes, unless a menu or popup inside the editor takes it first. It draws the editor
 * shell's state and hands every press to its host.
 */
@Component({
    selector: 'cms-editor-bar',
    standalone: true,
    imports: [CmsSplitButtonComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <header class="cms-editor-bar" data-test="cms-editor-bar">
            @if (trail().length > 0) {
                <nav class="cms-editor-bar__trail" aria-label="Where the file is" data-test="cms-editor-bar-trail">
                    @for (crumb of trail(); track crumb.href) {
                        <a class="cms-editor-bar__crumb" [href]="crumb.href" (click)="choose($event, crumb.href)">{{ crumb.label }}</a>
                        <span class="cms-editor-bar__sep" aria-hidden="true">/</span>
                    }
                </nav>
            }
            <span class="cms-editor-bar__name" data-test="cms-editor-bar-name">{{ state().name }}</span>
            @if (state().reason; as reason) {
                <span class="cms-editor-bar__reason" data-test="cms-editor-bar-reason">{{ reason }}</span>
            }
            <span class="cms-editor-bar__space"></span>
            @if (state().canEdit) {
                <div class="cms-editor-bar__mode" role="group" aria-label="Mode">
                    <button type="button" class="cms-btn cms-btn-sm" data-test="cms-editor-bar-read"
                            [attr.aria-pressed]="state().mode === 'view'" (click)="pressed.emit({ mode: 'view' })">Read</button>
                    <button type="button" class="cms-btn cms-btn-sm" data-test="cms-editor-bar-edit"
                            [attr.aria-pressed]="state().mode === 'edit'" (click)="pressed.emit({ mode: 'edit' })">Edit</button>
                </div>
            }
            @if (!narrow() && downloads().length > 0) {
                <cms-split-button label="Download" menuLabel="Download" [menuOnly]="true" data-test="cms-editor-bar-download"
                                  [items]="downloads()" (chosen)="onChosen($event)" />
            }
            <!-- No Save at all on a file the person may only read (view only): there is nothing of theirs to save. -->
            @if (state().mode !== 'refused' && state().canEdit) {
                <cms-split-button label="Save" variant="primary" menuLabel="More ways to save"
                                  data-test="cms-editor-bar-save"
                                  [items]="narrow() ? none : saveItems()" [primaryReason]="blocked()" [busy]="state().saving"
                                  (primary)="pressed.emit('save')" (chosen)="onChosen($event)" />
            }
            @if (narrow() && moreItems().length > 0) {
                <cms-split-button class="cms-editor-bar__more" label="" menuLabel="More" menuIcon="bi-three-dots" [menuOnly]="true"
                                  data-test="cms-editor-bar-more" [items]="moreItems()" (chosen)="onChosen($event)" />
            }
            @if (opening(); as opening) {
                <button type="button" class="cms-btn cms-btn-sm" data-test="cms-editor-bar-opening"
                        [attr.aria-pressed]="opening === 'window'"
                        [attr.aria-label]="opening === 'window' ? 'Back into the page' : 'Open in a window'"
                        [title]="opening === 'window' ? 'Back into the page' : 'Open in a window'" (click)="pressed.emit('toggle-opening')">
                    <i class="bi" [class.bi-arrows-angle-contract]="opening === 'window'" [class.bi-arrows-angle-expand]="opening !== 'window'" aria-hidden="true"></i>
                </button>
            }
            <button type="button" class="cms-btn cms-btn-sm cms-editor-bar__close" data-test="cms-editor-bar-close"
                    aria-label="Close" title="Close" (click)="pressed.emit('close')">
                <i class="bi bi-x-lg" aria-hidden="true"></i>
            </button>
        </header>
    `,
    styles: [`
        .cms-editor-bar {
            display: flex; align-items: center; gap: 8px; padding: 8px 12px;
            border-bottom: 1px solid var(--cms-border); background: var(--cms-surface);
        }
        /* Where the bar is as narrow as a phone, why the file is read only stands on a line of its own under it. */
        :host { display: block; container-type: inline-size; }
        @container (max-width: 639px) {
            .cms-editor-bar { flex-wrap: wrap; padding: 4px 8px; }
            .cms-editor-bar__name { flex: 1 1 0; min-width: 0; }
            .cms-editor-bar__space { display: none; }
            .cms-editor-bar__reason { order: 1; flex: 1 0 100%; }
            .cms-editor-bar .cms-editor-bar__trail { display: none; }
            .cms-editor-bar__mode .cms-btn, .cms-editor-bar__close { min-width: 40px; min-height: 40px; }
            :host ::ng-deep :is(.sb-primary, .sb-arrow) { min-width: 40px; min-height: 40px; }
        }
        .cms-editor-bar__name { font-weight: 600; color: var(--cms-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cms-editor-bar__reason { color: var(--cms-text-secondary); font-size: .875rem; }
        .cms-editor-bar__trail { display: inline-flex; align-items: center; gap: 6px; min-width: 0; flex: 0 1 auto; overflow: hidden; white-space: nowrap; }
        .cms-editor-bar__crumb { color: var(--cms-text-secondary); text-decoration: none; overflow: hidden; text-overflow: ellipsis; }
        .cms-editor-bar__crumb:hover { color: var(--cms-text); text-decoration: underline; }
        .cms-editor-bar__sep { color: var(--cms-text-muted); }
        .cms-editor-bar__space { flex: 1; }
        .cms-editor-bar__mode { display: inline-flex; gap: 2px; }
        .cms-editor-bar__mode [aria-pressed='true'] { background: var(--cms-selected-light); color: var(--cms-selected-text); }
    `],
})
export class CmsEditorBarComponent {
    readonly state = input.required<EditorShellState>();
    /** Why Save as cannot run with this editor, or null when it can. */
    readonly saveAsReason = input<string | null>(null);
    /** The hosted editor's own commands, drawn in the bar's menus; a chosen one is run here. */
    readonly commands = input<readonly HostedCommand[]>([]);
    /** Where the editor is open, for the button that moves it between a window and the page; null draws no button. */
    readonly opening = input<EditorOpening | null>(null);
    /** Where the file lives, from the top (Home, the section, each folder), drawn before its name; empty draws none. */
    readonly trail = input<readonly { readonly label: string; readonly href: string }[]>([]);
    readonly pressed = output<EditorBarCommand>();
    /** A trail link was chosen: its address. The host leaves the editor there, asking first if there are changes. */
    readonly trailChosen = output<string>();

    /** A plain click on a trail link is the host's to follow; a click meant for a new tab or window is left alone. */
    protected choose(event: MouseEvent, href: string): void {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        this.trailChosen.emit(href);
    }

    protected readonly narrow = signal(false);
    protected readonly none: readonly SplitButtonItem[] = [];

    /** Why Save cannot run now (the split button's reason), or null. */
    protected readonly blocked = computed(() => saveBlocked(this.state()));
    /** Save and close shares Save's reason; Save as runs wherever the file is read, but not while a save runs. */
    protected readonly saveItems = computed((): SplitButtonItem[] => [
        { id: 'save-close', label: 'Save and close', disabledReason: this.blocked() },
        { id: 'save-as', label: 'Save as...', disabledReason: this.state().saving ? 'Saving...' : this.saveAsReason() },
    ]);

    protected readonly downloads = computed(() => this.commands().filter(c => c.place === 'download').map(itemOf));
    protected readonly moreItems = computed((): SplitButtonItem[] => [
        ...this.downloads(),
        ...this.commands().filter(c => c.place === 'more').map(itemOf),
        ...(this.state().mode === 'refused' || !this.state().canEdit ? [] : this.saveItems()),
    ]);

    constructor() {
        const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        const destroyed = inject(DestroyRef);
        afterNextRender(() => {
            if (typeof ResizeObserver !== 'function') return;
            const observer = new ResizeObserver(entries => {
                const width = entries.at(-1)?.contentRect.width ?? 0;
                if (width > 0) this.narrow.set(width < NARROW_PX);
            });
            observer.observe(element);
            destroyed.onDestroy(() => observer.disconnect());
        });
    }

    protected onChosen(id: string): void {
        this.commands().find(c => c.id === id)?.run();
        if (id === 'save-close') this.pressed.emit('save-and-close');
        if (id === 'save-as') this.pressed.emit('save-as');
    }

    /** Esc closes, unless something inside took it first (a menu or popup marks the key handled). */
    @HostListener('document:keydown.escape', ['$event'])
    protected onEscape(event: Event): void {
        if (event.defaultPrevented) return;
        event.preventDefault();
        this.pressed.emit('close');
    }
}

function itemOf(command: HostedCommand): SplitButtonItem {
    return { id: command.id, label: command.label, disabledReason: command.disabledReason ?? null };
}
