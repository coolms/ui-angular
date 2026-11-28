import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    ElementRef,
    Injector,
    afterRenderEffect,
    computed,
    inject,
    input,
    output,
    signal,
} from '@angular/core';
import { ContextMenuService, type ContextMenuItem } from '../../context-menu/context-menu.service';
import { iconForName } from '../icons/bootstrap-icons';
import { SectionRowFit, type SectionPlan } from './section-fit';

/** One of a section's declared actions, as the section header draws it. */
export interface SectionHeadAction {
    id: string;
    label: string;
    /** A Bootstrap Icons name without its prefix. */
    icon?: string;
    danger?: boolean;
    disabled?: boolean;
    /** The server's sentence for a disabled action, as given. */
    reason?: string;
    /** Running: drawn disabled, its busy words in place of its label. */
    busy?: boolean;
    busyLabel?: string;
    /** Allowed once the session is elevated: drawn with a lock; the choice is emitted as usual. */
    locked?: boolean;
    /**
     * The server's giving-way priority: 0 kept in More at every width (a destructive action, say); any other number
     * gives way before a higher one, actions of one number together; none, after every numbered one, the last first.
     */
    overflow?: number;
}

/** The section's primary action; with entries, a split button whose menu lists them. */
export interface SectionHeadPrimary extends SectionHeadAction {
    menu?: SectionHeadAction[];
    /** The split menu button's accessible name. */
    menuLabel?: string;
}

let nextId = 0;

/**
 * The giving-way unit of each of the other actions, 1 first to go: the numbered ones by their number, lower first, one
 * number one unit; then the unnumbered, the last declared first, each its own unit. Menu-only ones (0) have none.
 */
export function givingWayUnits(actions: readonly SectionHeadAction[]): ReadonlyMap<string, number> {
    const numbered = [...new Set(actions.map((a) => a.overflow).filter((n): n is number => n !== undefined && n !== 0))].sort((x, y) => x - y);
    const units = new Map<string, number>();
    for (const a of actions) if (a.overflow !== undefined && a.overflow !== 0) units.set(a.id, numbered.indexOf(a.overflow) + 1);
    const plain = actions.filter((a) => a.overflow === undefined).reverse();
    plain.forEach((a, i) => units.set(a.id, numbered.length + i + 1));

    return units;
}

/**
 * A header's actions on its one line: the other actions as buttons, then the one primary (filled; a split button when
 * it has entries), then More while it holds two or more, a disabled action kept with its reason. Where the line has no
 * room (section-fit) they give way in steps: the other actions as their icons alone, then the primary as its icon,
 * keeping its accent; then the other actions into More, the lowest priority first, never one alone; the primary last.
 * An action as its icon alone has its label as its tooltip and accessible name. An action the server keeps in More
 * (`overflow` 0) is there at every width, unless it would be alone there: then it is a button.
 */
@Component({
    selector: 'cms-section-actions',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        role: 'toolbar',
        '[attr.aria-label]': 'toolbarLabel() || null',
        '(keydown)': 'onKey($event)',
        '(focusin)': 'onFocus($event)',
    },
    template: `
        @for (a of others(); track a.id) {
            <button type="button" class="cms-btn cms-section-head__other" [class.cms-section-head__other--danger]="a.danger"
                    data-action="other" [attr.data-action-id]="a.id" [attr.data-unit]="units().get(a.id)"
                    [attr.data-has-icon]="a.icon ? '' : null"
                    [attr.aria-disabled]="isOff(a) ? 'true' : null"
                    [attr.title]="otherTooltip(a)"
                    (click)="choose(a)">
                @if (a.icon) {
                    <i [class]="'bi bi-' + a.icon" data-part="icon" aria-hidden="true"></i>
                }
                <span class="cms-section-head__label">{{ labelOf(a) }}</span>
                @if (a.locked) {
                    <i class="bi bi-lock-fill cms-section-head__lock" aria-hidden="true"></i>
                }
            </button>
        }
        @for (a of menuOnly(); track a.id) {
            <button type="button" class="cms-btn cms-section-head__other cms-section-head__lone" [class.cms-section-head__other--danger]="a.danger"
                    data-action="menu-only" [attr.data-action-id]="a.id" [attr.data-has-icon]="a.icon ? '' : null"
                    [attr.aria-disabled]="isOff(a) ? 'true' : null"
                    [attr.title]="loneTooltip(a)"
                    (click)="choose(a)">
                @if (a.icon) {
                    <i [class]="'bi bi-' + a.icon" data-part="icon" aria-hidden="true"></i>
                }
                <span class="cms-section-head__label">{{ labelOf(a) }}</span>
            </button>
        }
        @if (primary(); as p) {
            <span class="cms-section-head__primary" [class.cms-section-head__primary--split]="hasMenu()">
                <button type="button" class="cms-btn cms-btn-primary cms-section-head__primary-btn"
                        [class.cms-section-head__primary-btn--icon]="!!p.icon"
                        data-action="primary" [attr.data-action-id]="p.id"
                        [attr.aria-disabled]="isOff(p) ? 'true' : null"
                        [attr.aria-describedby]="p.disabled && p.reason ? uid + '-primary-reason' : null"
                        [attr.title]="tooltip()"
                        (click)="choose(p)">
                    @if (p.icon) {
                        <i class="bi" [class]="'bi bi-' + p.icon" data-part="icon" aria-hidden="true"></i>
                    }
                    <span class="cms-section-head__label">{{ labelOf(p) }}</span>
                    @if (p.locked) {
                        <i class="bi bi-lock-fill cms-section-head__lock" aria-hidden="true"></i>
                    }
                </button>
                @if (hasMenu()) {
                    <button #split type="button" class="cms-btn cms-btn-primary cms-section-head__split"
                            data-action="primary-menu" aria-haspopup="menu"
                            [attr.aria-expanded]="menuOwner() === 'primary'"
                            [attr.aria-label]="p.menuLabel ?? p.label"
                            (click)="openMenu(split, 'primary')">
                        <i class="bi bi-chevron-down" aria-hidden="true"></i>
                    </button>
                }
                @if (p.disabled && p.reason) {
                    <span class="cms-section-head__reason" [id]="uid + '-primary-reason'">{{ p.reason }}</span>
                }
            </span>
        }
        @if (drawMore()) {
            <button #moreBtn type="button" class="cms-section-head__more" data-action="more"
                    aria-haspopup="menu"
                    [attr.aria-expanded]="menuOwner() === 'more'"
                    [attr.aria-label]="moreLabel()" [attr.title]="moreLabel()"
                    (click)="openMenu(moreBtn, 'more')"
                    (keydown.arrowdown)="$event.preventDefault(); openMenu(moreBtn, 'more')"
                    (keydown.arrowup)="$event.preventDefault(); openMenu(moreBtn, 'more', 'last')">
                <i class="bi" [class]="'bi bi-' + moreIcon" aria-hidden="true"></i>
            </button>
        }
    `,
    styles: [`
        :host { display: contents; }
        .cms-section-head__primary { display: inline-flex; align-items: center; position: relative; }
        .cms-section-head__primary-btn { display: inline-flex; align-items: center; gap: var(--cms-space-2, 8px); }
        .cms-section-head__primary--split .cms-section-head__primary-btn { border-start-end-radius: 0; border-end-end-radius: 0; }
        .cms-section-head__split { border-start-start-radius: 0; border-end-start-radius: 0; margin-inline-start: 1px; padding-inline: var(--cms-space-2, 8px); }
        .cms-section-head__primary-btn[aria-disabled='true'] { opacity: .55; cursor: not-allowed; }
        .cms-section-head__lock { font-size: .75em; }
        .cms-section-head__other { display: inline-flex; align-items: center; gap: var(--cms-space-2, 8px); position: relative; }
        .cms-section-head__other[aria-disabled='true'] { opacity: .55; cursor: not-allowed; }
        .cms-section-head__other--danger { color: var(--cms-danger-text); }
        /* In More. */
        .cms-section-head__other[data-gone] { display: none; }
        /* A menu-only action is a button only where it would be alone in More. */
        .cms-section-head__lone { display: none; }
        :host-context([data-lone]) .cms-section-head__lone { display: inline-flex; }
        /* Its icon alone: the label is kept for assistive technology, and is its tooltip. */
        .cms-section-head__other[data-bare],
        :host-context([data-primary-bare]) .cms-section-head__primary-btn--icon { padding-inline: var(--cms-space-2, 8px); }
        .cms-section-head__other[data-bare] .cms-section-head__label,
        :host-context([data-primary-bare]) .cms-section-head__primary-btn--icon .cms-section-head__label {
            position: absolute;
            clip: rect(0 0 0 0);
            width: 1px;
            height: 1px;
            overflow: hidden;
        }
        :host-context([data-primary-moved]) .cms-section-head__primary { display: none; }
        .cms-section-head__reason {
            position: absolute;
            clip: rect(0 0 0 0);
            width: 1px;
            height: 1px;
            overflow: hidden;
        }
        .cms-section-head__more { display: none; }
        :host-context([data-menu]) .cms-section-head__more {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: var(--cms-control-height-md);
            height: var(--cms-control-height-md);
            border: 0;
            border-radius: var(--cms-radius-md, 6px);
            background: transparent;
            color: var(--cms-text-muted);
            cursor: pointer;
        }
        @media (hover: hover) and (pointer: fine) {
            .cms-section-head__more:hover { background: var(--cms-btn-hover-bg); }
        }
        .cms-section-head__more:focus-visible { outline: 2px solid var(--cms-focus-ring); outline-offset: 1px; }
    `],
})
export class CmsSectionActionsComponent {
    readonly primary = input<SectionHeadPrimary | null>(null);
    /** The other declared actions, in the tree's order: buttons while they fit, the menu-only ones in More. */
    readonly secondary = input<SectionHeadAction[] | null>(null);
    /** The former name of `secondary`, read when `secondary` is not given; kept for one release. */
    readonly more = input<SectionHeadAction[]>([]);
    private readonly declared = computed(() => this.secondary() ?? this.more());
    /** More's accessible name and tooltip, from the host's catalogue. */
    readonly moreLabel = input<string>('More actions');
    /** The toolbar's accessible name: the header's title. */
    readonly toolbarLabel = input<string>('');
    /** The id of the action chosen: the primary, one of its entries, or one of More's. A disabled or busy one emits nothing. */
    readonly action = output<string>();

    private readonly injector = inject(Injector);
    /** The header's line; none where the actions are drawn outside a header. */
    private readonly fit = inject(SectionRowFit, { optional: true });
    private readonly plan = computed<SectionPlan>(() => this.fit?.plan() ?? { fit: 0, bare: 0, primaryBare: false, moved: 0, primaryMoved: false });
    protected readonly others = computed(() => this.declared().filter((a) => a.overflow !== 0));
    protected readonly menuOnly = computed(() => this.declared().filter((a) => a.overflow === 0));
    protected readonly units = computed(() => givingWayUnits(this.others()));
    private readonly menuService = signal<ContextMenuService | null>(null);
    protected readonly uid = `cms-section-head-${++nextId}`;
    protected readonly moreIcon = iconForName('three-dots') ?? 'three-dots';
    protected readonly hasMenu = computed(() => (this.primary()?.menu ?? []).length > 0);
    private readonly opened = signal<'primary' | 'more' | null>(null);
    /** Which of these menus is open, if one is. */
    protected readonly menuOwner = computed(() => (this.menuService()?.menu()?.owner === this ? this.opened() : null));

    /** More holds the primary once nothing else is left to give way. */
    private readonly holdsPrimary = computed(() => this.plan().primaryMoved && this.primary() !== null);
    /** More is drawn only where two or more actions could be in it (it never holds one); the row's plan says whether it shows. */
    protected readonly drawMore = computed(() => this.declared().length + (this.primary() !== null ? 1 : 0) >= 2);
    /** The primary's reason while it is disabled; for its icon alone, its label first. */
    protected readonly tooltip = computed(() => {
        const p = this.primary();
        if (p === null) return null;
        const reason = p.disabled && p.reason ? p.reason : null;
        if (!this.plan().primaryBare || !p.icon) return reason;
        const label = this.labelOf(p);

        return reason === null ? label : `${label}: ${reason}`;
    });

    private readonly hostEl = inject<ElementRef<HTMLElement>>(ElementRef);
    /** The action that holds the toolbar's one Tab stop. */
    private current: HTMLElement | null = null;

    constructor() {
        const view = inject(ChangeDetectorRef);
        this.fit?.onChange(() => {
            view.detectChanges();
            this.tabStops();
        });
        afterRenderEffect(() => {
            this.declared();
            this.primary();
            this.plan();
            this.tabStops();
        });
    }

    /** The actions drawn now, in the row's order. */
    private shown(): HTMLElement[] {
        // The host is display: contents; its buttons are its children in the row.
        return Array.from(this.hostEl.nativeElement.querySelectorAll<HTMLElement>('button'))
            .filter((b) => b.getClientRects().length > 0);
    }

    /** One Tab stop: the action last focused while it is drawn, else the first. */
    private tabStops(): void {
        const shown = this.shown();
        if (this.current === null || !shown.includes(this.current)) this.current = shown[0] ?? null;
        for (const b of Array.from(this.hostEl.nativeElement.querySelectorAll<HTMLElement>('button'))) {
            b.tabIndex = b === this.current ? 0 : -1;
        }
    }

    protected onFocus(event: FocusEvent): void {
        const button = (event.target as HTMLElement | null)?.closest('button');
        if (button instanceof HTMLElement && this.shown().includes(button)) {
            this.current = button;
            this.tabStops();
        }
    }

    /** Left and Right between the actions shown and More, Home and End to the ends. */
    protected onKey(event: KeyboardEvent): void {
        const shown = this.shown();
        const at = shown.indexOf(event.target as HTMLElement);
        if (at < 0) return;
        const to = event.key === 'ArrowRight' ? Math.min(shown.length - 1, at + 1)
            : event.key === 'ArrowLeft' ? Math.max(0, at - 1)
            : event.key === 'Home' ? 0
            : event.key === 'End' ? shown.length - 1
            : null;
        if (to === null) return;
        event.preventDefault();
        shown[to].focus();
    }

    /** The single menu-only button: as its icon alone, its label, then its reason while it is disabled; else the reason alone. */
    protected loneTooltip(a: SectionHeadAction): string | null {
        const reason = a.disabled && a.reason ? a.reason : null;
        if (!a.icon || this.plan().loneBare !== true) return reason;
        const label = this.labelOf(a);

        return reason === null ? label : `${label}: ${reason}`;
    }

    /** As its icon alone, its label, then its reason while it is disabled; else the reason alone. */
    protected otherTooltip(a: SectionHeadAction): string | null {
        const reason = a.disabled && a.reason ? a.reason : null;
        if (!a.icon || (this.units().get(a.id) ?? 0) > this.plan().bare) return reason;
        const label = this.labelOf(a);

        return reason === null ? label : `${label}: ${reason}`;
    }

    protected labelOf(a: SectionHeadAction): string {
        return a.busy && a.busyLabel ? a.busyLabel : a.label;
    }

    protected isOff(a: SectionHeadAction): boolean {
        return a.disabled === true || a.busy === true;
    }

    protected choose(a: SectionHeadAction): void {
        if (this.isOff(a)) return;
        this.action.emit(a.id);
    }

    protected openMenu(button: HTMLElement, which: 'primary' | 'more', focus: 'first' | 'last' = 'first'): void {
        const menu = this.menuService() ?? this.injector.get(ContextMenuService);
        this.menuService.set(menu);
        if (this.menuOwner() === which) {
            menu.close();
            return;
        }
        const primary = this.primary();
        const entries = primary?.menu ?? [];
        const held = this.holdsPrimary() && primary !== null ? [primary, ...entries] : [];
        // In More: the primary when it went, the other actions that went, in their giving-way order, then the menu-only ones.
        const units = this.units();
        const unitOf = (a: SectionHeadAction): number => units.get(a.id) ?? 0;
        const gone = this.others().filter((a) => unitOf(a) <= this.plan().moved).sort((x, y) => unitOf(x) - unitOf(y));
        const lone = this.menuOnly().length === 1 && held.length === 0 && gone.length === 0;
        const actions = which === 'more' ? [...held, ...gone, ...(lone ? [] : this.menuOnly())] : entries;
        const items: ContextMenuItem[] = actions.map((a) => ({
            id: a.id,
            label: this.labelOf(a),
            icon: a.icon ? (iconForName(a.icon) ?? a.icon) : undefined,
            danger: a.danger ?? false,
            disabled: this.isOff(a),
            locked: a.locked ?? false,
            ...(a.disabled === true && a.reason ? { refusal: a.reason } : {}),
        }));
        this.opened.set(which);
        menu.openFrom(button, items, (id) => {
            queueMicrotask(() => this.action.emit(id));
        }, { focus, owner: this });
    }
}
