import { copyNameRefusal } from './code-editor.component';

/** The copy a refused save offers is named by the person: a file's own name, in the folder of the file. */
describe('CodeEditorComponent -- the copy\'s name', () => {
    it('takes a file name', () => {
        expect(copyNameRefusal('site (copy).css')).toBeNull();
        expect(copyNameRefusal('.env.local')).withContext('a name that starts with a dot is a file name').toBeNull();
        expect(copyNameRefusal('...')).toBeNull();
    });

    it('refuses a folder in the name', () => {
        expect(copyNameRefusal('other/site.css')).toBe('A name, without a folder');
    });

    it('refuses "." and "..", which name the folder and the one above it, spaces around them too', () => {
        expect(copyNameRefusal('.')).toBe('A file name, not "." or ".."');
        expect(copyNameRefusal('..')).toBe('A file name, not "." or ".."');
        expect(copyNameRefusal(' .. ')).toBe('A file name, not "." or ".."');
    });
});
