import { UNWORDED_REASON } from '../context-menu/unworded-reason';
import { bulkState, capabilityUrls, notIncludedLines, rowsOf, splitByAnswers, type CapabilityRow } from './bulk-capabilities';

const OWN = 'You cannot delete your own account here; use your account page.';
const row = (subject: string, state: CapabilityRow['state'], reason: string | null = null, reasonText: string | null = null): CapabilityRow =>
    ({ subject, action: 'identity.user.delete', state, reason, reasonText });

describe('a bulk action asks the server about each selected item', () => {
    it('asks in pages of at most 50 items, for its one action', () => {
        const ids = Array.from({ length: 120 }, (_, i) => `id${i}`);
        const urls = capabilityUrls('identity.user.delete', ids);

        expect(urls.length).toBe(3);
        expect(urls[0]).toBe(`/api/v1/capabilities?actions=identity.user.delete&subjects=${ids.slice(0, 50).join(',')}`);
        expect(urls[2].split('subjects=')[1].split(',').length).toBe(20);
    });

    it('reads only well-formed rows for its action', () => {
        const answer = { results: [
            { subject: 'a', action: 'identity.user.delete', state: 'denied', reason: 'own-account-deletion-is-self-service', reasonText: OWN },
            { subject: 'b', action: 'identity.user.delete', state: 'allowed', reason: null, reasonText: null },
            { subject: 'c', action: 'identity.group.delete', state: 'denied' },
            { subject: 'd', action: 'identity.user.delete', state: 'maybe' },
        ] };

        expect(rowsOf(answer, 'identity.user.delete').map(r => r.subject)).toEqual(['a', 'b']);
        expect(rowsOf({ nope: 1 }, 'identity.user.delete')).toEqual([]);
    });

    it('keeps the selection: the refused items are set apart with their sentence, the rest run', () => {
        const rows = [{ id: 'me' }, { id: 'x' }, { id: 'y' }, { id: 'gone' }, { id: 'unanswered' }];
        const answers = [row('me', 'denied', 'own-account-deletion-is-self-service', OWN), row('x', 'allowed'), row('y', 'elevate', 'elevation-required', 'Elevate.'),
            row('gone', 'denied', 'not-allowed', null)];
        const { runs, excluded } = splitByAnswers(rows, r => r.id, answers);

        expect(runs.map(r => r.id)).toEqual(['x', 'y', 'unanswered']);
        expect(excluded).toEqual([{ row: { id: 'me' }, reasonText: OWN }, { row: { id: 'gone' }, reasonText: UNWORDED_REASON }]);
    });

    it('says the excluded ones on their own line per reason', () => {
        expect(notIncludedLines(new Map([[OWN, ['Ada Admin']]]))).toBe(`Not included: Ada Admin. ${OWN}`);
        expect(notIncludedLines(new Map())).toBe('');
    });

    it('is disabled only when every selected item is refused, with the reason they share', () => {
        expect(bulkState(1, [row('me', 'denied', 'own-account-deletion-is-self-service', OWN)])).toEqual({ state: 'denied', reasonText: OWN });
        expect(bulkState(2, [row('me', 'denied', 'r', OWN), row('x', 'allowed')])!.state).toBe('allowed');
        expect(bulkState(2, [row('a', 'denied', 'r', OWN), row('b', 'denied', 'not-allowed', null)])).toEqual({ state: 'denied', reasonText: null });
        expect(bulkState(1, [row('x', 'elevate', 'elevation-required', 'Elevate.')])!.state).toBe('elevate');
        expect(bulkState(2, [])).toBeUndefined();
    });
});
