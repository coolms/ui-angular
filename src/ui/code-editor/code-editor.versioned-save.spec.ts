import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { ElementRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Store } from '@ngxs/store';
import { Subject } from 'rxjs';
import { ThemeService } from '@coolms/core-angular';
import { CodeEditorComponent } from './code-editor.component';
import { ToastService } from '../toast.service';
import { NativeDialogService } from '../dialog/native-dialog.service';
import { VFS_NODE_WATCH, type VfsNodeChange } from '../../vfs/vfs-node-watch';
import type { VfsNodeDto } from '../../vfs/vfs.types';

/**
 * The code editor's save names the version it opened: Save never silently recreates the file or overwrites a newer
 * version. It sends the version it opened (If-Match); on 404 or 412 it offers to save as a copy; and a read that named
 * no version is never saved over at all. Built directly over stubs; the CodeMirror view is a stand-in that holds the text, so nothing here loads CodeMirror.
 */
describe('CodeEditorComponent -- a save names the version it opened', () => {
    const CONTENT = '/api/v1/vfs/files/content?path=%2Fdocs%2Fa.txt';
    const BINARY = '/api/v1/vfs/files/binary';
    let http: HttpTestingController;
    let toast: { success: Mock; error: Mock };
    let input: Mock;
    let changes: Subject<VfsNodeChange>;
    let editor: CodeEditorComponent;

    beforeEach(() => {
        toast = { success: vi.fn(), error: vi.fn() };
        input = vi.fn().mockResolvedValue('a (copy).txt');
        changes = new Subject<VfsNodeChange>();
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: DIALOG_DATA, useValue: { node: { id: 'n1', name: 'a.txt', path: '/docs/a.txt', mimeType: 'text/plain' } as VfsNodeDto } },
                { provide: DialogRef, useValue: { close: (): void => undefined } },
                { provide: Store, useValue: { selectSnapshot: () => ({ vfs: { fileContentUrl: '/api/v1/vfs/files/content?path={path}', binaryWriteUrl: BINARY } }) } },
                { provide: ThemeService, useValue: { resolved: signal('light') } },
                { provide: ToastService, useValue: toast },
                { provide: NativeDialogService, useValue: { input } },
                { provide: VFS_NODE_WATCH, useValue: () => changes },
                { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        editor = TestBed.runInInjectionContext(() => new CodeEditorComponent());
        // No CodeMirror: initEditor is replaced by a view holding the text, as the real one would.
        vi.spyOn(editor as unknown as { initEditor: (content: string) => void }, 'initEditor').mockImplementation(((content: string) => {
            (editor as unknown as { editorView: unknown }).editorView = { state: { doc: { toString: () => content + ' edited' } } };
        }) as never);
        editor.ngAfterViewInit();
    });

    afterEach(() => http.verify());

    function opened(version: string | null): void {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ content: 'text', contentHash: version });
        editor.dirty.set(true);
    }

    it('keeps the version the file was read at, and the save sends it as If-Match', () => {
        opened('h1');
        editor.save();
        const put = http.expectOne({ method: 'PUT', url: CONTENT });
        expect(put.request.headers.get('If-Match')).toBe('"h1"');
        put.flush({ contentHash: 'h2' });
        expect(editor.target().version, 'the version the save answered').toBe('h2');
        expect(editor.dirty()).toBe(false);

        editor.dirty.set(true);
        editor.save();
        expect(http.expectOne({ method: 'PUT', url: CONTENT }).request.headers.get('If-Match')).toBe('"h2"');
    });

    it('a 412 says the file changed and offers a copy, written with overwrite off -- never over the file', async () => {
        opened('h1');
        editor.save();
        http.expectOne({ method: 'PUT', url: CONTENT }).flush({ detail: 'changed' }, { status: 412, statusText: 'Precondition Failed' });
        expect(editor.notice()).toBe('changed');
        await Promise.resolve();
        await Promise.resolve();
        expect(input).toHaveBeenCalledTimes(1);
        const post = http.expectOne({ method: 'POST', url: BINARY });
        const form = post.request.body as FormData;
        expect(form.get('path')).toBe('/docs/a (copy).txt');
        expect(form.get('overwrite')).toBe('0');
        post.flush({ contentHash: 'c1' });
        expect(editor.target()).toEqual({ path: '/docs/a (copy).txt', version: 'c1' });
        expect(editor.notice()).toBeNull();
    });

    it('a copy names the file it is made from, and a copy of that copy names the copy', async () => {
        const refused = async (path: string, answer: object): Promise<FormData> => {
            editor.dirty.set(true);
            editor.save();
            http.expectOne({ method: 'PUT', url: `/api/v1/vfs/files/content?path=${encodeURIComponent(path)}` })
                .flush({ detail: 'changed' }, { status: 412, statusText: 'Precondition Failed' });
            await Promise.resolve();
            await Promise.resolve();
            const post = http.expectOne({ method: 'POST', url: BINARY });
            post.flush({ contentHash: 'c1', ...answer });
            return post.request.body as FormData;
        };
        opened('h1');
        expect((await refused('/docs/a.txt', { id: 'n2' })).getAll('copyOf')).toEqual(['n1']);
        expect((await refused('/docs/a (copy).txt', {})).getAll('copyOf')).toEqual(['n2']);
        expect((await refused('/docs/a (copy).txt', {})).getAll('copyOf'), 'never without a source').toEqual(['n2']);
    });

    it('a refused copy says the server\'s declared words, naming the copy', async () => {
        opened('h1');
        editor.save();
        http.expectOne({ method: 'PUT', url: CONTENT }).flush({ detail: 'changed' }, { status: 412, statusText: 'Precondition Failed' });
        await Promise.resolve();
        await Promise.resolve();
        http.expectOne({ method: 'POST', url: BINARY })
            .flush({ type: '/errors/files/already-exists', title: 'Already exists', status: 409, detail: 'A file named a (copy).txt is already here.' }, { status: 409, statusText: 'Conflict' });
        expect(toast.error).toHaveBeenCalledExactlyOnceWith('A file named a (copy).txt is already here.', 'a (copy).txt');
    });

    it('a 404 says the file was deleted and offers a copy; declined, nothing is written and the edits stay', async () => {
        input.mockResolvedValue(null);
        opened('h1');
        editor.save();
        http.expectOne({ method: 'PUT', url: CONTENT }).flush({ detail: 'gone' }, { status: 404, statusText: 'Not Found' });
        expect(editor.notice()).toBe('deleted');
        await Promise.resolve();
        await Promise.resolve();
        expect(input).toHaveBeenCalledTimes(1);
        http.expectNone({ method: 'POST', url: BINARY });
        expect(editor.dirty(), 'the edits stay').toBe(true);
    });

    it('once the file moved on, Save never goes to it again: it offers the copy instead', async () => {
        opened('h1');
        changes.next({ kind: 'deleted' });
        editor.save();
        http.expectNone({ method: 'PUT', url: CONTENT });
        await Promise.resolve();
        expect(input).toHaveBeenCalledTimes(1);
        http.match({ method: 'POST', url: BINARY }).forEach(r => r.flush({ contentHash: 'c1' }));
    });

    it('a change elsewhere is said at once; the editor\'s own save, told apart by its version, is not', () => {
        opened('h1');
        editor.save();
        http.expectOne({ method: 'PUT', url: CONTENT }).flush({ contentHash: 'h2' });
        changes.next({ kind: 'changed', version: 'h2' });
        expect(editor.notice(), 'its own save').toBeNull();
        changes.next({ kind: 'changed', version: 'h3' });
        expect(editor.notice()).toBe('changed');
    });

    it('the change event of its own save, arriving before the save\'s answer, is not said', () => {
        opened('h1');
        editor.save();
        const put = http.expectOne({ method: 'PUT', url: CONTENT });
        changes.next({ kind: 'changed', version: 'h2' });
        expect(editor.notice(), 'held while the save is in flight').toBeNull();
        put.flush({ contentHash: 'h2' });
        expect(editor.notice(), 'judged against the version the save answered').toBeNull();
    });

    it('a change elsewhere while its save is in flight is said once the answer is in', () => {
        opened('h1');
        editor.save();
        const put = http.expectOne({ method: 'PUT', url: CONTENT });
        changes.next({ kind: 'changed', version: 'h9' });
        expect(editor.notice()).toBeNull();
        put.flush({ contentHash: 'h2' });
        expect(editor.notice()).toBe('changed');
    });

    it('a read that names no version is shown, never saved over: Save offers the copy', async () => {
        opened(null);
        expect(editor.notice()).toBe('unversioned');
        editor.save();
        http.expectNone({ method: 'PUT', url: CONTENT });
        await Promise.resolve();
        await Promise.resolve();
        expect(input).toHaveBeenCalledTimes(1);
        const post = http.expectOne({ method: 'POST', url: BINARY });
        expect((post.request.body as FormData).get('overwrite')).toBe('0');
        post.flush({ contentHash: 'c1' });
        expect(editor.target()).toEqual({ path: '/docs/a (copy).txt', version: 'c1' });
        expect(editor.notice()).toBeNull();
    });

    it('a file that could not be read is not opened empty, and Save never writes it', () => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ detail: 'no' }, { status: 403, statusText: 'Forbidden' });
        expect(editor.notice()).toBe('unreadable');
        editor.dirty.set(true);
        editor.save();
        http.expectNone({ method: 'PUT', url: CONTENT });
    });

    describe('typed while a save runs', () => {
        let now: string;

        /** The stand-in's text, which a test types into. */
        function typing(): void {
            now = 'text edited';
            (editor as unknown as { editorView: unknown }).editorView = { state: { doc: { toString: () => now } } };
        }

        it('is unsaved still when the save answers, and the next save sends it over the version written', () => {
            opened('h1');
            typing();
            editor.save();
            const put = http.expectOne({ method: 'PUT', url: CONTENT });
            now = 'text edited, and more';
            put.flush({ contentHash: 'h2' });
            expect(editor.saving()).toBe(false);
            expect(editor.dirty(), 'the words typed meanwhile are in no file').toBe(true);

            editor.save();
            const next = http.expectOne({ method: 'PUT', url: CONTENT });
            expect(next.request.body).toEqual({ content: 'text edited, and more' });
            expect(next.request.headers.get('If-Match')).toBe('"h2"');
            next.flush({ contentHash: 'h3' });
            expect(editor.dirty()).toBe(false);
        });

        it('typed and taken back again leaves nothing unsaved', () => {
            opened('h1');
            typing();
            editor.save();
            now = 'text edited, and more';
            now = 'text edited';
            http.expectOne({ method: 'PUT', url: CONTENT }).flush({ contentHash: 'h2' });
            expect(editor.dirty()).toBe(false);
        });

        it('is unsaved still when a copy was written', async () => {
            opened('h1');
            typing();
            changes.next({ kind: 'deleted' });
            editor.save();
            await Promise.resolve();
            await Promise.resolve();
            const post = http.expectOne({ method: 'POST', url: BINARY });
            now = 'text edited, and more';
            post.flush({ contentHash: 'c1' });
            expect(editor.target().path).toBe('/docs/a (copy).txt');
            expect(editor.dirty(), 'the copy has not got the words typed meanwhile').toBe(true);
        });
    });
});
