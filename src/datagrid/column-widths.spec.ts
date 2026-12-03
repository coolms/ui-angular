import { BORDER_STEP, dragBorder, fitBorder, fractionsOf, resolveWidths, stepBorder } from './column-widths';

/** The Groups grid's columns, their minimums, and the room a 1440px window leaves the grid's columns. */
const FIELDS = ['label', 'name', 'memberCount', 'isSystem'];
const MINS = { label: 80, name: 80, memberCount: 90, isSystem: 80 };
const ROOM = 1440 - 220 - 2 * 24 - 36; // sidebar, the page's gutters, the chooser cell
const sum = (w: Record<string, number>): number => Object.values(w).reduce((s, v) => s + v, 0);

describe('a grid\'s columns share its width', () => {
    it('fill the room exactly at 1440 with the default columns: no horizontal scroll', () => {
        const { widths, total } = resolveWidths(FIELDS, { label: 0.3, name: 0.3, memberCount: 0.2, isSystem: 0.2 }, MINS, ROOM);

        expect(total).toBe(ROOM);
        expect(sum(widths)).toBe(ROOM);
    });

    it('a dragged border moves width between its two columns only: the total is unchanged, the neighbour shrinks', () => {
        const { widths } = resolveWidths(FIELDS, { label: 0.25, name: 0.25, memberCount: 0.25, isSystem: 0.25 }, MINS, ROOM);
        const after = dragBorder(widths, 'name', 'memberCount', 120, MINS);

        expect(sum(after)).toBe(sum(widths));
        expect(after['name']).toBe(widths['name'] + 120);
        expect(after['memberCount']).toBe(widths['memberCount'] - 120);
        expect(after['label']).toBe(widths['label']);
        expect(after['isSystem']).toBe(widths['isSystem']);
    });

    it('the drag stops where the neighbour reaches its minimum, either way', () => {
        const { widths } = resolveWidths(FIELDS, { label: 0.25, name: 0.25, memberCount: 0.25, isSystem: 0.25 }, MINS, ROOM);
        const far = dragBorder(widths, 'name', 'memberCount', 5000, MINS);
        const back = dragBorder(widths, 'name', 'memberCount', -5000, MINS);

        expect(far['memberCount']).toBe(MINS.memberCount);
        expect(back['name']).toBe(MINS.name);
        expect(sum(far)).toBe(sum(widths));
        expect(sum(back)).toBe(sum(widths));
    });

    it('a date column never goes under its full date, and the others share the rest', () => {
        const mins = { ...MINS, createdAt: 150 };
        const { widths } = resolveWidths([...FIELDS, 'createdAt'], { label: 0.4, name: 0.4, memberCount: 0.1, isSystem: 0.08, createdAt: 0.02 }, mins, ROOM);

        expect(widths['createdAt']).toBe(150);
        expect(sum(widths)).toBe(ROOM);
    });

    it('scrolls only when the minimums alone are wider than the room: then every column is at its minimum', () => {
        const { widths, total } = resolveWidths(FIELDS, { label: 0.25, name: 0.25, memberCount: 0.25, isSystem: 0.25 }, MINS, 300);

        expect(total).toBe(330);
        expect(widths).toEqual(MINS);
    });

    it('keeps the proportions in another window: shares, not pixels', () => {
        const fractions = { label: 0.4, name: 0.3, memberCount: 0.15, isSystem: 0.15 };
        const wide = resolveWidths(FIELDS, fractions, MINS, 1600).widths;
        const narrow = resolveWidths(FIELDS, fractions, MINS, 1000).widths;

        expect(Math.abs(wide['label'] / 1600 - narrow['label'] / 1000)).toBeLessThan(0.01);
        expect(fractionsOf(wide)['name']).toBeCloseTo(0.3, 2);
    });

    it('a column just shown takes the average share, and the rest make room for it', () => {
        const { widths } = resolveWidths(FIELDS, { label: 0.5, name: 0.3, memberCount: 0.2 }, MINS, ROOM);

        expect(widths['isSystem']).toBeGreaterThanOrEqual(MINS.isSystem);
        expect(sum(widths)).toBe(ROOM);
    });

    it('a double-click fits the column to its content within the same limits', () => {
        const { widths } = resolveWidths(FIELDS, { label: 0.25, name: 0.25, memberCount: 0.25, isSystem: 0.25 }, MINS, ROOM);
        const fitted = fitBorder(widths, 'memberCount', 'isSystem', 95, MINS);
        const greedy = fitBorder(widths, 'memberCount', 'isSystem', 99999, MINS);

        expect(fitted['memberCount']).toBe(95);
        expect(greedy['isSystem']).toBe(MINS.isSystem);
        expect(sum(greedy)).toBe(sum(widths));
    });

    it('a focused border moves a step with Left or Right (four with Shift), within the same limits as a drag', () => {
        const { widths } = resolveWidths(FIELDS, { label: 0.25, name: 0.25, memberCount: 0.25, isSystem: 0.25 }, MINS, ROOM);
        const right = stepBorder(widths, 'name', 'memberCount', 1, MINS);
        const left = stepBorder(widths, 'name', 'memberCount', -1, MINS, true);

        expect(right['name']).toBe(widths['name'] + BORDER_STEP);
        expect(right['memberCount']).toBe(widths['memberCount'] - BORDER_STEP);
        expect(left['name']).toBe(widths['name'] - 4 * BORDER_STEP);
        expect(sum(left)).toBe(sum(widths));

        let pinned = widths;
        for (let i = 0; i < 100; i++) pinned = stepBorder(pinned, 'name', 'memberCount', 1, MINS, true);
        expect(pinned['memberCount']).toBe(MINS.memberCount);
        expect(sum(pinned)).toBe(sum(widths));
    });
});
