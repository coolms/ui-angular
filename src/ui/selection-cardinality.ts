/**
 * How many rows an action takes: each row action declares `selection: single | multiple` in its
 * tree. A single-row action with two or more rows selected is disabled, in the bar and in the row menu alike, with
 * its tree's sentence for why (`selectionRefusalText`, "Select one group") or the kit's own words. A row action that
 * declares nothing is single: the safe default, never an Edit of the first of three.
 */

/** The page-context key holding how many rows are selected (the bound grid supplies it to its list page). */
export const SELECTION_COUNT_KEY = '_selectionCount';

/** The kit's words when the tree gives none. */
export const UNWORDED_SINGLE = 'Select one item';

/** The kit's words for a lock when the server gives none. */
export const UNWORDED_LOCK = 'needs an elevated session';

/** Why a locked node is locked: the server's sentence served with it (`accessReason`), else the kit's words. */
export function lockReasonOf(node: { readonly accessReason?: unknown }): string {
    const said = node.accessReason;
    return typeof said === 'string' && said.trim() !== '' ? said : UNWORDED_LOCK;
}

/** The first words of an action's name that can follow "Elevate to". */
const VERBS: ReadonlySet<string> = new Set([
    'add', 'change', 'convert', 'copy', 'create', 'cut', 'delete', 'disable', 'download', 'edit', 'enable', 'export', 'hide', 'import',
    'move', 'publish', 'remove', 'rename', 'replace', 'restore', 'run', 'save', 'send', 'show', 'upload',
]);

/** Why an action is locked, beside its name: the server's sentence where it gives one, else what elevating is for ("Elevate to edit"). */
export function lockWords(name: string, reason: string | null | undefined): string {
    if (reason && reason !== UNWORDED_LOCK) return reason;
    return VERBS.has(name.trim().split(/\s+/)[0].toLowerCase()) ? `Elevate to ${name.trim().charAt(0).toLowerCase()}${name.trim().slice(1)}` : UNWORDED_LOCK;
}

/** A locked action's tooltip: its name and why, or the sentence alone where that names the action itself. */
export function lockTitle(name: string, reason: string | null | undefined): string {
    const words = lockWords(name, reason);
    return words.startsWith('Elevate to ') ? words : `${name}: ${words}`;
}

/** A row action: one that declares its cardinality, or one a selection brings (its showWhen reads `_selected`). */
function isRowAction(meta: Readonly<Record<string, unknown>>): boolean {
    if (meta['selection'] !== undefined) return true;
    const when = meta['showWhen'];
    return when !== null && typeof when === 'object' && String((when as Record<string, unknown>)['field'] ?? '').startsWith('_selected');
}

/**
 * Whether the kit runs this action over several rows: it says `multiple` AND declares the route to run per row
 * (`bulk.resource`, bulk-action.ts). A `multiple` without them would reach the page's own handler,
 * which acts on one row: with three selected it would do one (the bug this rule closes), so it counts as single.
 */
function runsOverRows(meta: Readonly<Record<string, unknown>>): boolean {
    const bulk = meta['bulk'];
    return meta['selection'] === 'multiple' && bulk !== null && typeof bulk === 'object'
        && typeof (bulk as Record<string, unknown>)['resource'] === 'string';
}

/** Why this action is off for the selection: null when its cardinality fits (or it is not a row action). */
export function cardinalityRefusal(meta: Readonly<Record<string, unknown>>, context: Readonly<Record<string, unknown>>): string | null {
    const count = Number(context[SELECTION_COUNT_KEY] ?? 0);
    if (!(count > 1) || !isRowAction(meta) || runsOverRows(meta)) return null;
    const said = meta['selectionRefusalText'];
    return typeof said === 'string' && said.trim() !== '' ? said : UNWORDED_SINGLE;
}
