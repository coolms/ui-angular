import { spaceTitle } from './space-dto';

/** A section's documents space reads "Section: <the section's label>"; the prefix is the interface's, the label its own. */
describe('spaceTitle -- what a space is called on screen', () => {
    it('a section\'s space is prefixed "Section: " before its own label', () => {
        expect(spaceTitle({ label: 'Main Site', kind: 'section' })).toBe('Section: Main Site');
    });

    it('a personal or shared space, and one whose server says no kind, keep their label as it is', () => {
        expect(spaceTitle({ label: 'Personal', kind: 'personal' })).toBe('Personal');
        expect(spaceTitle({ label: 'Shared', kind: 'shared' })).toBe('Shared');
        expect(spaceTitle({ label: 'Site: Main Site' })).toBe('Site: Main Site');
        expect(spaceTitle({ label: 'Site: Main Site', kind: null })).toBe('Site: Main Site');
    });
});
