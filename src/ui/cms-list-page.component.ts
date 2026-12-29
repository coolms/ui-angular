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
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CmsPageHeaderComponent } from './cms-page-header.component';
import { PageToolbarComponent, type ToolbarAction } from './page-toolbar.component';
import { ColumnChooserComponent } from '../datagrid/column-chooser.component';
import { PAGE_CLOSURE } from './state/page-closure';
import { actionIdOf, type BoundGrid, type RowMenuSource } from './row-menu-source';
import { bulkSpecOf, confirmWords, itemUrl, summaryWords, UNSENDABLE, type BulkSpec, type NotDone } from './bulk-action';
import { ConfirmDialogService } from './confirm-dialog.service';
import { CAPABILITIES_CONTEXT_KEY, CAPABILITIES_PARTIAL_CONTEXT_KEY, CAPABILITY_REFUSALS_CONTEXT_KEY, capabilityStateOf } from './capability-state';
import { bulkState, capabilityUrls, capabilityUrlsOfOne, rowsOf, splitByAnswers, type CapabilityRow } from './bulk-capabilities';
import { ToastService } from './toast.service';
import { HttpClient } from '@angular/common/http';
import { ElevationService, ErrorHandlerService, isElevationRefusal, naviAccessOf } from '@coolms/core-angular';
import { firstValueFrom, timeout } from 'rxjs';
import type { NaviGraphNode } from '@coolms/core-angular';

/** For each bar's tree, whether the session was elevated when it was last read: the trees are kept between pages. */
const barReadWhileElevated = new Map<string, boolean>();

/**
 * `<cms-list-page>` -- the single, blessed shell for admin list pages.
 *
 * ## Why this exists
 * Three list-page shapes had drifted across the admin SPA:
 *   1. the mature pattern -- `*-page.component.ts` -> `<cms-list-layout>` ->
 *      `*-list` with `<app-page-toolbar treeSlug>` + grid, wired through
 *      `PageActionsService` (consistent, but ~2 components + 2 YAMLs +
 *      a service bridge of boilerplate per page);
 *   2. hand-rolled self-contained `<cms-page-header>` + grid (no action
 *      bar -- the newest pages, e.g. Forms/Cockpit, skipped the heavy
 *      machinery and looked different as a result);
 *   3. bespoke headers/tables.
 *
 * This component folds the chrome of (1) into ONE host so a list page is
 * a thin template with no `PageActionsService` dance, while keeping the
 * navi-driven action bar available. It owns the things that drifted: the
 * page-header (icon + title + subtitle + actions), the action bar, the
 * host flex layout, and the header<->grid gap. The page just declares its
 * header + drops its `<coolms-datagrid>` in as projected content, so each
 * page keeps its own grid wiring (tree / lazy / live / selection) intact.
 *
 * ## Usage -- direct actions (simplest)
 * ```html
 * <cms-list-page title="Forms" icon="ui-checks-grid"
 *                [actions]="headerActions()" (actionClick)="onAction($event)">
 *   <coolms-datagrid gridId="form:list" [configBaseUrl]="configBaseUrl()"
 *                    [externalData]="gridData()"
 *                    (rowActionTriggered)="onRowAction($event)" />
 * </cms-list-page>
 * ```
 *
 * ## Usage -- navi-driven action bar (replaces the cms-list-layout pattern)
 * ```html
 * <cms-list-page title="Calendars" icon="calendar"
 *                toolbarTreeSlug="navi.toolbar.calendar.calendars"
 *                [toolbarContext]="toolbarContext()"
 *                (actionClick)="onAction($event)">
 *   <coolms-datagrid ... />
 * </cms-list-page>
 * ```
 * When `toolbarTreeSlug` is set the action bar renders from that navi tree
 * and its **header-positioned** actions are surfaced into the page-header
 * automatically (the `headerActionsChanged` bridge that every page used to
 * re-implement is done here, once). A single `(actionClick)` output fires
 * for both header buttons and action-bar buttons, so the page has one
 * handler.
 *
 * ## Projected slots
 *  - default -- the grid (and anything else that is the page body).
 *  - `[header-meta]` -- chips/badges next to the title (forwarded to the header).
 *  - `[toolbar-filters]` / `[toolbar-breadcrumb]` -- forwarded into the
 *    action bar (only rendered when the action bar is shown).
 *
 * ## Host requirement (IMPORTANT)
 * This scaffold's `:host` is a flex column with `flex: 1; min-height: 0`, but
 * that only stretches it when its OWN host (the page component that embeds
 * `<cms-list-page>`) is also a stretching flex column. So every page using
 * this MUST keep:
 * ```
 * styles: [':host { display: flex; flex-direction: column; flex: 1; min-height: 0; }']
 * ```
 * Omit it and the page collapses to content height -- the footer floats up
 * with empty space below instead of pinning to the bottom of the viewport.
 */
/** The list's own Reload, at the bar's right end. */
export const LIST_RELOAD = 'list-reload';

/** The tree of a bar that has not read it yet. */
const NOT_READ: readonly NaviGraphNode[] = [];

/** The states a page itself gives for its selection; none when it gives none. */
function pageStates(context: Readonly<Record<string, unknown>>): Record<string, unknown> {
    const states = context[CAPABILITIES_CONTEXT_KEY];
    return states !== null && typeof states === 'object' && !Array.isArray(states) ? states as Record<string, unknown> : {};
}

/** What a toolbar tree calls the action that reads its list again. */
const RELOAD_ACTIONS: ReadonlySet<string> = new Set(['reload', 'refresh']);

/** Whether a tree brings a Reload that is always there: one of a context menu or of some state only does not count. */
function bringsReload(nodes: readonly NaviGraphNode[]): boolean {
    return nodes.some(n => RELOAD_ACTIONS.has(actionIdOf(n)) && n.isVisible && n.isActive
        && n.meta['showWhen'] === undefined && n.meta['surface'] !== 'context');
}

@Component({
    selector: 'cms-list-page',
    // The title input is drawn as the component's heading; a title attribute left on the host would be a tooltip
    // over everything the component draws.
    host: { '[attr.title]': 'null' },
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CmsPageHeaderComponent, PageToolbarComponent, ColumnChooserComponent],
    template: `
        <cms-page-header
            [title]="title()"
            [icon]="icon()"
            [subtitle]="subtitle()"
            [actions]="resolvedHeaderActions()"
            (actionClick)="onAction($event)">
            <ng-content select="[header-meta]" ngProjectAs="[header-meta]" />
        </cms-page-header>

        <div class="cms-list-page__body">
            @if (showToolbar()) {
                <!-- Hidden, not taken away, while the list is closed: the header's buttons come from the same tree. -->
                <app-page-toolbar [hidden]="closed()"
                    [treeSlug]="toolbarTreeSlug()"
                    [context]="barContext()"
                    [leftActions]="toolbarLeftActions()"
                    [rightActions]="toolbarRightActions()"
                    [list]="toolbarTreeSlug() !== null"
                    [listActions]="listActions()"
                    (clearSelection)="clearSelection()"
                    (actionClick)="onAction($event)"
                    (headerActionsChanged)="naviHeaderActions.set($event)"
                    (nodesChanged)="treeNodes.set($event)">
                    <ng-content select="[toolbar-breadcrumb]" ngProjectAs="[toolbar-breadcrumb]" />
                    <ng-content select="[toolbar-filters]" ngProjectAs="[toolbar-filters]" />
                    <!-- The grid's column picker, at the bar's right end with Reload (it left the table's header). -->
                    @if (columnChoice(); as choice) {
                        <coolms-column-chooser toolbar-right-extra data-test="list-columns"
                            [columns]="choice.columns"
                            [visibleFields]="choice.visibleFields"
                            (columnsChange)="chooseColumns($event)"
                            (resetAll)="resetColumns()" />
                    }
                </app-page-toolbar>
            }
            <ng-content />
        </div>

        @if (footerCount() && !closed()) {
            <div class="cms-list-page__footer">{{ footerCount() }}</div>
        }
    `,
    styles: [`
        :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }

        /* The body owns the header↔content spacing so every list page gets
           the same gap whether or not it has an action bar. When the action
           bar is present it provides its own margin-bottom before the grid;
           when absent, the grid sits one gap below the header's bottom
           border. 8px matches the mature cms-list-layout pages. */
        .cms-list-page__body {
            display: flex;
            flex-direction: column;
            flex: 1;
            min-height: 0;
            padding-top: 8px;
        }

        /* Footer bar — mirrors cms-page-footer's chrome so a migrated page's
           count strip looks identical. Only rendered when footerCount is set. */
        .cms-list-page__footer {
            flex-shrink: 0;
            display: flex;
            align-items: center;
            padding: 6px 20px;
            min-height: 28px;
            border-top: 1px solid var(--cms-border);
            background: var(--cms-surface);
            font-size: .8125rem;
            color: var(--cms-text-secondary);
        }
    `],
})
export class CmsListPageComponent implements RowMenuSource {
    /** Page title shown in the header (required). */
    readonly title = input.required<string>();
    /** Bootstrap Icons name WITHOUT the `bi-` prefix (e.g. 'speedometer2'). */
    readonly icon = input<string>('');
    /** Optional one-line page subtitle under the title. */
    readonly subtitle = input<string>('');

    /**
     * Optional footer-bar text (e.g. "12 calendars"). When non-empty a thin
     * bottom bar renders with this label -- replaces the per-page
     * `PageFooterService` count the mature `cms-list-layout` pages used. Leave
     * blank to omit the footer entirely (the self-contained pages had none).
     */
    readonly footerCount = input<string>('');

    private readonly closure = inject(PAGE_CLOSURE, { optional: true });

    /** The page is closed to the person (its content asks for elevation): the count and the list's own actions are left out. */
    protected readonly closed = computed(() => this.closure?.closed() ?? false);

    /**
     * Header action buttons supplied directly by the page (the simple path).
     * Merged with any navi-tree header-positioned actions when a
     * `toolbarTreeSlug` is also set.
     */
    readonly actions = input<ToolbarAction[]>([]);

    /**
     * When set, renders the navi-driven action bar from this toolbar tree
     * (e.g. 'navi.toolbar.calendar.calendars') and lifts its header-position
     * actions into the page-header automatically.
     */
    readonly toolbarTreeSlug = input<string | null>(null);
    /** `showWhen`/`activeWhen` evaluation context for the toolbar tree. */
    readonly toolbarContext = input<Record<string, unknown>>({});
    /** Direct action-bar buttons (used instead of, or alongside, a tree). */
    readonly toolbarLeftActions = input<ToolbarAction[]>([]);
    readonly toolbarRightActions = input<ToolbarAction[]>([]);

    /** Unified click stream for header buttons AND action-bar buttons. */
    readonly actionClick = output<string>();

    /** Navi-tree header-position actions, captured from the action bar. */
    protected readonly naviHeaderActions = signal<ToolbarAction[]>([]);

    /** The action bar's tree as loaded, for the grid's row menu. */
    protected readonly treeNodes = signal(NOT_READ);

    /** RowMenuSource (a page binds it to its grid: `<coolms-datagrid [rowMenu]="page">`): the bar's tree, while the bar is shown. */
    nodes(): readonly NaviGraphNode[] {
        return this.showToolbar() ? this.treeNodes() : [];
    }

    /** How many rows the bound grid has selected; null until a grid says (then the page's own context stands). */
    private readonly gridSelection = signal<number | null>(null);

    /** The bar's context: the page's, with the bound grid's selection count (`_selectionCount`) when it has one. */
    protected readonly barContext = computed<Record<string, unknown>>(() => {
        const count = this.gridSelection();
        const base = count === null ? this.toolbarContext() : { ...this.toolbarContext(), _selectionCount: count };
        return this.withBulkAnswers(base, count ?? 0);
    });

    /** What the server said of the selected items, per action asked about (empty until it answers). */
    private readonly bulkAnswers = signal<ReadonlyMap<string, readonly CapabilityRow[]>>(new Map());

    /**
     * The context with each answered action's state for the selection: denied only when every selected item is
     * refused, with the server's sentence when they share one. Where the page gives no states of its own, the answers
     * are marked as partial: an action nobody asked about is not a refused one.
     */
    private withBulkAnswers(context: Record<string, unknown>, selected: number): Record<string, unknown> {
        const answers = this.bulkAnswers();
        if (answers.size === 0) return context;
        const own = pageStates(context);
        const states: Record<string, unknown> = { ...own };
        const refusals: Record<string, unknown> = { ...(context[CAPABILITY_REFUSALS_CONTEXT_KEY] as Record<string, unknown> | undefined ?? {}) };
        for (const [action, rows] of answers) {
            const said = bulkState(selected, rows);
            if (said === undefined) continue;
            states[action] = said.state;
            if (said.state === 'denied') refusals[action] = { refused: selected, of: selected, reasonText: said.reasonText };
        }
        return {
            ...context, [CAPABILITIES_CONTEXT_KEY]: states, [CAPABILITY_REFUSALS_CONTEXT_KEY]: refusals,
            ...(Object.keys(own).length === 0 ? { [CAPABILITIES_PARTIAL_CONTEXT_KEY]: true } : {}),
        };
    }

    /** The selection the last ask was for; a newer selection makes an older answer stale. */
    private askedFor = 0;
    private askTimer: ReturnType<typeof setTimeout> | null = null;

    /**
     * Asks the server about the selected items for each bulk action of the bar that names one, and about a single
     * selected row for the actions that take one row, a moment after a change.
     */
    private askAboutSelection(): void {
        if (this.askTimer !== null) clearTimeout(this.askTimer);
        const ask = ++this.askedFor;
        this.askTimer = setTimeout(() => { void this.askNow(ask); }, 250);
    }

    private async askNow(ask: number): Promise<void> {
        const rows = this.grid?.selectedRows() ?? [];
        const actions = [...new Set(this.treeNodes().map(n => bulkSpecOf(n)?.action ?? '').filter(a => a !== ''))];
        const ofOneRow = rows.length === 1 ? this.oneRowActions().filter(a => !actions.includes(a)) : [];
        if (this.gone || rows.length === 0 || actions.length + ofOneRow.length === 0) { this.bulkAnswers.set(new Map()); return; }
        const answers = new Map<string, readonly CapabilityRow[]>();
        await Promise.all([
            ...actions.map(async action => { answers.set(action, await this.answersFor(action, rows)); }),
            this.answersOfOne(ofOneRow, String(rows[0]['id'] ?? '')).then(all => {
                for (const action of ofOneRow) answers.set(action, all.filter(a => a.action === action));
            }),
        ]);
        if (ask === this.askedFor && !this.gone) this.bulkAnswers.set(answers);
    }

    /** The rights named by the actions that take one row, where the page gives no states of its own for them. */
    private oneRowActions(): string[] {
        if (Object.keys(pageStates(this.toolbarContext())).length > 0) return [];
        return [...new Set(this.treeNodes().filter(n => n.meta['selection'] === 'single').map(n => n.meta['capability'])
            .filter((c): c is string => typeof c === 'string' && c !== ''))];
    }

    /** The server's answers for one item and these actions; none when they cannot be had in time. */
    private async answersOfOne(actions: readonly string[], id: string): Promise<CapabilityRow[]> {
        if (actions.length === 0 || id === '') return [];
        try {
            const pages = await Promise.all(capabilityUrlsOfOne(actions, id).map(url =>
                firstValueFrom(this.http.get<unknown>(url).pipe(timeout(this.noteWaitMs)))));
            return pages.flatMap(p => actions.flatMap(action => rowsOf(p, action)));
        } catch {
            return [];
        }
    }

    /** The server's answer for one action and these items; none when it cannot be had in time (the action then runs as always). */
    private async answersFor(action: string, rows: readonly Readonly<Record<string, unknown>>[]): Promise<CapabilityRow[]> {
        const ids = rows.map(r => String(r['id'] ?? '')).filter(id => id !== '');
        try {
            const pages = await Promise.all(capabilityUrls(action, ids).map(url =>
                firstValueFrom(this.http.get<unknown>(url).pipe(timeout(this.noteWaitMs)))));
            return pages.flatMap(p => rowsOf(p, action));
        } catch {
            return [];
        }
    }

    /** RowMenuSource: the bar's context now. */
    context(): Record<string, unknown> {
        return this.barContext();
    }

    /** RowMenuSource: the bound grid's selection count, for the actions that take one row only. */
    selectionChanged(count: number): void {
        this.gridSelection.set(count);
        this.askAboutSelection();
    }

    /** RowMenuSource: an action chosen in the row menu goes where the bar's buttons go. */
    act(actionId: string): void {
        this.onAction(actionId);
    }

    private readonly http = inject(HttpClient);
    private readonly confirmSvc = inject(ConfirmDialogService);
    private readonly toast = inject(ToastService);
    private readonly errors = inject(ErrorHandlerService);
    private readonly elevation = inject(ElevationService);
    private grid: BoundGrid | null = null;
    /** The bound grid, as a signal for what the bar draws from it (Reload, the column picker); `grid` above for the calls. */
    private readonly boundGrid = signal<BoundGrid | null>(null);

    /**
     * The list's own actions at the bar's right end, with a bound grid: Reload, unless the tree brings one. The
     * tree's is the page's: a page that feeds its grid may read its rows again only there, and the grid's own
     * reload would then do nothing. Until the tree is read none is drawn, so no button is there and gone.
     */
    protected readonly listActions = computed((): ToolbarAction[] =>
        (this.boundGrid() !== null && (this.toolbarTreeSlug() === null || this.treeNodes() !== NOT_READ) && !bringsReload(this.treeNodes())
            ? [{ id: LIST_RELOAD, icon: 'arrow-clockwise', label: 'Reload', title: 'Reload' }] : []));

    /** Bumped when the bound grid's columns may have changed, so the bar's picker reads them again. */
    private readonly columnsSeen = signal(0);

    /** The bound grid's column choice, for the picker in the bar; null with no grid or nothing to hide. */
    protected readonly columnChoice = computed(() => {
        this.columnsSeen();
        const grid = this.boundGrid();
        return grid !== null && this.showToolbar() ? grid.columnChoice() : null;
    });

    /** RowMenuSource: the list page draws the grid's column picker in its bar. */
    drawsColumns(): boolean {
        return this.toolbarTreeSlug() !== null;
    }

    protected chooseColumns(fields: string[]): void {
        this.grid?.chooseColumns(fields);
        this.columnsSeen.update(n => n + 1);
    }

    protected resetColumns(): void {
        this.grid?.resetColumns();
        this.columnsSeen.update(n => n + 1);
    }

    /** Clear beside "N selected": the bound grid selects nothing. */
    protected clearSelection(): void {
        this.grid?.select([]);
    }
    /** A run over the selection is going: another (Delete again, the button again) is refused until it ends. */
    private bulkRunning = false;
    /** The page is gone: a run in progress sends nothing more and opens no summary. */
    private gone = false;
    private readonly destroyRef = inject(DestroyRef);
    private readonly whenGone = this.destroyRef.onDestroy(() => { this.gone = true; });

    private readonly bar = viewChild(PageToolbarComponent);

    constructor() {
        // The server locks an action for a session that is not elevated, so the bar asks again when that changes, and on
        // opening when its tree was last read in the other state.
        (this.elevation as Partial<ElevationService>).changes$
            ?.pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => { this.rereadBar(); this.askAboutSelection(); });
        effect(() => {
            const slug = this.toolbarTreeSlug();
            if (this.bar() === undefined || slug === null) return;
            untracked(() => {
                const before = barReadWhileElevated.get(slug);
                if (before === undefined) barReadWhileElevated.set(slug, this.elevation.elevated());
                else if (before !== this.elevation.elevated()) this.rereadBar();
            });
        });
    }

    private rereadBar(): void {
        const slug = this.toolbarTreeSlug();
        if (slug === null) return;
        barReadWhileElevated.set(slug, this.elevation.elevated());
        this.bar()?.reloadTree();
    }

    /** RowMenuSource: the bound grid, for the actions run once per row. */
    attachGrid(grid: BoundGrid | null): void {
        this.grid = grid;
        this.boundGrid.set(grid);
    }

    /**
     * Every action of the header, the bar and the row menu: one its node declares as run per row (bulk-action.ts) the
     * kit runs over the selection; any other goes to the page's handler.
     */
    onAction(actionId: string): void {
        if (actionId === LIST_RELOAD) {
            this.grid?.reload();
            return;
        }
        const node = this.nodes().find(n => actionIdOf(n) === actionId);
        // A locked action (served as access: elevate, or its subjects answering elevate) asks for elevation first, then
        // runs as the button would; declined, nothing runs.
        if (node !== undefined && this.isLocked(node) && !this.elevation.elevated()) {
            void firstValueFrom(this.elevation.offerFor()).then(() => {
                if (this.elevation.elevated()) this.run(actionId, node);
            });
            return;
        }
        this.run(actionId, node);
    }

    /** Whether the bar draws this node locked: the same rule as the bar and the row menu. */
    private isLocked(node: NaviGraphNode): boolean {
        const state = capabilityStateOf(node.meta, this.barContext());
        return state === 'elevate' || (state !== 'denied' && naviAccessOf(node) === 'elevate');
    }

    private run(actionId: string, node: NaviGraphNode | undefined): void {
        const spec = node === undefined ? null : bulkSpecOf(node);
        if (spec !== null && this.grid !== null && this.grid.selectedRows().length > 0) {
            // One run at a time: a second ask while the items are being sent would send each of them again.
            if (this.bulkRunning) return;
            this.bulkRunning = true;
            void this.runBulk(spec, this.grid, node!).finally(() => { this.bulkRunning = false; });
            return;
        }
        this.actionClick.emit(actionId);
    }

    /**
     * One danger confirmation naming the count and the items; then each item sent on its own (the server checks each);
     * the done ones leave the grid as it reloads, the ones not done stay selected, and a summary gives each one's
     * reason in the server's declared words or the general phrase, never its raw text.
     */
    /** How long the confirmation waits for the answer that fills its note before it opens without one. */
    protected noteWaitMs = 4000;

    private async runBulk(spec: BulkSpec, grid: BoundGrid, node: NaviGraphNode): Promise<void> {
        const rows = [...grid.selectedRows()];
        // What fills the note comes from the server when the confirmation opens (a deletion's waiting period); a
        // failed answer, or none within noteWaitMs, leaves the note out rather than say it half.
        let facts: Record<string, unknown> | null = null;
        if (spec.noteFrom !== '') {
            try {
                const answer = await firstValueFrom(this.http.get<unknown>(spec.noteFrom).pipe(timeout(this.noteWaitMs)));
                facts = answer !== null && typeof answer === 'object' ? answer as Record<string, unknown> : null;
            } catch {
                facts = null;
            }
        }
        // The items the server refuses are set apart, never unselected: the action runs on the rest, and the
        // confirmation names what will not be done and why. None left: it says so and nothing is sent.
        let runs = rows;
        let excluded: { row: Readonly<Record<string, unknown>>; reasonText: string }[] = [];
        if (spec.action !== '') {
            const split = splitByAnswers(rows, r => String(r['id'] ?? ''), await this.answersFor(spec.action, rows));
            runs = split.runs;
            excluded = split.excluded;
            if (runs.length === 0) {
                const words = confirmWords(spec, [], facts, excluded);
                await firstValueFrom(this.confirmSvc.open({ title: spec.verb, message: words.message, confirmLabel: 'Close', cancelLabel: '' }));
                return;
            }
        }
        const words = confirmWords(spec, runs, facts, excluded);
        const confirmation = { title: words.title, message: words.message, confirmLabel: spec.verb, danger: true };
        // A declared question is answered once and sent with each item.
        let body: Record<string, string> | undefined;
        if (spec.ask === null) {
            if (!(await firstValueFrom(this.confirmSvc.open(confirmation)))) return;
        } else {
            const { field, label, labels, hint, maxLength, required } = spec.ask;
            const answer = await firstValueFrom(this.confirmSvc.ask(confirmation, { label: runs.length === 1 ? label : labels, hint, maxLength, required }));
            if (answer === null) return;
            if (answer !== '') body = { [field]: answer };
        }
        // Elevation is asked once for the run, never once per item: before it when the action is known to need it
        // (its node is locked), else on the first item refused for want of it. Declined, nothing more is sent.
        let asked = false;
        const elevated = async (): Promise<boolean> => {
            asked = true;
            await firstValueFrom(this.elevation.offerFor());
            return this.elevation.elevated();
        };
        if (this.isLocked(node)) {
            if (!(await elevated())) return;
        }
        let done = 0;
        const notDone: NotDone[] = [];
        for (let i = 0; i < runs.length; i++) {
            // Left mid-run: nothing more is sent, and no summary opens on the next page.
            if (this.gone) return;
            const row = runs[i];
            const url = itemUrl(spec.path, row);
            if (url === null) { notDone.push({ row, reason: UNSENDABLE }); continue; }
            try {
                await firstValueFrom(this.http.request(spec.method, url, { body }));
                done++;
            } catch (err: unknown) {
                if (isElevationRefusal(err) && !asked) {
                    if (await elevated()) { i--; continue; }
                    // Declined: this item and the rest are not done, for the same reason; none of them is sent.
                    const reason = this.errors.humanize(err);
                    for (const rest of runs.slice(i)) notDone.push({ row: rest, reason });
                    break;
                }
                notDone.push({ row, reason: this.errors.humanize(err) });
            }
        }
        if (this.gone) return;
        // The ones not done stay selected once the reload has brought them back (a grid fed by its page clears its
        // rows at the reset, which would prune a selection made before it).
        grid.reloadKeeping(notDone.map(n => String(n.row['id'] ?? '')));
        if (notDone.length === 0) {
            this.toast.success(`${spec.verb}: ${done} ${done === 1 ? spec.noun : spec.nouns} done`);
            return;
        }
        const summary = summaryWords(spec, done, notDone);
        await firstValueFrom(this.confirmSvc.open({ title: summary.title, message: summary.message, confirmLabel: 'Close', cancelLabel: '' }));
    }

    /** Header buttons = direct `actions` ∪ navi-tree header actions (deduped by id). */
    protected readonly resolvedHeaderActions = computed<ToolbarAction[]>(() => {
        const direct = this.actions();
        const navi = this.naviHeaderActions();
        if (navi.length === 0) return direct;
        const seen = new Set(direct.map(a => a.id));
        return [...direct, ...navi.filter(a => !seen.has(a.id))];
    });

    /** True when the action-bar row should render at all. */
    protected readonly showToolbar = computed(() =>
        this.toolbarTreeSlug() !== null
        || this.toolbarLeftActions().length > 0
        || this.toolbarRightActions().length > 0,
    );
}
