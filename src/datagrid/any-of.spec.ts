import { anyOf, inSentence } from './any-of';

describe('a filter that holds nothing yet', () => {
    it('reads "Any" and the label in sentence case, never between dashes', () => {
        expect(anyOf('Module')).toBe('Any module');
        expect(anyOf('Display name')).toBe('Any display name');
        expect(anyOf('')).toBe('Any');
        expect(anyOf(null)).toBe('Any');
    });

    it('keeps an abbreviation at the start of a label as it is', () => {
        expect(inSentence('URL')).toBe('URL');
        expect(inSentence('ID')).toBe('ID');
        expect(inSentence('A')).toBe('a');
        expect(inSentence('Source')).toBe('source');
    });
});
