import type { NaviGraphNode } from '@coolms/core-angular';

import { notIncludedLines, type Excluded } from './bulk-capabilities';

/**
 * An action the kit runs once per selected row: its tree node declares, in its `bulk` block, the
 * route to call per row and how to name the items (`bulk: { resource: 'DELETE /api/v1/auth/groups/{id}', noun, nouns,
 * labelField }`). The route lives in `bulk`, never in the node's own `resource`, which says who sees the button.
 * One confirmation names the count and up to five items, with what is true after it (`note`, `notes`, `noteFrom`);
 * each item is then sent on its own and the server checks each;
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
    /**
     * What is true after the action, said under the names: the node's declared `note` for one item and `notes` for
     * several (`note` for both when only it is given), each `{field}` filled from what `noteFrom` answers; without a
     * declared note, or with one the answer cannot fill, a DELETE says it cannot be undone, as the kit's confirmation
     * always has, and any other method says nothing more.
     */
    readonly note: string;
    readonly notes: string;
    /**
     * A GET route on the server whose answer fills the note's `{field}`s (a user's deletion: the days of the configured
     * waiting period), asked when the confirmation opens; '' when the note has none to fill.
     */
    readonly noteFrom: string;
    /**
     * The declared action the server answers for each item (`bulk.action`, e.g. identity.user.delete), asked before the
     * confirmation opens so it names what will not be done and why; '' when the node declares none (the confirmation
     * is then as it always was).
     */
    readonly action: string;
    /** The question the confirmation asks, declared in `bulk.ask`; null when the node declares none. */
    readonly ask: BulkQuestion | null;
}

/**
 * What an action asks the person once for all its items (why an account is deleted): the answer is sent with each item,
 * in the request's body under `field`.
 */
export interface BulkQuestion {
    readonly field: string;
    /** The question for one item, and for several. */
    readonly label: string;
    readonly labels: string;
    readonly hint: string;
    readonly maxLength: number;
    readonly required: boolean;
}

/** The node's `bulk.ask`, or null when it names no field or no words: a question is never asked half. */
function questionOf(value: unknown): BulkQuestion | null {
    if (value === null || typeof value !== 'object') return null;
    const ask = value as Record<string, unknown>;
    const words = (name: string): string => (typeof ask[name] === 'string' ? ask[name].trim() : '');
    const label = words('label');
    if (!/^[a-z][A-Za-z0-9_]*$/.test(words('field')) || label === '') return null;
    const most = ask['maxLength'];
    return {
        field: words('field'),
        label,
        labels: words('labels') || label,
        hint: words('hint'),
        maxLength: typeof most === 'number' && Number.isInteger(most) && most > 0 ? most : 500,
        required: ask['required'] !== false,
    };
}

/** A declared note with its `{field}`s filled from the server's answer; '' when one of them has no value there. */
export function filledNote(template: string, facts: Readonly<Record<string, unknown>> | null): string {
    if (!/\{[A-Za-z_][A-Za-z0-9_]*\}/.test(template)) return template;
    if (facts === null) return '';
    let missing = false;
    const filled = template.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, field: string) => {
        const value = facts[field];
        if (value === null || value === undefined || value === '') { missing = true; return ''; }
        return String(value);
    });
    return missing ? '' : filled;
}

/** How many items a confirmation names before "and N more". */
export const NAMED_ITEMS = 5;

/** The kit's words under a delete whose node declares no note of its own (the confirmation's long-standing line). */
export const CANNOT_BE_UNDONE = 'This action cannot be undone.';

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
    const declared = typeof b['note'] === 'string' ? b['note'].trim() : '';
    const declaredMany = typeof b['notes'] === 'string' ? b['notes'].trim() : '';
    // Only a path on this server's API: never another site's address, whatever the node says.
    const fromPath = typeof b['noteFrom'] === 'string' ? /^\s*GET\s+(\S+)\s*$/.exec(b['noteFrom'])?.[1] ?? '' : '';
    const noteFrom = /^\/api\/[^\s]*$/.test(fromPath) && !fromPath.includes('//') && !/:/.test(fromPath) ? fromPath : '';
    const fallback = route[1] === 'DELETE' ? CANNOT_BE_UNDONE : '';
    const action = typeof b['action'] === 'string' && /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(b['action']) ? b['action'] : '';
    return {
        verb: node.title || 'Run',
        method: route[1],
        path: route[2],
        noun,
        nouns: typeof b['nouns'] === 'string' && b['nouns'] !== '' ? b['nouns'] : `${noun}s`,
        labelField: typeof b['labelField'] === 'string' && b['labelField'] !== '' ? b['labelField'] : 'id',
        note: declared !== '' ? declared : fallback,
        notes: declaredMany !== '' ? declaredMany : declared !== '' ? declared : fallback,
        noteFrom,
        action,
        ask: questionOf(b['ask']),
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

/**
 * The confirmation: "Delete 3 groups?" naming up to five of them, then "and N more" ("Delete "Backup"?" for one); the
 * spec's note (one) or notes (several) under the names, filled from `facts` (the answer of its `noteFrom`; null when
 * there was none or it failed). A note the answer cannot fill is not said, not even half: the action then has no note
 * of its own, and a DELETE says it cannot be undone, as any delete without one does (a deletion with no waiting period
 * is answered with no days, and is final at once).
 */
export function confirmWords(
    spec: BulkSpec, rows: readonly Readonly<Record<string, unknown>>[], facts: Readonly<Record<string, unknown>> | null = null,
    excluded: readonly Excluded<Readonly<Record<string, unknown>>>[] = [],
): { title: string; message: string } {
    const said = confirmWordsOf(spec, rows, facts);
    if (excluded.length === 0) return said;
    // The items the action will not run on, on their own line per reason (the server's sentence).
    const byReason = new Map<string, string[]>();
    for (const e of excluded) byReason.set(e.reasonText, [...(byReason.get(e.reasonText) ?? []), itemLabel(spec, e.row)]);
    const lines = notIncludedLines(byReason);
    // Nothing runs: only why, with no names to act on and no note about what the action would do.
    if (rows.length === 0) return { title: said.title, message: lines };
    return { title: said.title, message: said.message === '' ? lines : `${said.message}\n${lines}` };
}

function confirmWordsOf(
    spec: BulkSpec, rows: readonly Readonly<Record<string, unknown>>[], facts: Readonly<Record<string, unknown>> | null,
): { title: string; message: string } {
    const names = rows.map(r => itemLabel(spec, r));
    const noteOf = (template: string): string => {
        const filled = filledNote(template, facts);
        return filled !== '' ? filled : spec.method === 'DELETE' ? CANNOT_BE_UNDONE : '';
    };
    if (rows.length === 1) return { title: `${spec.verb} "${names[0]}"?`, message: noteOf(spec.note) };
    const shown = names.slice(0, NAMED_ITEMS).join(', ');
    const more = rows.length > NAMED_ITEMS ? ` and ${rows.length - NAMED_ITEMS} more` : '';
    const listed = `${shown}${more}.`;
    const note = noteOf(spec.notes);
    return { title: `${spec.verb} ${rows.length} ${spec.nouns}?`, message: note === '' ? listed : `${listed}\n${note}` };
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
