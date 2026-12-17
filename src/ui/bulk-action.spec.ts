import type { NaviGraphNode } from '@coolms/core-angular';
import { bulkSpecOf, CANNOT_BE_UNDONE, confirmWords, filledNote, itemUrl, summaryWords, type BulkSpec } from './bulk-action';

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
        expect(GROUPS).toEqual({
            verb: 'Delete', method: 'DELETE', path: '/api/v1/auth/groups/{id}', noun: 'group', nouns: 'groups', labelField: 'label',
            note: CANNOT_BE_UNDONE, notes: CANNOT_BE_UNDONE, noteFrom: '', action: '', ask: null,
        });
        expect(bulkSpecOf(node({ action: 'delete' }))).toBeNull();
        expect(bulkSpecOf(node({ action: 'delete', bulk: { noun: 'x', resource: 'not a route' } }))).toBeNull();
        // The node's own resource says who sees the button; it is never the route run per row.
        expect(bulkSpecOf(node({ action: 'delete', resource: 'DELETE /api/v1/auth/groups/{id}', bulk: { noun: 'group' } }))).toBeNull();
    });

    it('fills each {field} from the row, encoded; a row missing one gets no URL at all', () => {
        expect(itemUrl('/api/v1/definitions/{module}/{key}', { module: 'workflow', key: 'a b/c' })).toBe('/api/v1/definitions/workflow/a%20b%2Fc');
        expect(itemUrl('/api/v1/auth/groups/{id}', { label: 'no id' })).toBeNull();
    });

    it('asks once, naming the count and up to five items, then "and N more"; one item by its name; what is true under them', () => {
        expect(confirmWords(GROUPS, rows(3))).toEqual({ title: 'Delete 3 groups?', message: 'Group 0, Group 1, Group 2.\nThis action cannot be undone.' });
        expect(confirmWords(GROUPS, rows(12)).message).toBe('Group 0, Group 1, Group 2, Group 3, Group 4 and 7 more.\nThis action cannot be undone.');
        expect(confirmWords(GROUPS, rows(5)).message).toBe('Group 0, Group 1, Group 2, Group 3, Group 4.\nThis action cannot be undone.');
        expect(confirmWords(GROUPS, rows(1))).toEqual({ title: 'Delete "Group 0"?', message: 'This action cannot be undone.' });
    });

    it('a node\'s declared note (one) and notes (several) are said instead of the kit\'s line, filled from the server\'s answer', () => {
        const users = bulkSpecOf(node({
            action: 'delete', selection: 'multiple',
            bulk: {
                resource: 'DELETE /api/v1/auth/users/{id}', noun: 'user', nouns: 'users', labelField: 'displayName',
                note: 'Access ends at once. The account is deleted after {days} days. Until then, you can cancel this in Deletions.',
                notes: 'Access ends at once. The accounts are deleted after {days} days. Until then, you can cancel this in Deletions.',
                noteFrom: 'GET /api/v1/auth/deletion-policy',
            },
        }))!;
        expect(users.noteFrom).toBe('/api/v1/auth/deletion-policy');
        const two = [{ id: 'u1', displayName: 'Ann' }, { id: 'u2', displayName: 'Bo' }];
        expect(confirmWords(users, two, { days: 30 }).message)
            .toBe('Ann, Bo.\nAccess ends at once. The accounts are deleted after 30 days. Until then, you can cancel this in Deletions.');
        expect(confirmWords(users, [two[0]], { days: 7 }))
            .toEqual({ title: 'Delete "Ann"?', message: 'Access ends at once. The account is deleted after 7 days. Until then, you can cancel this in Deletions.' });
    });

    it('a note the answer cannot fill is never said half: the delete then says it cannot be undone, as one without a note does', () => {
        const users = bulkSpecOf(node({
            bulk: { resource: 'DELETE /api/v1/auth/users/{id}', noun: 'user', note: 'Deleted after {days} days.', noteFrom: 'GET /api/v1/auth/deletion-policy' },
        }))!;
        // A waiting period of 0 is answered with no days: the deletion is final at once.
        expect(confirmWords(users, [{ id: 'u1' }], { days: null }).message).toBe(CANNOT_BE_UNDONE);
        expect(confirmWords(users, [{ id: 'u1' }, { id: 'u2' }], { days: null }).message).toBe('u1, u2.\nThis action cannot be undone.');
        // No answer at all (the server down), or one without the field: the same.
        expect(confirmWords(users, [{ id: 'u1' }], null).message).toBe(CANNOT_BE_UNDONE);
        expect(confirmWords(users, [{ id: 'u1' }, { id: 'u2' }], { other: 1 }).message).toBe('u1, u2.\nThis action cannot be undone.');
        expect(filledNote('No fields here.', null)).toBe('No fields here.');
    });

    it('noteFrom is only a path on this server\'s API: another site\'s address is never asked, and the note is left out', () => {
        const from = (address: string): string => bulkSpecOf(node({
            bulk: { resource: 'DELETE /api/v1/auth/users/{id}', noun: 'user', note: 'Deleted after {days} days.', noteFrom: address },
        }))!.noteFrom;
        expect(from('GET /api/v1/auth/deletion-policy')).toBe('/api/v1/auth/deletion-policy');
        expect(from('GET https://elsewhere.example/x')).toBe('');
        expect(from('GET //elsewhere.example/api/x')).toBe('');
        expect(from('GET /not-the-api/x')).toBe('');
        expect(from('POST /api/v1/x'), 'only a read').toBe('');
    });

    it('an action that is not a delete, whose note cannot be filled, says nothing more', () => {
        const retry = bulkSpecOf(node({ bulk: { resource: 'POST /api/v1/tasks/{id}/retry', noun: 'task', note: 'Again in {minutes} minutes.', noteFrom: 'GET /api/v1/tasks/policy' } }, 'Retry'))!;
        expect(confirmWords(retry, [{ id: 't1' }, { id: 't2' }], null).message).toBe('t1, t2.');
    });

    it('an action that is not a delete and declares no note says nothing more', () => {
        const retry = bulkSpecOf(node({ bulk: { resource: 'POST /api/v1/tasks/{id}/retry', noun: 'task' } }, 'Retry'))!;
        expect(confirmWords(retry, [{ id: 't1' }, { id: 't2' }]).message).toBe('t1, t2.');
        expect(confirmWords(retry, [{ id: 't1' }]).message).toBe('');
    });

    it('sums up what was done and gives each item not done with its reason', () => {
        const words = summaryWords(GROUPS, 2, [{ row: { id: 'g1', label: 'Backup' }, reason: 'A system group cannot be deleted.' }]);
        expect(words.title).toBe('Delete: 2 of 3 groups done');
        expect(words.message).toBe('Not done:\nBackup: A system group cannot be deleted.');
    });
});

describe('a bulk action that names its capability action', () => {
    const OWN = 'You cannot delete your own account here; use your account page.';
    const USERS = bulkSpecOf(node({
        action: 'delete',
        bulk: { resource: 'DELETE /api/v1/auth/users/{id}', noun: 'user', nouns: 'users', labelField: 'displayName', action: 'identity.user.delete' },
    }))!;

    it('reads the declared action, and ignores one that is not an action name', () => {
        expect(USERS.action).toBe('identity.user.delete');
        expect(bulkSpecOf(node({ action: 'delete', bulk: { resource: 'DELETE /x/{id}', action: 'DELETE /x' } }))!.action).toBe('');
    });

    it('counts and names only what will run; the excluded items have their own line with the server\'s reason', () => {
        const runs = [{ id: 'a', displayName: 'Ann' }, { id: 'b', displayName: 'Bo' }];
        const words = confirmWords(USERS, runs, null, [{ row: { id: 'me', displayName: 'Ada Admin' }, reasonText: OWN }]);

        expect(words.title).toBe('Delete 2 users?');
        expect(words.message).toBe(`Ann, Bo.\n${CANNOT_BE_UNDONE}\nNot included: Ada Admin. ${OWN}`);
    });
});
