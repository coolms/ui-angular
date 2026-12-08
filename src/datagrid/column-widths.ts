/**
 * A grid's columns share its width (decided 2026-12-03). The visible columns' widths add up to the room there is;
 * dragging a border moves width between the two columns beside it; no column goes under its minimum; and the person's
 * layout is kept as shares (fractions), so a window of another size keeps the proportions. Pure arithmetic, so the
 * rules are specified here and the grid only measures and draws.
 */

/** Each visible column's width in px, in display order, adding up to `total`. */
export interface ResolvedWidths {
    readonly widths: Record<string, number>;
    /** max(room, the sum of the minimums): wider than the room only when the minimums alone do not fit. */
    readonly total: number;
}

/**
 * The widths for these columns: each its share of the room, none under its minimum, the rest shared out again by
 * the others' shares; whole pixels, the last column taking the rounding. A column with no share yet (just shown) takes
 * the average share. With the minimums together wider than the room, every column sits at its minimum and the grid
 * scrolls: the only case it does.
 */
export function resolveWidths(
    fields: readonly string[],
    fractions: Readonly<Record<string, number>>,
    mins: Readonly<Record<string, number>>,
    room: number,
): ResolvedWidths {
    const minOf = (f: string): number => Math.max(1, Math.round(mins[f] ?? 60));
    const sumMins = fields.reduce((s, f) => s + minOf(f), 0);
    const total = Math.max(Math.floor(room), sumMins);
    if (fields.length === 0) return { widths: {}, total: 0 };

    const known = fields.map(f => fractions[f]).filter((v): v is number => Number.isFinite(v) && v > 0);
    const average = known.length > 0 ? known.reduce((s, v) => s + v, 0) / known.length : 1;
    const share: Record<string, number> = {};
    for (const f of fields) share[f] = Number.isFinite(fractions[f]) && fractions[f] > 0 ? fractions[f] : average;

    // Share out the room; a column its share would put under its minimum is held at the minimum and leaves the pool.
    const widths: Record<string, number> = {};
    let pool = [...fields];
    let left = total;
    for (let pass = 0; pass < fields.length; pass++) {
        const poolShare = pool.reduce((s, f) => s + share[f], 0);
        const under = pool.filter(f => (share[f] / poolShare) * left < minOf(f));
        if (under.length === 0) break;
        for (const f of under) { widths[f] = minOf(f); left -= minOf(f); }
        pool = pool.filter(f => !under.includes(f));
    }
    const poolShare = pool.reduce((s, f) => s + share[f], 0);
    for (const f of pool) widths[f] = Math.floor((share[f] / poolShare) * left);

    // Whole pixels add up exactly: the rounding goes to the last column that is not held at its minimum.
    const drift = total - fields.reduce((s, f) => s + widths[f], 0);
    const taker = [...pool].reverse()[0] ?? fields[fields.length - 1];
    widths[taker] += drift;

    return { widths, total };
}

/**
 * A border dragged by `delta` px between `left` and `right`: the left column grows as the right shrinks (or the
 * reverse); neither goes under its minimum, so the drag stops there. The total never changes.
 */
export function dragBorder(
    widths: Readonly<Record<string, number>>,
    left: string,
    right: string,
    delta: number,
    mins: Readonly<Record<string, number>>,
): Record<string, number> {
    const pair = widths[left] + widths[right];
    const minL = Math.round(mins[left] ?? 60);
    const minR = Math.round(mins[right] ?? 60);
    const nextLeft = Math.min(Math.max(widths[left] + Math.round(delta), minL), pair - minR);
    return { ...widths, [left]: nextLeft, [right]: pair - nextLeft };
}

/** One key press on a focused border (Left or Right): this many px; with Shift, four times as many. */
export const BORDER_STEP = 16;

/** A focused border moved by the keyboard: a step left (-1) or right (+1), within the same limits as a drag. */
export function stepBorder(
    widths: Readonly<Record<string, number>>,
    left: string,
    right: string,
    direction: -1 | 1,
    mins: Readonly<Record<string, number>>,
    big = false,
): Record<string, number> {
    return dragBorder(widths, left, right, direction * BORDER_STEP * (big ? 4 : 1), mins);
}

/** A column fitted to its content (a double-click on its border): as near `wanted` as its neighbour lets it. */
export function fitBorder(
    widths: Readonly<Record<string, number>>,
    left: string,
    right: string,
    wanted: number,
    mins: Readonly<Record<string, number>>,
): Record<string, number> {
    return dragBorder(widths, left, right, wanted - widths[left], mins);
}

/** The shares of these widths: each over their sum. */
export function fractionsOf(widths: Readonly<Record<string, number>>): Record<string, number> {
    const sum = Object.values(widths).reduce((s, w) => s + w, 0);
    const out: Record<string, number> = {};
    if (sum <= 0) return out;
    for (const [f, w] of Object.entries(widths)) out[f] = w / sum;
    return out;
}
