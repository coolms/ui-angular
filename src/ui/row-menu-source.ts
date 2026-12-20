import type { DataGridColumnDef } from '../datagrid/datagrid.types';
import { offeredInRowMenu } from '@coolms/ui-client';
import { selectedCountOf } from './selection-cardinality';
import type { NaviGraphNode } from '@coolms/core-angular';

/**
 * A grid's row actions taken from its list page's action bar: the bar's own navigation tree, so the bar, the row menu
 * and the row keys run one declared list. The page binds it to its grid explicitly
 * (`<coolms-datagrid [rowMenu]="page">`, `cms-list-page` is one); a grid nobody binds, a dialog's among them, keeps its
 * own row actions.
 */
export interface RowMenuSource {
    /** The action bar's tree, as loaded; empty while it loads or when the page has none. */
    nodes(): readonly NaviGraphNode[];
    /** The bar's context now: the page's facts about its selection (`_selected`, ...). */
    context(): Record<string, unknown>;
    /** Runs an action as the bar's button would: the page's one action handler, its confirmations included. */
    act(actionId: string): void;
    /** The bound grid's selection changed: how many rows (the bar's `_selectionCount`, selection-cardinality.ts). */
    selectionChanged?(count: number): void;
    /** The bound grid hands over what an action run per row needs (bulk-action.ts): its rows, its selection, reload. */
    attachGrid?(grid: BoundGrid | null): void;
    /** Whether the page draws the grid's column picker in its own bar: the grid then draws none in its header. */
    drawsColumns?(): boolean;
}

/** The columns a person may show or hide in a bound grid, and which are shown. */
export interface ColumnChoice {
    readonly columns: readonly DataGridColumnDef[];
    readonly visibleFields: string[];
}

/** What the list page may do with its bound grid: read the selected rows, select rows by id, reload. */
export interface BoundGrid {
    selectedRows(): readonly Record<string, unknown>[];
    select(ids: readonly string[]): void;
    reload(): void;
    /**
     * Reloads and selects these rows again once the reload has brought them back: a grid fed by its page clears its
     * rows at the reset, so a selection made before it would be pruned with them.
     */
    reloadKeeping(ids: readonly string[]): void;
    /** The columns the grid lets a person choose, null where it has none to hide (yet). */
    columnChoice(): ColumnChoice | null;
    /** Shows these columns, in this order. */
    chooseColumns(fields: string[]): void;
    /** Shows the grid's columns as it declares them. */
    resetColumns(): void;
}

/** The selection facts set to "nothing selected": what the bar shows before any row is chosen. */
const NOTHING_SELECTED: Readonly<Record<string, unknown>> = { _selected: false, _single: false, _selectionCount: 0 };

/** A separator node, put before the danger actions when something else comes first. */
const DANGER_SEPARATOR: NaviGraphNode = {
    id: '/sep-danger', path: '/sep-danger', title: '', parentId: null, sortOrder: 0, isActive: true, isVisible: true,
    meta: { type: 'separator' }, children: [],
};

type Visible = (node: NaviGraphNode, record: Record<string, unknown>) => boolean;

/** The bar's actions a selection brings: shown with the page's context and not with nothing selected. */
function brought(nodes: readonly NaviGraphNode[], context: Record<string, unknown>, visible: Visible): NaviGraphNode[] {
    const none = { ...context, ...NOTHING_SELECTED };
    return nodes.filter(n => {
        const position = n.meta['position'] as string | undefined;
        if (n.meta['type'] === 'separator' || position === 'header' || position === 'right') return false;
        return visible(n, context) && !visible(n, none);
    });
}

/**
 * The row menu's nodes: the bar's actions that a selection brings, in the bar's order. The bar's always-present
 * actions (New, Reload) stay off the menu, and a header or right-hand node never enters it. The danger actions
 * (Delete) come last, after a separator.
 */
export function rowMenuNodes(nodes: readonly NaviGraphNode[], context: Record<string, unknown>, visible: Visible): NaviGraphNode[] {
    // With several rows selected the menu offers what works on several (one or more) and nothing for one row alone.
    const count = selectedCountOf(context);
    const picked = brought(nodes, context, visible).filter(n => count < 2 || offeredInRowMenu(n.meta, count));
    const plain = picked.filter(n => !n.meta['danger']);
    const danger = picked.filter(n => Boolean(n.meta['danger']));

    return plain.length > 0 && danger.length > 0 ? [...plain, DANGER_SEPARATOR, ...danger] : [...plain, ...danger];
}

/** The row's default action (`meta.defaultAction: true`), what Enter and a double-click run; null when none is marked. */
export function defaultActionNode(nodes: readonly NaviGraphNode[], context: Record<string, unknown>, visible: Visible): NaviGraphNode | null {
    return brought(nodes, context, visible).find(n => n.meta['defaultAction'] === true) ?? null;
}

/** The action id a node runs, as the bar names it: its `action`, else its path. */
export function actionIdOf(node: NaviGraphNode): string {
    return String(node.meta['action'] ?? node.path);
}
