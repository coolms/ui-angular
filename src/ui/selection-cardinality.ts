/**
 * How many rows an action takes (decided 2026-12-03): each row action declares `selection: single | multiple` in its
 * tree. A single-row action with two or more rows selected is disabled, in the bar and in the row menu alike, with
 * its tree's sentence for why (`selectionRefusalText`, "Select one group") or the kit's own words. A row action that
 * declares nothing is single: the safe default, never an Edit of the first of three.
 */

/** The page-context key holding how many rows are selected (the bound grid supplies it to its list page). */
export const SELECTION_COUNT_KEY = '_selectionCount';

/** The kit's words when the tree gives none. */
export const UNWORDED_SINGLE = 'Select one item';

/** A row action: one that declares its cardinality, or one a selection brings (its showWhen reads `_selected`). */
function isRowAction(meta: Readonly<Record<string, unknown>>): boolean {
    if (meta['selection'] !== undefined) return true;
    const when = meta['showWhen'];
    return when !== null && typeof when === 'object' && String((when as Record<string, unknown>)['field'] ?? '').startsWith('_selected');
}

/**
 * Whether the kit runs this action over several rows: it says `multiple` AND declares how to run it per row (a
 * `resource` route and `bulk` nouns, bulk-action.ts). A `multiple` without them would reach the page's own handler,
 * which acts on one row: with three selected it would do one (the bug this rule closes), so it counts as single.
 */
function runsOverRows(meta: Readonly<Record<string, unknown>>): boolean {
    const bulk = meta['bulk'];
    return meta['selection'] === 'multiple' && typeof meta['resource'] === 'string' && bulk !== null && typeof bulk === 'object';
}

/** Why this action is off for the selection: null when its cardinality fits (or it is not a row action). */
export function cardinalityRefusal(meta: Readonly<Record<string, unknown>>, context: Readonly<Record<string, unknown>>): string | null {
    const count = Number(context[SELECTION_COUNT_KEY] ?? 0);
    if (!(count > 1) || !isRowAction(meta) || runsOverRows(meta)) return null;
    const said = meta['selectionRefusalText'];
    return typeof said === 'string' && said.trim() !== '' ? said : UNWORDED_SINGLE;
}
