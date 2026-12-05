import type { NaviGraphNode } from '@coolms/core-angular';
import { bulkSpecOf, confirmWords, itemUrl, summaryWords, type BulkSpec } from './bulk-action';

function node(meta: Record<string, unknown>, title = 'Delete'): NaviGraphNode {
    return { id: '/delete', path: '/delete', title, parentId: null, sortOrder: 0, isActive: true, isVisible: true, meta, children: [] };
}

const GROUPS: BulkSpec = bulkSpecOf(node({
    action: 'delete', selection: 'multiple',
    bulk: { resource: 'DELETE /api/v1/auth/groups/{id}', noun: 'group', nouns: 'groups', labelField: 'label' },
}))!;
const rows = (n: number): Record<string, unknown>[] => Array.from({ length: n }, (_, i) => ({ id: `g${i}`, label: `Group ${i}` }));

describe('an action run once per selected row', () => {
    it('reads its route and its nouns from the tree node; a node without them is the page\'s', () => {
        expect(GROUPS).toEqual({ verb: 'Delete', method: 'DELETE', path: '/api/v1/auth/groups/{id}', noun: 'group', nouns: 'groups', labelField: 'label' });
        expect(bulkSpecOf(node({ action: 'delete' }))).toBeNull();
        expect(bulkSpecOf(node({ action: 'delete', bulk: { noun: 'x', resource: 'not a route' } }))).toBeNull();
        // The node's own resource says who sees the button; it is never the route run per row.
        expect(bulkSpecOf(node({ action: 'delete', resource: 'DELETE /api/v1/auth/groups/{id}', bulk: { noun: 'group' } }))).toBeNull();
    });

    it('fills each {field} from the row, encoded; a row missing one gets no URL at all', () => {
        expect(itemUrl('/api/v1/definitions/{module}/{key}', { module: 'workflow', key: 'a b/c' })).toBe('/api/v1/definitions/workflow/a%20b%2Fc');
        expect(itemUrl('/api/v1/auth/groups/{id}', { label: 'no id' })).toBeNull();
    });

    it('asks once, naming the count and up to ten items, then "and N more"; one item by its name', () => {
        expect(confirmWords(GROUPS, rows(3))).toEqual({ title: 'Delete 3 groups?', message: 'Group 0, Group 1, Group 2.' });
        expect(confirmWords(GROUPS, rows(12)).message).toBe('Group 0, Group 1, Group 2, Group 3, Group 4, Group 5, Group 6, Group 7, Group 8, Group 9 and 2 more.');
        expect(confirmWords(GROUPS, rows(1)).title).toBe('Delete "Group 0"?');
    });

    it('sums up what was done and gives each item not done with its reason', () => {
        const words = summaryWords(GROUPS, 2, [{ row: { id: 'g1', label: 'Backup' }, reason: 'A system group cannot be deleted.' }]);
        expect(words.title).toBe('Delete: 2 of 3 groups done');
        expect(words.message).toBe('Not done:\nBackup: A system group cannot be deleted.');
    });
});
