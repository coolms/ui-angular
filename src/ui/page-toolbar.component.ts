import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    input,
    output,
    signal,
    untracked,
    ElementRef,
    afterRenderEffect,
    ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngxs/store';
import { AppConfigState, ElevationService, NaviGraphService, NaviGraphNode, naviAccessOf } from '@coolms/core-angular';
import { capabilityStateOf, refusalPhraseOf } from './capability-state';
import { lockReasonOf, lockTitle, lockWords, selectedCountOf } from './selection-cardinality';
import { selectedCountLabel, selectionNeedOf, shownForSelectionOnly } from '@coolms/ui-client';
import { nodeAvailability } from './node-availability';
import { ContextMenuService, UNWORDED_REASON, type ContextMenuItem } from '../context-menu/context-menu.service';
import { givingWayUnits } from './section-head/cms-section-actions.component';
import { SectionRowFit, type SectionPlan } from './section-head/section-fit';
export interface ToolbarAction {
    id:       string;
    icon:     string;      // Bootstrap Icons name WITHOUT 'bi-': 'upload', 'trash'
    label?:   string;      // shown next to icon
    title?:   string;      // tooltip
    danger?:  boolean;
    primary?: boolean;     // accent-yellow primary styling
    active?:  boolean;     // pressed/active state (view mode buttons)
    disabled?: boolean;
    hidden?:  boolean;     // remove entirely (vs disabled = grayed)
    divider?: boolean;     // render | separator — still needs unique id for @for track
    /**
     * Allowed once the session is elevated: drawn with a lock, and said to a screen reader after the label.
     * The click is emitted as usual -- what a locked action does (ask for elevation, then act on the grant)
     * is the page's.
     */
    locked?:  boolean;
    /** Why it is locked, as the server says it beside the node (`accessReason`); the kit's words when it says none. */
    lockReason?: string;
    /**
     * Why a denied action is disabled, in words -- "not allowed for 2 of 5 selected items" -- shown in its
     * tooltip and said to a screen reader after the label, as a lock's reason is.
     */
    refusal?: string;
    /** A menu button's entries (New): its node's children this context shows, each with its own state. */
    entries?: ToolbarAction[];
    /**
     * Drawn as a split button where the bar draws one (the detail footer): the action on its face, its entries behind
     * the arrow. Where a bar does not, the face acts and the entries are not offered -- never a menu in its place.
     */
    split?: boolean;
    /** The node's giving-way priority in a header (meta.overflow): 0 kept in More at every width; lower gives way first. */
    overflow?: number;
}

/** How many bars have been made: each takes the next number for its ids. */
let toolbarCount = 0;

@Component({
    selector: 'app-page-toolbar',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CommonModule],
    template: `
        @if (hasToolbar()) {
        <div class="page-toolbar" [class.page-toolbar--compact]="compact()" data-section-row data-fit="0">

            <!-- LEFT: action buttons — fixed width, never pushed by breadcrumb or filters -->
            <div class="toolbar-left" role="toolbar" (keydown)="onKey($event)" (focusin)="onFocus($event)">
                @for (action of resolvedLeft(); track action.id) {
                    @if (!action.hidden) {
                        @if (action.divider) {
                            <div class="toolbar-sep"></div>
                        } @else {
                            <button type="button"
                                    class="toolbar-btn"
                                    [class.toolbar-btn--danger]="action.danger"
                                    [class.toolbar-btn--primary]="action.primary"
                                    [class.cms-section-head__primary]="action.primary"
                                    [class.toolbar-btn--lone]="!action.primary && action.overflow === 0"
                                    [class.toolbar-btn--active]="action.active"
                                    [class.toolbar-btn--locked]="action.locked"
                                    [attr.data-action]="action.primary ? 'primary' : action.overflow === 0 ? 'menu-only' : 'other'"
                                    [attr.data-action-id]="action.id"
                                    [attr.data-unit]="action.primary || action.overflow === 0 ? null : units().get(action.id)"
                                    [attr.data-has-icon]="action.icon ? '' : null"
                                    [disabled]="offWithoutReason(action)"
                                    [attr.aria-disabled]="offWithReason(action) ? 'true' : null"
                                    [title]="tooltip(action)"
                                    [attr.aria-label]="action.label ? null : nameOf(action)"
                                    [attr.aria-describedby]="action.locked || action.refusal ? reasonId(action) : null"
                                    [attr.aria-haspopup]="action.entries?.length && !action.split ? 'menu' : null"
                                    [attr.aria-expanded]="action.entries?.length && !action.split ? openEntriesOf() === action.id : null"
                                    (click)="press($event, action)">
                                <span class="toolbar-btn__icon">
                                    <i class="bi" [ngClass]="'bi-' + action.icon" [attr.data-part]="action.icon ? 'icon' : null" aria-hidden="true"></i>
                                    @if (action.locked && action.icon) {
                                        <i class="bi bi-lock-fill toolbar-btn__badge" aria-hidden="true"></i>
                                    }
                                </span>
                                @if (action.label) {
                                    <span class="toolbar-btn__label">{{ action.label }}</span>
                                }
                                @if (action.locked) {
                                    <i class="bi bi-lock-fill toolbar-btn__lock" aria-hidden="true"></i>
                                }
                                @if (action.entries?.length && !action.split) {
                                    <i class="bi bi-chevron-down toolbar-btn__caret" aria-hidden="true"></i>
                                }
                                @if (action.locked || action.refusal) {
                                    <span class="toolbar-btn__sr" [id]="reasonId(action)" aria-hidden="true">{{ reasonPhrase(action) }}</span>
                                }
                            </button>
                        }
                    }
                }
                @if (selectedLabel(); as said) {
                    <span class="toolbar-selected" data-test="toolbar-selected" aria-live="polite">{{ said }}</span>
                    <button type="button" class="toolbar-btn toolbar-btn--clear" data-action="clear-selection" (click)="clearSelection.emit()">Clear</button>
                }
                @if (mayHaveMore()) {
                    <button #moreBtn type="button" class="toolbar-btn toolbar-btn--more" data-action="more"
                            aria-haspopup="menu" [attr.aria-expanded]="openEntriesOf() === MORE"
                            [attr.aria-label]="moreLabel()" [title]="moreLabel()"
                            (click)="openMore(moreBtn)">
                        <i class="bi bi-three-dots" aria-hidden="true"></i>
                    </button>
                }
            </div>

            <!-- BREADCRUMB: can shrink if path is long, text truncates; held at its least before the actions give way -->
            <div class="toolbar-breadcrumb-wrap" data-section-title>
                <ng-content select="[toolbar-breadcrumb]" />
            </div>

            <!-- SPACER: eats all remaining space, pushes right group to edge -->
            <div class="toolbar-spacer"></div>

            <!-- RIGHT: filters + view controls — NEVER moves, always at right edge -->
            <div class="toolbar-right">
                <ng-content select="[toolbar-filters]" />

                @if (hasRightActions()) {
                    <div class="toolbar-sep"></div>
                }

                @for (action of resolvedRight(); track action.id) {
                    @if (!action.hidden) {
                        @if (action.divider) {
                            <div class="toolbar-sep"></div>
                        } @else {
                            <button type="button"
                                    class="toolbar-btn"
                                    [class.toolbar-btn--danger]="action.danger"
                                    [class.toolbar-btn--active]="action.active"
                                    [class.toolbar-btn--locked]="action.locked"
                                    [class.toolbar-btn--primary]="action.primary"
                                    [disabled]="offWithoutReason(action)"
                                    [attr.aria-disabled]="offWithReason(action) ? 'true' : null"
                                    [title]="tooltip(action)"
                                    [attr.aria-label]="action.label && !iconsOnly() ? null : nameOf(action)"
                                    [attr.aria-describedby]="action.locked || action.refusal ? reasonId(action) : null"
                                    [attr.aria-haspopup]="action.entries?.length && !action.split ? 'menu' : null"
                                    [attr.aria-expanded]="action.entries?.length && !action.split ? openEntriesOf() === action.id : null"
                                    (click)="press($event, action)">
                                <span class="toolbar-btn__icon">
                                    <i class="bi" [ngClass]="'bi-' + action.icon" aria-hidden="true"></i>
                                    @if (action.locked && action.icon && !(action.label && !iconsOnly())) {
                                        <i class="bi bi-lock-fill toolbar-btn__badge toolbar-btn__badge--on" aria-hidden="true"></i>
                                    }
                                </span>
                                @if (action.label && !iconsOnly()) {
                                    <span class="toolbar-btn__label">{{ action.label }}</span>
                                }
                                @if (action.locked && action.label && !iconsOnly()) {
                                    <i class="bi bi-lock-fill toolbar-btn__lock" aria-hidden="true"></i>
                                }
                                @if (action.entries?.length && !action.split) {
                                    <i class="bi bi-chevron-down toolbar-btn__caret" aria-hidden="true"></i>
                                }
                                @if (action.locked || action.refusal) {
                                    <span class="toolbar-btn__sr" [id]="reasonId(action)" aria-hidden="true">{{ reasonPhrase(action) }}</span>
                                }
                            </button>
                        }
                    }
                }

                <ng-content select="[toolbar-right-extra]" />
            </div>
        </div>
        } @else if (!compact()) {
        <div class="toolbar-spacer-only"></div>
        }
    `,
    providers: [SectionRowFit],
    styles: [`
        .page-toolbar {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 0;
            min-height: 36px;
            margin-bottom: 8px;
        }

        .toolbar-spacer-only {
            height: 0;
            margin-bottom: 8px;
        }

        /* Left actions: fixed, never shrinks */
        .toolbar-left {
            display: flex;
            align-items: center;
            gap: 2px;
            flex-shrink: 0;
        }

        /* Breadcrumb: shrinks when path is long so right side stays put */
        .toolbar-breadcrumb-wrap {
            flex-shrink: 1;
            min-width: 0;
            overflow: hidden;
        }

        /* Spacer: absorbs all remaining space between breadcrumb and right group */
        .toolbar-spacer {
            flex: 1;
            min-width: 8px;
        }

        /* Right group: fixed to right edge, never shifts */
        .toolbar-right {
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }

        .toolbar-btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 5px 12px;
            border: 1px solid var(--cms-btn-border);
            border-radius: var(--cms-radius);
            background: var(--cms-btn-bg);
            color: var(--cms-btn-text);
            font-size: .8125rem;
            font-weight: 500;
            line-height: 1.5;
            cursor: pointer;
            white-space: nowrap;
            transition: background .1s, border-color .1s, color .1s;
            user-select: none;
        }
        .toolbar-btn:hover:not(:disabled):not([aria-disabled='true']) {
            background: var(--cms-btn-hover-bg);
            border-color: var(--cms-btn-hover-border);
        }
        .toolbar-btn:focus-visible {
            outline: 2px solid var(--cms-focus-ring, #7c4d00);
            outline-offset: 2px;
        }
        .toolbar-btn:disabled,
        .toolbar-btn[aria-disabled='true'] { opacity: .45; cursor: not-allowed; }
        /* A menu button: the caret after its label says it opens its entries. */
        .toolbar-btn__caret { font-size: .625rem; margin-left: 2px; }

        /* Allowed once elevated: a lock after the label ("Rename" and the lock), smaller than the action's icon, in the
           muted text colour whatever the action's own (a danger action's too), centred on the label's line. */
        .toolbar-btn__icon { position: relative; display: inline-flex; align-items: center; }
        .toolbar-btn .bi.toolbar-btn__lock { font-size: .625rem; line-height: 1; margin-left: -2px; color: var(--cms-text-muted); }
        /* A button down to its icon: the lock as a small badge on the icon's top end corner, on the bar's ground. */
        .toolbar-btn .bi.toolbar-btn__badge {
            display: none;
            position: absolute;
            top: -5px;
            right: -6px;
            padding: 1px;
            border-radius: 50%;
            background: var(--cms-surface);
            color: var(--cms-text-muted);
            font-size: .5rem;
            line-height: 1;
        }
        .toolbar-btn[data-bare] .bi.toolbar-btn__badge,
        .page-toolbar[data-primary-bare] .toolbar-btn--primary .bi.toolbar-btn__badge,
        .toolbar-btn .bi.toolbar-btn__badge--on { display: block; }
        .toolbar-btn[data-bare] .bi.toolbar-btn__lock,
        .page-toolbar[data-primary-bare] .toolbar-btn--primary .bi.toolbar-btn__lock { display: none; }
        /* The lock's or refusal's meaning, the button's description (aria-describedby): never part of its name. */
        .toolbar-btn__sr {
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            margin: -1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
            border: 0;
        }

        .toolbar-btn--primary {
            background: var(--cms-accent);
            border-color: var(--cms-accent);
            color: var(--cms-accent-fg);
        }
        .toolbar-btn--primary:hover:not(:disabled):not([aria-disabled='true']) {
            background: var(--cms-accent-hover);
            border-color: var(--cms-accent-hover);
        }
        .toolbar-btn--active {
            background: var(--cms-selected-light);
            /* The edge shows the state: the selection's text colour, 6.54:1 or more (the amber was 1.84:1). */
            border-color: var(--cms-selected-text);
            color: var(--cms-selected-text);
        }
        /* An outline button's edge shows it is one: the danger red itself, 3:1 or more on every ground; its label
           the danger TEXT colour, 4.5:1 or more. */
        .toolbar-btn--danger { color: var(--cms-danger-text); border-color: var(--cms-danger); }
        .toolbar-btn--danger:hover:not(:disabled):not([aria-disabled='true']) {
            background: var(--cms-danger-light);
            border-color: var(--cms-danger);
        }
        /* The steps the row gives way in (section-fit): an action as its icon alone, its label kept for a screen reader
           and as its tooltip; an action in More; More drawn only while it holds two or more; a menu-only action a button
           only where it would be alone in More. */
        .toolbar-btn[data-bare] { padding-inline: 8px; }
        .toolbar-btn[data-bare] .toolbar-btn__label,
        .page-toolbar[data-primary-bare] .toolbar-btn--primary .toolbar-btn__label {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip: rect(0, 0, 0, 0);
            white-space: nowrap;
        }
        .page-toolbar[data-primary-bare] .toolbar-btn--primary[data-has-icon] { padding-inline: 8px; }
        .toolbar-btn[data-gone],
        .page-toolbar[data-primary-moved] .toolbar-btn--primary { display: none; }
        .toolbar-btn--more,
        .toolbar-btn--lone { display: none; }
        .page-toolbar[data-menu] .toolbar-btn--more,
        .page-toolbar[data-lone] .toolbar-btn--lone { display: inline-flex; }
        .toolbar-btn--more { padding-inline: 8px; }
        /* The count beside a list's row actions, and its Clear. */
        .toolbar-selected { margin-inline: 8px 2px; color: var(--cms-text-secondary); font-size: .8125rem; white-space: nowrap; }
        .toolbar-sep {
            width: 1px;
            height: 20px;
            background: var(--cms-border);
            margin: 0 2px;
        }
        .bi { font-size: .875rem; line-height: 1; }

        /* Compact mode (notification drawer): icons-only buttons, smaller
           padding and min-height, zero outer margin/padding so the row
           list below begins immediately under the action bar. */
        .page-toolbar--compact {
            min-height: 28px;
            margin: 0;
            padding: 0;
        }
        .page-toolbar--compact .toolbar-btn {
            padding: 3px 6px;
            gap: 0;
        }
        .page-toolbar--compact .bi { font-size: 1rem; }
    `],
})
export class PageToolbarComponent {
    // -- Direct action lists (used when treeSlug is NOT set) ------------------
    leftActions  = input<ToolbarAction[]>([]);
    rightActions = input<ToolbarAction[]>([]);
    /**
     * Compact rendering for narrow hosts (e.g. the 320px notification
     * drawer): hides button labels, shrinks padding and min-height,
     * drops the trailing margin so the toolbar can sit in a tight row.
     * Defaults to false so every existing consumer keeps its current
     * layout.
     */
    compact      = input<boolean>(false);

    /**
     * Render the bar even when it carries no ACTIONS.
     *
     * The visibility test only ever counted actions, so a toolbar whose whole
     * job is to host projected controls -- a search box, a filter, the view
     * switcher -- disappeared along with the last action. Media hid its search
     * and its view switcher the moment its four `view-*` NaviGraph nodes were
     * retired, because those nodes were the only thing keeping the bar alive.
     *
     * Angular gives no way to ask "did anything get projected into this
     * slot?", so the host declares it. Defaults to false: every existing
     * consumer keeps the collapse-when-empty behaviour.
     */
    alwaysShow   = input<boolean>(false);
    /**
     * A list's bar (Dmitry 2026-12-20): drawn always, the row actions on the left always (disabled with why until the
     * count of rows selected fits), "N selected" and Clear beside them, and on the right the list actions (`selection:
     * none`) with the list's own ({@link listActions}). Selecting a row never moves the table under it.
     */
    readonly list        = input<boolean>(false);
    /** The list's own actions at the right end, after the tree's: Reload, Columns. */
    readonly listActions = input<ToolbarAction[]>([]);
    /** Clear was pressed beside "N selected". */
    readonly clearSelection = output<void>();
    /**
     * Draw the view controls at the row's end (the right group) as icons alone. The row's actions no longer take it:
     * one rule for every row of actions (the components contract, pane-toolbar), each showing its icon and label while
     * they fit and giving way in steps.
     */
    iconsOnly    = input<boolean>(false);
    /** More's accessible name and tooltip, from the host's catalogue. */
    readonly moreLabel   = input<string>('More actions');
    actionClick          = output<string>();
    /**
     * Emitted whenever the set of header-positioned actions changes.
     * Consumers bridge these to PageActionsService so they appear in cms-page-header.
     * Only fired when operating in NaviGraph mode (treeSlug is set).
     */
    headerActionsChanged = output<ToolbarAction[]>();
    /**
     * Emitted with the tree's title node's label (the node whose meta.action is title), or null when the tree has none:
     * the section's declared title, for its section head.
     */
    titleChanged = output<string | null>();
    /** The tree as loaded (empty while it loads or without one): the list page hands it to its grid's row menu. */
    nodesChanged = output<NaviGraphNode[]>();

    // -- NaviGraph self-loading ------------------------------------------------
    /** When set, loads actions from the NaviGraph tree with this slug. */
    readonly treeSlug = input<string | null>(null);
    /** Evaluation context for showWhen / activeWhen conditions. */
    readonly context  = input<Record<string, unknown>>({});

    private readonly store      = inject(Store);
    private readonly menus      = inject(ContextMenuService);
    private readonly naviGraph  = inject(NaviGraphService);
    private readonly elevation  = inject(ElevationService);

    /**
     * The tree is asked again whenever elevation starts or ends, from the same signal the side menu and "Elevated until"
     * follow: the server answers a node's lock per elevation state, so a lock never outlives a grant and comes back as
     * soon as the elevation ends, with no reload.
     */
    private elevatedSeen: boolean | null = null;
    private readonly reaskOnElevation = effect(() => {
        const now = this.elevation.elevated();
        untracked(() => {
            if (this.elevatedSeen !== null && this.elevatedSeen !== now) this.reloadTree();
            this.elevatedSeen = now;
        });
    });
    private readonly destroyRef = inject(DestroyRef);
    private readonly fit        = inject(SectionRowFit);
    private readonly hostEl     = inject<ElementRef<HTMLElement>>(ElementRef);
    /** The owner name of More's menu, beside a menu button's own. */
    protected readonly MORE = '\u0000more';
    private readonly plan = computed<SectionPlan>(() => this.fit.plan());
    /** The action that holds the row's one Tab stop. */
    private current: HTMLElement | null = null;

    /** Nodes loaded from NaviGraph; empty while loading or when treeSlug is null. */
    private readonly toolbarNodes = signal<NaviGraphNode[]>([]);

    constructor() {
        // When treeSlug changes, resolve the graph URL from the manifest and load nodes.
        // store.selectSnapshot is synchronous; loadTree is cached by URL in NaviGraphService.
        effect(() => {
            const slug = this.treeSlug();
            if (!slug) {
                untracked(() => { this.toolbarNodes.set([]); this.nodesChanged.emit([]); });
                return;
            }
            untracked(() => this.loadNodes(slug, false));
        });

        // Notify consumers whenever the header-slot actions change so they can
        // push them to PageActionsService (or any other page-header bridge).
        effect(() => {
            const headerActions = this.resolvedHeader();
            untracked(() => this.headerActionsChanged.emit(headerActions));
        });
        effect(() => {
            const title = this.resolvedTitle();
            untracked(() => this.titleChanged.emit(title));
        });
        // The row's plan changes what is drawn: the tooltips follow, and the one Tab stop stays on a drawn action.
        const view = inject(ChangeDetectorRef);
        this.fit.onChange(() => {
            view.detectChanges();
            this.tabStops();
        });
        afterRenderEffect(() => {
            this.resolvedLeft();
            this.plan();
            this.tabStops();
        });
    }

    /** The giving-way unit of each action that may give way: not the primary, not a menu-only one. */
    protected readonly units = computed(() => givingWayUnits(this.resolvedLeft()
        .filter(a => !a.hidden && !a.divider && !a.primary && a.overflow !== 0)
        .map(a => ({ id: a.id, label: a.label ?? a.id, ...(a.overflow === undefined ? {} : { overflow: a.overflow }) }))));

    /** More is drawn only where two or more actions could be in it (it never holds one); the row's plan says whether it shows. */
    protected readonly mayHaveMore = computed(() => this.resolvedLeft().filter(a => !a.hidden && !a.divider).length >= 2);

    /** More's menu: the primary when it went, then the actions that went in their giving-way order, then the menu-only ones. */
    protected openMore(button: HTMLElement): void {
        if (this.openEntriesOf() === this.MORE) {
            this.menus.close();
            return;
        }
        const left = this.resolvedLeft().filter(a => !a.hidden && !a.divider);
        const units = this.units();
        const plan = this.plan();
        const unitOf = (a: ToolbarAction): number => units.get(a.id) ?? 0;
        const primary = plan.primaryMoved ? left.filter(a => a.primary) : [];
        const gone = left.filter(a => !a.primary && a.overflow !== 0 && unitOf(a) <= plan.moved).sort((x, y) => unitOf(x) - unitOf(y));
        const menuOnly = left.filter(a => !a.primary && a.overflow === 0);
        const lone = menuOnly.length === 1 && primary.length === 0 && gone.length === 0;
        const item = (a: ToolbarAction): ContextMenuItem => ({
            id:       a.id,
            label:    a.label ?? a.title ?? a.id,
            icon:     a.icon,
            danger:   a.danger,
            disabled: a.disabled,
            ...(a.locked ? { locked: true } : {}),
            ...(a.refusal ? { refusal: a.refusal } : {}),
            ...(a.entries?.length ? { children: a.entries.map(item) } : {}),
        });
        this.entriesOwner.set(this.MORE);
        this.menus.openFrom(button, [...primary, ...gone, ...(lone ? [] : menuOnly)].map(item), (id) => this.actionClick.emit(id), { owner: this });
    }

    /** The row's actions drawn now, in order. */
    private shown(): HTMLElement[] {
        return Array.from(this.hostEl.nativeElement.querySelectorAll<HTMLElement>('.toolbar-left > button'))
            .filter(b => b.getClientRects().length > 0);
    }

    /** One Tab stop in the row's actions: the one last focused while it is drawn, else the first. */
    private tabStops(): void {
        const shown = this.shown();
        if (this.current === null || !shown.includes(this.current)) this.current = shown[0] ?? null;
        for (const b of Array.from(this.hostEl.nativeElement.querySelectorAll<HTMLElement>('.toolbar-left > button'))) {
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

    /** The tree's title node's label, its node title when it has no label; null without one. */
    readonly resolvedTitle = computed((): string | null => {
        const node = this.toolbarNodes().find(n => (n.meta['action'] as string | undefined) === 'title');
        if (node === undefined) return null;
        const label = node.meta['label'];
        return typeof label === 'string' && label !== '' ? label : (node.title || null);
    });

    /** True when operating in NaviGraph mode (treeSlug is provided). */
    private readonly usesNaviGraph = computed(() => this.treeSlug() !== null);

    /**
     * Header-slot actions: nodes with meta.position === 'header'.
     * Emitted via headerActionsChanged so consumers can push them to PageActionsService.
     * Empty when not in NaviGraph mode.
     */
    readonly resolvedHeader = computed((): ToolbarAction[] => {
        if (!this.usesNaviGraph()) return [];
        const ctx = this.context();
        return this.toolbarNodes()
            .filter(n =>
                this.naviGraph.isVisible(n, ctx) &&
                (n.meta['position'] as string | undefined) === 'header',
            )
            .map(n => this.nodeToAction(n, ctx));
    });

    /** Left-side toolbar actions: excludes 'header', 'right', and 'context' positions. */
    readonly resolvedLeft = computed((): ToolbarAction[] => {
        if (!this.usesNaviGraph()) return this.leftActions();
        const ctx = this.context();

        return this.trimDividers(this.toolbarNodes()
            .filter(n => {
                const pos = n.meta['position'] as string | undefined;
                if (this.list() && n.meta['type'] !== 'separator' && selectionNeedOf(n.meta) === 'none' && pos !== 'header') return false;
                return this.drawnFor(n, ctx) &&
                    (n.meta['surface'] as string | undefined) !== 'context' &&
                    pos !== 'right' &&
                    pos !== 'header';
            })
            // A node with no short label shows its title: every action in the row has words to show while they fit.
            .map(n => {
                const action = this.nodeToAction(n, ctx);
                return action.label === undefined || action.label === '' ? { ...action, label: n.title || undefined } : action;
            }));
    });

    /**
     * Drop leading, trailing and doubled dividers.
     *
     * A separator groups the actions AROUND it, so once conditions have removed
     * the actions it was separating it is a stray line -- and every tree with
     * contextual actions produces them. The VFS bar had this logic inline; it
     * belongs to whoever renders the bar.
     */
    private trimDividers(actions: ToolbarAction[]): ToolbarAction[] {
        const kept: ToolbarAction[] = [];
        for (const action of actions) {
            if (true !== action.divider) {
                kept.push(action);
                continue;
            }
            if (0 === kept.length) continue;
            if (true === kept[kept.length - 1].divider) continue;
            kept.push(action);
        }
        while (kept.length > 0 && true === kept[kept.length - 1].divider) {
            kept.pop();
        }

        return kept;
    }

    /** Right-side nodes as the tree gives them for this context, dividers included (whether the row is drawn). */
    private readonly rightNodes = computed((): ToolbarAction[] => {
        if (!this.usesNaviGraph()) return this.rightActions();
        const ctx = this.context();
        return this.toolbarNodes()
            .filter(n => {
                const pos = n.meta['position'] as string | undefined;
                const right = pos === 'right'
                    || (this.list() && pos !== 'header' && n.meta['type'] !== 'separator' && selectionNeedOf(n.meta) === 'none');
                return right && this.naviGraph.isVisible(n, ctx) && (n.meta['surface'] as string | undefined) !== 'context';
            })
            .map(n => this.nodeToAction(n, ctx));
    });

    /**
     * Whether a node is drawn for this context. A list's bar draws a row action whose only condition is the selection
     * always (its count enables it or not, so the row stays still); anything else as its showWhen says.
     */
    private drawnFor(n: NaviGraphNode, ctx: Record<string, unknown>): boolean {
        if (this.list() && n.meta['type'] === 'separator') return true;
        if (this.list() && shownForSelectionOnly(n.meta)) {
            const meta = { ...n.meta };
            delete meta['showWhen'];
            return this.naviGraph.isVisible({ ...n, meta }, ctx);
        }
        return this.naviGraph.isVisible(n, ctx);
    }

    /** "3 selected" beside the row actions on a list's bar; null with none selected or on another bar. */
    protected readonly selectedLabel = computed(() => (this.list() ? selectedCountLabel(selectedCountOf(this.context())) : null));

    /**
     * Right-side actions as drawn: a divider left with nothing to separate goes, as on the left. The row itself
     * stays while the tree gives the right side anything, so it does not come and go under the page with a selection.
     */
    readonly resolvedRight = computed((): ToolbarAction[] => {
        const tree = this.usesNaviGraph() ? this.trimDividers(this.rightNodes()) : this.rightActions();
        return this.list() ? [...tree, ...this.listActions()] : tree;
    });

    /** True when at least one right action is visible -- drives the separator between filters and view buttons. */
    readonly hasRightActions = computed(() => this.resolvedRight().some(a => !a.hidden && !a.divider));

    /**
     * True when at least one left or right action is present.
     * Used to hide the toolbar entirely (removing its min-height) when nothing
     * is visible -- e.g. no row selected and no always-on actions.
     * Falls back to legacy inputs so non-NaviGraph callers are unaffected.
     */
    readonly hasAnyAction = computed(() =>
        this.resolvedLeft().length > 0 || this.rightNodes().length > 0,
    );

    /**
     * True when the toolbar should render as a full bar (with min-height + border-bottom).
     * NaviGraph mode: treeSlug set AND at least one action lands IN the bar.
     * Legacy mode: direct leftActions or rightActions inputs are provided.
     * Or the host declared it always renders -- see {@link alwaysShow}.
     *
     * Counting the bar's OWN actions rather than the tree's node count: a tree
     * whose nodes are all `position: header` contributes nothing here -- they are
     * emitted to the page header instead -- and counting nodes rendered an empty
     * bar with a min-height and a border for it. That is the difference between
     * a page that adopts a header-only tree and one that looks like it grew a
     * stray divider.
     */
    readonly hasToolbar = computed(() =>
        this.alwaysShow() || this.list() ||
        (this.treeSlug() !== null && this.hasAnyAction()) ||
        this.leftActions().length > 0 ||
        this.rightActions().length > 0,
    );

    /** The menu button whose entries are open, if one of this row's is. */
    protected readonly openEntriesOf = computed(() => {
        const open = this.menus.menu();
        return open !== null && open.owner === this ? this.entriesOwner() : null;
    });
    private readonly entriesOwner = signal<string | null>(null);

    /**
     * Off with a reason (refused, or unavailable with the server's sentence): `aria-disabled`, still focusable, so the
     * reason -- its tooltip and its description -- reaches the keyboard and a screen reader; pressed, it does nothing.
     */
    protected offWithReason(action: ToolbarAction): boolean {
        return true === action.disabled && undefined !== action.refusal;
    }

    /** Off with nothing to say (busy, say): plainly disabled. */
    protected offWithoutReason(action: ToolbarAction): boolean {
        return true === action.disabled && undefined === action.refusal;
    }

    /** A press: a menu button opens its entries under it; any other action is emitted; one off with a reason, nothing. */
    protected press(event: MouseEvent, action: ToolbarAction): void {
        if (this.offWithReason(action)) return;
        // A split action's face always acts; its entries are the split button's, never a menu here.
        const entries = action.split ? [] : action.entries ?? [];
        if (entries.length === 0) {
            this.actionClick.emit(action.id);
            return;
        }
        if (this.openEntriesOf() === action.id) {
            this.menus.close();
            return;
        }
        this.entriesOwner.set(action.id);
        this.menus.openFrom(event.currentTarget as HTMLElement, entries.map((e): ContextMenuItem => ({
            id:       e.id,
            label:    e.label ?? e.title ?? e.id,
            icon:     e.icon,
            danger:   e.danger,
            disabled: e.disabled,
            ...(e.locked ? { locked: true } : {}),
            ...(e.refusal ? { refusal: e.refusal } : {}),
        })), (id) => this.actionClick.emit(id), { owner: this });
    }

    /** One id per bar, so a reason's element is named for its button alone. */
    private readonly uid = 'cms-toolbar-' + String(++toolbarCount);

    /**
     * Asks the server for the bar's tree again: an action it served locked may be open once the session is elevated, and
     * the other way round. The bar stays as it is until the answer, and when none comes.
     */
    reloadTree(): void {
        const slug = this.treeSlug();
        if (slug) this.loadNodes(slug, true);
    }

    private loadNodes(slug: string, fresh: boolean): void {
        const pattern = this.store.selectSnapshot(AppConfigState.manifest)?.navi?.graphBySlug;
        if (!pattern) return;
        this.naviGraph.loadTree(pattern.replace('{slug}', slug), fresh)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(nodes => { this.toolbarNodes.set(nodes); this.nodesChanged.emit(nodes); });
    }

    /** The id of the element that describes why an action is locked or refused. */
    protected reasonId(action: ToolbarAction): string {
        return this.uid + '-reason-' + action.id.replace(/[^A-Za-z0-9_-]/g, '_');
    }

    /** The button's name where no label is drawn: its title, else its label. */
    protected nameOf(action: ToolbarAction): string | null {
        const name = action.title ?? action.label ?? '';

        return '' === name ? null : name;
    }

    /** The button's tooltip: its title, and for a locked or refused action why it is so. */
    protected tooltip(action: ToolbarAction): string {
        const name = action.title ?? action.label ?? '';
        if (true === action.locked) {
            return lockTitle(name, action.lockReason);
        }

        return undefined !== action.refusal ? name + ': ' + action.refusal : name;
    }

    /** Why a locked or refused action is so: the button's description, the same words as its tooltip's. */
    protected reasonPhrase(action: ToolbarAction): string {
        return true === action.locked ? lockWords(action.title ?? action.label ?? '', action.lockReason) : (action.refusal ?? '');
    }

    /** Converts a NaviGraphNode to a ToolbarAction for rendering. */
    private nodeToAction(node: NaviGraphNode, ctx: Record<string, unknown>): ToolbarAction {
        const meta     = node.meta;
        const actionId = String(meta['action'] ?? node.path);

        const active     = this.evalMetaCondition(meta['activeWhen'], ctx);
        const busy        = this.evalMetaCondition(meta['busyWhen'], ctx);
        // A node naming a `capability` takes its state from the page's subjects:
        // `denied` disables it (it stays put, so the bar does not reflow as the
        // selection changes), `elevate` locks it. No answer leaves it as it was.
        const capability = capabilityStateOf(meta, ctx);
        const denied     = 'denied' === capability;
        // Locked: allowed once the session is elevated, as the page's subjects answer it or as the server serves the
        // node itself (access: elevate); drawn with the lock after its label, never hidden.
        const locked     = 'elevate' === capability || ('denied' !== capability && 'elevate' === naviAccessOf(node));
        // Disabled as the row menu and the row keys read it (node-availability.ts): a denied capability, its disabling
        // conditions (disabledBy, then the disabledWhen triple), busy (an action already running is not pressed twice),
        // the single-row rule, static `disabled`. A node declaring none of them leaves `disabled` undefined -- see below.
        const availability = nodeAvailability(meta, ctx, when => true === this.evalMetaCondition(when, ctx));
        const disabled = availability.declared ? availability.disabled : undefined;
        const label = true === busy && undefined !== meta['busyLabel']
            ? String(meta['busyLabel'])
            : (undefined !== meta['label'] ? String(meta['label']) : undefined);

        // A node with children is a menu button: its entries are the children this context shows. With none shown it
        // is absent, never an empty menu.
        const children = node.children ?? [];
        const entries = children
            .filter(c => this.naviGraph.isVisible(c, ctx) && (c.meta['surface'] as string | undefined) !== 'context')
            // An entry is named by its node's path, which is its alone: a menu's entries can share an action.
            .map(c => ({ ...this.nodeToAction(c, ctx), id: c.path }));

        return {
            id:      actionId,
            icon:    String(meta['icon'] ?? ''),
            label,
            ...(children.length === 0 ? {} : entries.length === 0 ? { hidden: true } : { entries }),
            title:   node.title,
            danger:  Boolean(meta['danger']),
            primary: Boolean(meta['primary']),
            ...(typeof meta['overflow'] === 'number' && Number.isFinite(meta['overflow']) ? { overflow: meta['overflow'] } : {}),
            divider: (meta['type'] as string | undefined) === 'separator',
            active,
            disabled,
            ...(locked ? { locked: true, lockReason: lockReasonOf(node as { accessReason?: unknown }) } : {}),
            // Why it is off: the refusal, the server's sentence for its condition as given, the single-row sentence.
            ...(availability.reason !== null ? { refusal: availability.reason } : {}),
        };
    }

    /**
     * Evaluate one of the node's secondary conditions against the page context.
     *
     * showWhen decides whether an action EXISTS; these decide what state it is
     * in while it does. Same grammar and the same evaluator -- a page that can
     * say when an action applies should not need a second vocabulary to say
     * when it is pressed or busy.
     *
     * `disabledWhen` and `busyWhen` are separate because the reasons are:
     * unavailable is a state of the DRAFT (nothing to save yet), busy is a
     * state of the REQUEST (a save already running), and only the second has
     * something to say in the label. Folding them into one condition makes a
     * button that cannot be saved yet announce "Saving...".
     *
     * Returns undefined when the node declares no such condition, so an action
     * without one keeps ToolbarAction's own defaults rather than being pinned
     * to false.
     */
    private evalMetaCondition(cond: unknown, ctx: Record<string, unknown>): boolean | undefined {
        if (null === cond || typeof cond !== 'object') return undefined;

        return this.naviGraph.matchesShowWhen(cond as Record<string, unknown>, ctx);
    }
}
