import { ChangeDetectionStrategy, Component, HostListener, computed, input, output } from '@angular/core';
import { saveBlocked, type EditorMode, type EditorShellState } from '@coolms/ui-client';
import { CmsSplitButtonComponent, type SplitButtonItem } from '../split-button/cms-split-button.component';

/** What a press in the bar asks of its host; the host runs the editor shell core with it. */
export type EditorBarCommand = 'save' | 'save-and-close' | 'save-as' | 'close' | { readonly mode: EditorMode };

/**
 * An editor's bar: the file's name, why it is read-only when it is, the switch between reading and editing
 * (where the person may edit), Save as a split button (Save and close, Save as behind its arrow, each refusal with
 * its reason), and Close. Esc closes, unless a menu or popup inside the editor takes it first. It draws the editor
 * shell's state and hands every press to its host.
 */
@Component({
    selector: 'cms-editor-bar',
    standalone: true,
    imports: [CmsSplitButtonComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <header class="cms-editor-bar" data-test="cms-editor-bar">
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
            @if (state().mode !== 'refused') {
                <cms-split-button label="Save" variant="primary" menuLabel="More ways to save"
                                  data-test="cms-editor-bar-save"
                                  [items]="saveItems()" [primaryReason]="blocked()" [busy]="state().saving"
                                  (primary)="pressed.emit('save')" (chosen)="onChosen($event)" />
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
            .cms-editor-bar__mode .cms-btn, .cms-editor-bar__close { min-width: 40px; min-height: 40px; }
        }
        .cms-editor-bar__name { font-weight: 600; color: var(--cms-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cms-editor-bar__reason { color: var(--cms-text-secondary); font-size: .875rem; }
        .cms-editor-bar__space { flex: 1; }
        .cms-editor-bar__mode { display: inline-flex; gap: 2px; }
        .cms-editor-bar__mode [aria-pressed='true'] { background: var(--cms-selected-light); color: var(--cms-selected-text); }
    `],
})
export class CmsEditorBarComponent {
    readonly state = input.required<EditorShellState>();
    /** Why Save as cannot run with this editor, or null when it can. */
    readonly saveAsReason = input<string | null>(null);
    readonly pressed = output<EditorBarCommand>();

    /** Why Save cannot run now (the split button's reason), or null. */
    protected readonly blocked = computed(() => saveBlocked(this.state()));
    /** Save and close shares Save's reason; Save as runs wherever the file is read, but not while a save runs. */
    protected readonly saveItems = computed((): SplitButtonItem[] => [
        { id: 'save-close', label: 'Save and close', disabledReason: this.blocked() },
        { id: 'save-as', label: 'Save as...', disabledReason: this.state().saving ? 'Saving...' : this.saveAsReason() },
    ]);

    protected onChosen(id: string): void {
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
