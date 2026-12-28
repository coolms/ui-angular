/**
 * What the server says of each selected item for one bulk action (GET /api/v1/capabilities?actions=&subjects=), and
 * what the kit does with it: the selection is never changed; the confirmation counts and names only the items the
 * action will run on, and names the ones it will not on their own line with the server's reason; when every selected
 * item is refused, the action is disabled with that reason.
 */

import { UNWORDED_REASON } from '../context-menu/unworded-reason';

/** One answer: an item (its id), the action, and the server's state, code and sentence. */
export interface CapabilityRow {
    readonly subject: string;
    readonly action: string;
    readonly state: 'allowed' | 'elevate' | 'denied';
    readonly reason: string | null;
    readonly reasonText: string | null;
}

/** How many items one request asks about at most (the endpoint's limit). */
export const SUBJECTS_PER_REQUEST = 50;

/** How many actions one request asks about at most, with a list of items (the endpoint's limit). */
export const ACTIONS_PER_REQUEST = 5;

/** The requests that ask about one item for several actions, at most 5 actions each, in order. */
export function capabilityUrlsOfOne(actions: readonly string[], id: string): string[] {
    const urls: string[] = [];
    for (let i = 0; i < actions.length; i += ACTIONS_PER_REQUEST) {
        const page = actions.slice(i, i + ACTIONS_PER_REQUEST).map(encodeURIComponent).join(',');
        urls.push(`/api/v1/capabilities?actions=${page}&subjects=${encodeURIComponent(id)}`);
    }
    return urls;
}

/** The requests that ask about these items for one action, at most 50 items each, in order. */
export function capabilityUrls(action: string, ids: readonly string[]): string[] {
    const urls: string[] = [];
    for (let i = 0; i < ids.length; i += SUBJECTS_PER_REQUEST) {
        const page = ids.slice(i, i + SUBJECTS_PER_REQUEST).map(encodeURIComponent).join(',');
        urls.push(`/api/v1/capabilities?actions=${encodeURIComponent(action)}&subjects=${page}`);
    }
    return urls;
}

/** The rows of one answer that are well formed, for this action; anything else is left out. */
export function rowsOf(answer: unknown, action: string): CapabilityRow[] {
    const results = answer !== null && typeof answer === 'object' ? (answer as Record<string, unknown>)['results'] : null;
    if (!Array.isArray(results)) return [];
    return results.flatMap((r): CapabilityRow[] => {
        if (r === null || typeof r !== 'object') return [];
        const o = r as Record<string, unknown>;
        const state = o['state'];
        if (typeof o['subject'] !== 'string' || o['action'] !== action) return [];
        if (state !== 'allowed' && state !== 'elevate' && state !== 'denied') return [];
        return [{
            subject: o['subject'], action, state,
            reason: typeof o['reason'] === 'string' ? o['reason'] : null,
            reasonText: typeof o['reasonText'] === 'string' && o['reasonText'] !== '' ? o['reasonText'] : null,
        }];
    });
}

/** An item the action will not run on, and the words that say why. */
export interface Excluded<R> {
    readonly row: R;
    readonly reasonText: string;
}

/**
 * The selection split by the answers: the items the action runs on (allowed, elevate, and any the server did not
 * answer, which it checks when the item is sent) and the ones it will not (denied), each with its sentence, or the
 * kit's words where the server gave none.
 */
export function splitByAnswers<R>(
    rows: readonly R[], idOf: (row: R) => string, answers: readonly CapabilityRow[],
): { runs: R[]; excluded: Excluded<R>[] } {
    const byId = new Map(answers.map(a => [a.subject, a]));
    const runs: R[] = [];
    const excluded: Excluded<R>[] = [];
    for (const row of rows) {
        const a = byId.get(idOf(row));
        // The server words every refusal; one without words is its fault, drawn with the kit's own generic words.
        if (a?.state === 'denied') excluded.push({ row, reasonText: a.reasonText ?? UNWORDED_REASON });
        else runs.push(row);
    }
    return { runs, excluded };
}

/**
 * The line under the confirmation for the excluded items, one per reason: "Not included: A, B. <reason>"; '' when
 * none is excluded.
 */
export function notIncludedLines(names: ReadonlyMap<string, string[]>): string {
    return [...names].map(([reason, list]) => `Not included: ${list.join(', ')}. ${reason}`).join('\n');
}

/**
 * The bar's state of a bulk action for the selection: denied when every selected item is refused (with the reason,
 * the one sentence they share, else the kit's count), elevate when none is allowed and one needs elevation, else
 * allowed; undefined when there is no answer.
 */
export function bulkState(selected: number, answers: readonly CapabilityRow[]):
    { state: 'allowed' | 'elevate' | 'denied'; reasonText: string | null } | undefined {
    if (selected === 0 || answers.length === 0) return undefined;
    const denied = answers.filter(a => a.state === 'denied');
    if (denied.length === selected) {
        const texts = new Set(denied.map(a => a.reasonText ?? UNWORDED_REASON));
        return { state: 'denied', reasonText: texts.size === 1 ? [...texts][0] : null };
    }
    if (answers.some(a => a.state === 'allowed')) return { state: 'allowed', reasonText: null };
    return answers.some(a => a.state === 'elevate') ? { state: 'elevate', reasonText: null } : { state: 'allowed', reasonText: null };
}
