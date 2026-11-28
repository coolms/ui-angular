import { UserAvatarComponent } from './user-avatar.component';

/**
 * The initial is a name's first letter, or "?" when there is no name. An identifier (an id, a login, an email) is
 * never shown.
 */
describe('UserAvatarComponent initial', () => {
    const initialOf = (user: UserAvatarComponent['user']): string => {
        const avatar = new UserAvatarComponent();
        avatar.user = user;
        return avatar.initial;
    };

    it('takes the first letter of the name, upper-cased', () => {
        expect(initialOf({ firstName: 'priya Shah', identifier: '019efb47-07fc' })).toBe('P');
    });

    it('shows "?" when there is no name, never the first letter of the identifier', () => {
        expect(initialOf({ firstName: null, identifier: '019efb47-07fc-72c9' })).toBe('?');
        expect(initialOf({ identifier: 'chat-pane-shots@example.test' })).toBe('?');
    });

    it('shows "?" for a blank name', () => {
        expect(initialOf({ firstName: '   ', identifier: 'someone' })).toBe('?');
    });

    it('shows "?" with no user at all', () => {
        expect(initialOf(null)).toBe('?');
        expect(initialOf(undefined)).toBe('?');
    });

    it('takes a whole character, not half of one', () => {
        expect(initialOf({ firstName: '\u{1D4D0}lex' })).toBe('\u{1D4D0}');
    });

    it('shows "?" for a name of signs only, and skips signs before the first letter', () => {
        expect(initialOf({ firstName: '--' })).toBe('?');
        expect(initialOf({ firstName: '(Ann)' })).toBe('A');
    });

    it('ignores leading spaces in the name', () => {
        expect(initialOf({ firstName: '  lena' })).toBe('L');
    });
});

/** A screen reader is told the person's name, or the host's label for a person with no name to show. */
describe('UserAvatarComponent accessible name', () => {
    const nameOf = (user: UserAvatarComponent['user'], unnamedLabel?: string | null, status?: string | null): string => {
        const avatar = new UserAvatarComponent();
        avatar.user = user;
        avatar.unnamedLabel = unnamedLabel;
        avatar.status = status;
        return avatar.accessibleName;
    };

    it('is the name given', () => {
        expect(nameOf({ firstName: 'Ada Lovelace' }, 'No name')).toBe('Ada Lovelace');
    });

    it("is the host's label for a blank name, never the identifier", () => {
        expect(nameOf({ firstName: null, identifier: 'ada@example.test' }, 'No name')).toBe('No name');
        expect(nameOf({ firstName: '  ' }, 'No name')).toBe('No name');
    });

    it('is "?" without a label, or with a blank one', () => {
        expect(nameOf({ firstName: null })).toBe('?');
        expect(nameOf({ firstName: null }, '  ')).toBe('?');
    });

    it('adds the presence when its dot shows', () => {
        expect(nameOf({ firstName: null }, 'No name', 'away')).toBe('No name, away');
        expect(nameOf({ firstName: 'Ada' }, 'No name', 'unknown-state')).toBe('Ada');
    });
});
