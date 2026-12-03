import type { NaviGraphNode } from '@coolms/core-angular';

/**
 * An action the kit runs once per selected row (decided 2026-12-03): its tree node declares, in its `bulk` block, the
 * route to call per row and how to name the items (`bulk: { resource: 'DELETE /api/v1/auth/groups/{id}', noun, nouns,
 * labelField }`). The route lives in `bulk`, never in the node's own `resource`, which says who sees the button.
 * One confirmation names the count and up to ten items; each item is then sent on its own and the server checks each;
 * a summary says what was done and what was not, with the declared reason per item.
 */
export interface BulkSpec {
    /** The action's own word, its node's title ("Delete"). */
    readonly verb: string;
    readonly method: string;
    /** The route with its `{field}` placeholders, filled from each row. */
    readonly path: string;
    readonly noun: string;
    readonly nouns: string;
    readonly labelField: string;
}

/** How many items a confirmation names before "and N more". */
export const NAMED_ITEMS = 10;

/** The words for an item the kit could not even send (its row lacks a field its route names). */
export const UNSENDABLE = 'This item cannot be done from here.';

/** The node's bulk declaration, or null when it has none (the page then runs the action itself). */
export function bulkSpecOf(node: NaviGraphNode): BulkSpec | null {
    const bulk = node.meta['bulk'];
    if (bulk === null || typeof bulk !== 'object') return null;
    const b = bulk as Record<string, unknown>;
    const resource = b['resource'];
    if (typeof resource !== 'string') return null;
    const route = /^\s*([A-Z]+)\s+(\S+)\s*$/.exec(resource);
    if (route === null) return null;
    const noun = typeof b['noun'] === 'string' && b['noun'] !== '' ? b['noun'] : 'item';
    return {
        verb: node.title || 'Run',
        method: route[1],
        path: route[2],
        noun,
        nouns: typeof b['nouns'] === 'string' && b['nouns'] !== '' ? b['nouns'] : `${noun}s`,
        labelField: typeof b['labelField'] === 'string' && b['labelField'] !== '' ? b['labelField'] : 'id',
    };
}

/** The route for one row: each `{field}` filled from the row's field of that name, encoded; null if one is missing. */
export function itemUrl(path: string, row: Readonly<Record<string, unknown>>): string | null {
    let missing = false;
    const url = path.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, field: string) => {
        const value = row[field];
        if (value === null || value === undefined || value === '') { missing = true; return ''; }
        return encodeURIComponent(String(value));
    });
    return missing ? null : url;
}

/** A row's name in the confirmation and the summary: its label field, else its id. */
export function itemLabel(spec: BulkSpec, row: Readonly<Record<string, unknown>>): string {
    const label = row[spec.labelField] ?? row['id'];
    return label === null || label === undefined || label === '' ? '(unnamed)' : String(label);
}

/** The confirmation: "Delete 3 groups?" naming up to ten of them, then "and N more" ("Delete "Backup"?" for one). */
export function confirmWords(spec: BulkSpec, rows: readonly Readonly<Record<string, unknown>>[]): { title: string; message: string } {
    const names = rows.map(r => itemLabel(spec, r));
    if (rows.length === 1) return { title: `${spec.verb} "${names[0]}"?`, message: '' };
    const shown = names.slice(0, NAMED_ITEMS).join(', ');
    const more = rows.length > NAMED_ITEMS ? ` and ${rows.length - NAMED_ITEMS} more` : '';
    return { title: `${spec.verb} ${rows.length} ${spec.nouns}?`, message: `${shown}${more}.` };
}

/** One item that was not done, and the reason the person reads (a declared problem's detail, or the general words). */
export interface NotDone {
    readonly row: Readonly<Record<string, unknown>>;
    readonly reason: string;
}

/** The summary after a partial failure: how many were done, then each item not done with its reason. */
export function summaryWords(spec: BulkSpec, done: number, notDone: readonly NotDone[]): { title: string; message: string } {
    const total = done + notDone.length;
    const lines = notDone.map(n => `${itemLabel(spec, n.row)}: ${n.reason}`);
    return {
        title: `${spec.verb}: ${done} of ${total} ${total === 1 ? spec.noun : spec.nouns} done`,
        message: `Not done:\n${lines.join('\n')}`,
    };
}
