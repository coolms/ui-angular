import {
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    computed,
    effect,
    inject,
    input,
    output,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { CdkConnectedOverlay, CdkOverlayOrigin, Overlay } from '@angular/cdk/overlay';
import { FloatingMenus } from '@coolms/core-angular';
import {
    chooseItem,
    clearTyped,
    closeSplitButton,
    createSplitButton,
    focusMoved,
    hasMenu,
    itemEnabled,
    pressKey,
    pressPrimary,
    toggleMenu,
    typeAhead,
    type SplitButtonAnswer,
    type SplitButtonItem,
    type SplitButtonKey,
    type SplitButtonState,
} from '@coolms/ui-client';
import { FLOATING_BELOW_THEN_ABOVE_END } from '../overlay/floating-positions';

export type { SplitButtonItem } from '@coolms/ui-client';

/** How long typed letters are kept for type-ahead before they are forgotten. */
const TYPE_AHEAD_MS = 600;

const KEYS: ReadonlySet<string> = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ', 'Escape', 'Tab']);

let nextId = 0;

/**
 * A split button: the primary action, always one press, and joined to it an arrow opening a menu of the further
 * actions (Save, with Save and close and Save as). The design contract's `split-button`; its state and keys are
 * @coolms/ui-client's split button core, and this draws it.
 *
 *   <cms-split-button label="Save" [items]="saveItems" [primaryReason]="saveBlocked()" [busy]="saving()"
 *       (primary)="save()" (chosen)="run($event)" />
 *
 * A refused primary or item stays pressable and reachable, aria-disabled, its reason as its tooltip and description;
 * pressing it says the reason (to a screen reader, and as `refused` for a host that shows it) and runs nothing, and a
 * refused item keeps the menu open. With no further actions there is no arrow. Busy: the primary keeps its place,
 * says it is running and cannot be pressed twice.
 */
@Component({
    selector: 'cms-split-button',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CdkConnectedOverlay, CdkOverlayOrigin],
    template: `
        <div class="sb" [class.sb--primary]="variant() === 'primary'" [class.sb--with-menu]="withMenu()"
             role="group" [attr.aria-label]="label() || menuLabel()" cdkOverlayOrigin #origin="cdkOverlayOrigin">
            @if (!menuOnly()) {
            <button #primaryBtn type="button" class="sb-primary"
                    data-test="split-primary"
                    [attr.aria-disabled]="refusedPrimary() ? 'true' : null"
                    [attr.aria-busy]="busy() ? 'true' : null"
                    [attr.aria-describedby]="refusedPrimary() ? id + '-primary-reason' : null"
                    [attr.title]="refusedPrimary() ? primaryReason() : null"
                    (click)="onPrimary()">
                @if (busy()) {
                    <span class="sb-spinner" aria-hidden="true"></span>
                }
                <span class="sb-label">{{ label() }}</span>
            </button>
            }
            @if (!menuOnly() && refusedPrimary()) {
                <span class="sb-sr" [id]="id + '-primary-reason'">{{ primaryReason() }}</span>
            }
            @if (withMenu()) {
                <button #arrowBtn type="button" class="sb-arrow" [class.sb-arrow--alone]="menuOnly()"
                        data-test="split-arrow"
                        aria-haspopup="menu"
                        [attr.aria-expanded]="state().open"
                        [attr.aria-controls]="state().open ? id + '-menu' : null"
                        [attr.aria-label]="menuLabel()"
                        [attr.title]="menuLabel()"
                        (click)="onArrow()"
                        (keydown)="onKey($event)">
                    @if (menuOnly() && label() !== '') { <span class="sb-label">{{ label() }}</span> }
                    <i class="bi" [class]="menuIcon()" aria-hidden="true"></i>
                </button>
            }
        </div>

        <ng-template cdkConnectedOverlay
                     [cdkConnectedOverlayOrigin]="origin"
                     [cdkConnectedOverlayOpen]="state().open"
                     [cdkConnectedOverlayPositions]="positions"
                     [cdkConnectedOverlayScrollStrategy]="reposition"
                     [cdkConnectedOverlayPush]="true"
                     (overlayOutsideClick)="onOutside($event)"
                     (detach)="onDetach()">
            <div #menu class="sb-menu" role="menu" tabindex="-1"
                 data-test="split-menu"
                 [id]="id + '-menu'"
                 [attr.aria-label]="menuLabel()"
                 [attr.aria-activedescendant]="activeId()"
                 (keydown)="onKey($event)">
                @for (item of state().items; track item.id; let i = $index) {
                    <div class="sb-item" role="menuitem"
                         [id]="id + '-item-' + i"
                         [attr.data-test]="'split-item-' + item.id"
                         [class.sb-item--active]="state().active === i"
                         [class.sb-item--refused]="!enabled(item)"
                         [attr.aria-disabled]="enabled(item) ? null : 'true'"
                         [attr.aria-describedby]="enabled(item) ? null : id + '-reason-' + i"
                         [attr.title]="enabled(item) ? null : item.label + ': ' + item.disabledReason"
                         (mousedown)="$event.preventDefault()"
                         (click)="onItem(item.id)">
                        <span class="sb-item-label">{{ item.label }}</span>
                        @if (!enabled(item)) {
                            <span class="sb-item-reason" [id]="id + '-reason-' + i">{{ item.disabledReason }}</span>
                        }
                    </div>
                }
            </div>
        </ng-template>

        <span class="sb-sr" aria-live="polite" data-test="split-said">{{ said() }}</span>
    `,
    styles: [`
        :host { display: inline-flex; vertical-align: middle; }
        .sb { display: inline-flex; align-items: stretch; }
        .sb-primary, .sb-arrow {
            display: inline-flex; align-items: center; gap: 6px;
            border: 1px solid var(--cms-btn-border, #868c96);
            background: var(--cms-surface, #fff);
            color: var(--cms-text, #111827);
            font: inherit; font-size: .875rem; line-height: 1.25;
            cursor: pointer;
        }
        .sb-primary { padding: 6px 14px; border-radius: var(--cms-radius, 6px); }
        .sb--with-menu .sb-primary { border-top-right-radius: 0; border-bottom-right-radius: 0; }
        .sb-arrow {
            padding: 6px 8px; margin-left: -1px;
            border-radius: 0 var(--cms-radius, 6px) var(--cms-radius, 6px) 0;
        }
        .sb-arrow--alone { justify-content: center; margin-left: 0; padding: 6px 10px; border-radius: var(--cms-radius, 6px); }
        .sb--primary .sb-primary, .sb--primary .sb-arrow {
            background: var(--cms-accent); border-color: var(--cms-accent);
            color: var(--cms-accent-fg);
        }
        .sb--primary .sb-arrow { border-left-color: var(--cms-accent-hover); }
        .sb-primary:hover, .sb-arrow:hover { background: var(--cms-border-light, #f0f2f5); }
        .sb--primary .sb-primary:hover, .sb--primary .sb-arrow:hover { background: var(--cms-accent-hover); }
        .sb-primary[aria-disabled='true'] { opacity: .55; cursor: default; }
        .sb-primary[aria-busy='true'] { cursor: progress; }
        .sb-primary:focus-visible, .sb-arrow:focus-visible {
            outline: 2px solid var(--cms-focus-ring, #7C4D00); outline-offset: 1px; position: relative;
        }
        .sb-spinner {
            width: 12px; height: 12px; border-radius: 50%;
            border: 2px solid currentColor; border-right-color: transparent;
            animation: sb-spin .8s linear infinite;
        }
        @keyframes sb-spin { to { transform: rotate(360deg); } }
        .sb-menu {
            min-width: 180px; padding: 4px 0;
            background: var(--cms-surface, #fff);
            border: 1px solid var(--cms-border, #e5e7eb);
            border-radius: var(--cms-radius-lg, 10px);
            box-shadow: 0 8px 24px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.06);
            outline: none;
        }
        .sb-item {
            display: flex; flex-direction: column; gap: 2px;
            padding: 8px 16px; font-size: .875rem; cursor: pointer;
            color: var(--cms-text, #111827);
        }
        .sb-item--active { background: var(--cms-border-light, #f0f2f5); }
        .sb-item--refused { cursor: default; }
        .sb-item--refused .sb-item-label { opacity: .45; }
        .sb-item-reason {
            max-width: 280px; white-space: normal;
            font-size: .8125rem; line-height: 1.35;
            color: var(--cms-text-secondary, #525a66);
        }
        .sb-sr {
            position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
            overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
        }
    `],
})
export class CmsSplitButtonComponent {
    /** The primary action's words. */
    readonly label = input.required<string>();
    /** The further actions, in the menu; empty, there is no arrow. */
    readonly items = input<ReadonlyArray<SplitButtonItem>>([]);
    /** Why the primary cannot run now; set, a press says it and runs nothing. */
    readonly primaryReason = input<string | null>(null);
    /** The primary's action is running: it says so and cannot be pressed again. */
    readonly busy = input(false);
    /** The arrow's accessible name and the menu's. */
    readonly menuLabel = input('More actions');
    readonly variant = input<'primary' | 'secondary'>('secondary');
    /** A menu alone: no primary action, the arrow carries the words. */
    readonly menuOnly = input(false);
    /** The icon class of the button that opens the menu. */
    readonly menuIcon = input('bi-chevron-down');

    /** The primary pressed, when it may run. */
    readonly primary = output<void>();
    /** A further action chosen: its id. */
    readonly chosen = output<string>();
    /** A refused primary or item pressed: its reason, for a host that also shows it. */
    readonly refused = output<string>();

    protected readonly id = `cms-split-${nextId++}`;
    protected readonly positions = FLOATING_BELOW_THEN_ABOVE_END;
    protected readonly reposition = inject(Overlay).scrollStrategies.reposition();

    protected readonly state = signal<SplitButtonState>(createSplitButton('', []));
    /** The last reason said, for the live region. */
    protected readonly said = signal('');

    protected readonly withMenu = computed(() => hasMenu(this.state()));
    protected readonly refusedPrimary = computed(() => this.state().primaryReason !== null);
    protected readonly activeId = computed(() => {
        const s = this.state();
        return s.open && s.active !== null ? `${this.id}-item-${s.active}` : null;
    });

    private readonly primaryBtn = viewChild<ElementRef<HTMLButtonElement>>('primaryBtn');
    private readonly arrowBtn = viewChild<ElementRef<HTMLButtonElement>>('arrowBtn');
    private readonly menu = viewChild<ElementRef<HTMLElement>>('menu');
    private typedTimer: ReturnType<typeof setTimeout> | null = null;

    /** One floating element open in the whole app: opening another closes this menu. */
    protected readonly releaseFloating = inject(FloatingMenus).track(
        () => this.state().open,
        () => this.state.update((s) => closeSplitButton(s, null)),
    );

    constructor() {
        // The inputs make the state anew, closed; an open menu closes when its items change under it.
        effect(() => {
            const items = this.items();
            const reason = this.primaryReason();
            untracked(() => this.state.set(createSplitButton(this.label(), items, reason || null)));
        });
        // Focus goes where the core says once the menu closes, and into the menu when it opens.
        effect(() => {
            const s = this.state();
            untracked(() => {
                if (s.open) {
                    queueMicrotask(() => this.menu()?.nativeElement.focus());
                    return;
                }
                if (s.focus === 'arrow') this.arrowBtn()?.nativeElement.focus();
                if (s.focus === 'primary') this.primaryBtn()?.nativeElement.focus();
                if (s.focus !== null) this.state.set(focusMoved(s));
            });
        });
    }

    protected enabled(item: SplitButtonItem): boolean {
        return itemEnabled(item);
    }

    protected onPrimary(): void {
        if (this.busy()) return;
        const [next, answer] = pressPrimary(this.state());
        this.state.set(next);
        this.answer(answer);
    }

    protected onArrow(): void {
        this.state.update(toggleMenu);
    }

    protected onItem(id: string): void {
        const [next, answer] = chooseItem(this.state(), id);
        this.state.set(next);
        this.answer(answer);
    }

    protected onKey(event: KeyboardEvent): void {
        const s = this.state();
        if (KEYS.has(event.key)) {
            if (event.key !== 'Tab') event.preventDefault();
            const [next, answer] = pressKey(s, event.key as SplitButtonKey);
            this.state.set(next);
            this.answer(answer);
            return;
        }
        if (s.open && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault();
            this.state.set(typeAhead(s, event.key));
            if (this.typedTimer !== null) clearTimeout(this.typedTimer);
            this.typedTimer = setTimeout(() => this.state.update(clearTyped), TYPE_AHEAD_MS);
        }
    }

    protected onOutside(event: MouseEvent): void {
        const arrow = this.arrowBtn()?.nativeElement;
        // A press on the arrow toggles by itself; closing here first would reopen it.
        if (arrow && event.target instanceof Node && arrow.contains(event.target)) return;
        this.state.update((s) => closeSplitButton(s, 'arrow'));
    }

    protected onDetach(): void {
        if (this.state().open) this.state.update((s) => closeSplitButton(s, null));
    }

    private answer(answer: SplitButtonAnswer): void {
        switch (answer.kind) {
            case 'primary':
                this.said.set('');
                this.primary.emit();
                return;
            case 'item':
                this.said.set('');
                this.chosen.emit(answer.id);
                return;
            case 'refused':
                // The same reason twice is still said twice: the live region only speaks a change.
                this.said.set(this.said() === answer.reason ? answer.reason + '\u00a0' : answer.reason);
                this.refused.emit(answer.reason);
                return;
            case 'none':
                return;
        }
    }
}
