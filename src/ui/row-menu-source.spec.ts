import type { NaviGraphNode } from '@coolms/core-angular';
import { actionIdOf, defaultActionNode, rowMenuNodes } from './row-menu-source';

/** A node of an action bar's tree. */
function node(path: string, meta: Record<string, unknown>): NaviGraphNode {
    return { id: path, path, title: path.slice(1), parentId: null, sortOrder: 0, isActive: true, isVisible: true, meta, children: [] };
}

/** The bar's showWhen, as the tree service reads it: one field, eq. */
function visible(n: NaviGraphNode, record: Record<string, unknown>): boolean {
    const w = n.meta['showWhen'] as { field: string; value: unknown } | undefined;
    return w === undefined || record[w.field] === w.value;
}

/** The segments list's tree: New in the header, Reload always, then what a selection brings. */
const SELECTED = { field: '_selected', op: 'eq', value: true };
const TREE = [
    node('/new-segment', { action: 'create', position: 'header', icon: 'plus' }),
    node('/reload', { action: 'reload', icon: 'arrow-clockwise' }),
    node('/sep-row-actions', { type: 'separator', showWhen: SELECTED }),
    node('/delete-segment', { action: 'delete', danger: true, showWhen: SELECTED }),
    node('/edit-segment', { action: 'edit', showWhen: SELECTED }),
    node('/view-members', { action: 'members', showWhen: SELECTED }),
    node('/view-right', { action: 'grid', position: 'right', showWhen: SELECTED }),
];

/** What the bar shows in its row (not the header, not the right-hand view buttons), separators left out. */
function barActions(context: Record<string, unknown>): string[] {
    return TREE.filter(n => visible(n, context) && n.meta['type'] !== 'separator'
        && n.meta['position'] !== 'header' && n.meta['position'] !== 'right').map(actionIdOf);
}

describe('a row menu taken from the action bar', () => {
    it("holds the same actions as the bar's for a selection: what the selection brings, nothing the bar always shows", () => {
        const menu = rowMenuNodes(TREE, { _selected: true }, visible).filter(n => n.meta['type'] !== 'separator').map(actionIdOf);
        const brought = barActions({ _selected: true }).filter(a => !barActions({ _selected: false }).includes(a));

        expect(new Set(menu)).toEqual(new Set(brought));
        expect(menu).toEqual(['edit', 'members', 'delete']);
    });

    it('puts the danger actions last, after a separator, and Delete stays a danger item', () => {
        const menu = rowMenuNodes(TREE, { _selected: true }, visible);

        expect(menu.map(n => n.meta['type'] === 'separator' ? '|' : actionIdOf(n))).toEqual(['edit', 'members', '|', 'delete']);
        expect(menu[menu.length - 1].meta['danger']).toBe(true);
    });

    it('is empty with nothing selected, and never takes a header or right-hand node', () => {
        expect(rowMenuNodes(TREE, { _selected: false }, visible)).toEqual([]);
        const ids = rowMenuNodes(TREE, { _selected: true }, visible).map(actionIdOf);
        expect(ids).not.toContain('create');
        expect(ids).not.toContain('grid');
        expect(ids).not.toContain('reload');
    });

    it('draws no separator when only danger actions, or none, come with the selection', () => {
        const onlyDelete = [TREE[1], TREE[3]];
        expect(rowMenuNodes(onlyDelete, { _selected: true }, visible).map(actionIdOf)).toEqual(['delete']);
    });

    it('the default action is the node marked defaultAction among what the selection brings; none marked, none', () => {
        const marked = TREE.map(n => n.path === '/edit-segment' ? { ...n, meta: { ...n.meta, defaultAction: true } } : n);
        expect(defaultActionNode(marked, { _selected: true }, visible)?.path).toBe('/edit-segment');
        expect(defaultActionNode(marked, { _selected: false }, visible)).toBeNull();
        expect(defaultActionNode(TREE, { _selected: true }, visible)).toBeNull();
    });
});
