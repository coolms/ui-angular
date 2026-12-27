import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { ElementRef, signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DIALOG_DATA } from '@angular/cdk/dialog';
import * as state from '@codemirror/state';
import * as view from '@codemirror/view';
import { Store } from '@ngxs/store';
import { ThemeService } from '@coolms/core-angular';
import { CodeEditorComponent, editableExtension } from './code-editor.component';
import { ToastService } from '../toast.service';
import { NativeDialogService } from '../dialog/native-dialog.service';
import { EDITOR_HOST, HostedSaveRefused, type HostedEditor } from '../editor-host/editor-host';
import { fileWithChanges } from '../editor-host/file-with-changes';
import type { VfsNodeDto } from '../../vfs/vfs.types';

/**
 * Drawn in a host page, the code editor draws only its body: it tells the host of each change and of a file it cannot
 * edit, hands it a save over the version the host names (If-Match) that answers the version written or the server's
 * refusal, and follows the host's read only in place. No dialog is needed. Built over stubs; the CodeMirror view is a
 * stand-in, so nothing here loads CodeMirror.
 */
describe('CodeEditorComponent -- drawn in a host page', () => {
    const CONTENT = '/api/v1/vfs/files/content?path=%2Fdocs%2Fa.txt';
    const COPIES = '/api/v1/vfs/files/binary';
    let http: HttpTestingController;
    let host: { readOnly: WritableSignal<boolean>; changed: Mock; refused: Mock; register: Mock };
    let editor: CodeEditorComponent;

    beforeEach(() => {
        host = { readOnly: signal(false), changed: vi.fn(), refused: vi.fn(), register: vi.fn() };
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: DIALOG_DATA, useValue: { node: { id: 'n1', name: 'a.txt', path: '/docs/a.txt', mimeType: 'text/plain' } as VfsNodeDto } },
                { provide: EDITOR_HOST, useValue: host },
                { provide: Store, useValue: { selectSnapshot: () => ({ vfs: { fileContentUrl: '/api/v1/vfs/files/content?path={path}', binaryWriteUrl: COPIES } }) } },
                { provide: ThemeService, useValue: { resolved: signal('light') } },
                { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
                { provide: NativeDialogService, useValue: { input: vi.fn() } },
                { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        editor = TestBed.runInInjectionContext(() => new CodeEditorComponent());
        vi.spyOn(editor as unknown as { initEditor: (content: string) => void }, 'initEditor').mockImplementation(((content: string) => {
            (editor as unknown as { editorView: unknown }).editorView = { state: { doc: { toString: () => content + ' edited' } } };
        }) as never);
        editor.ngAfterViewInit();
    });

    afterEach(() => http.verify());

    function registered(): HostedEditor {
        expect(host.register).toHaveBeenCalledTimes(1);
        return host.register.mock.calls[0]![0] as HostedEditor;
    }

    it('registers its save once the file is read, and hands the text as it stands', () => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ content: 'text', contentHash: 'h1' });
        expect(registered().text()).toBe('text edited');
        expect(host.refused).not.toHaveBeenCalled();
    });

    it('saves over the version the host names and answers the version written', async () => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ content: 'text', contentHash: 'h1' });
        const answer = registered().save('h1');
        const put = http.expectOne({ method: 'PUT', url: CONTENT });
        expect(put.request.headers.get('If-Match')).toBe('"h1"');
        expect(put.request.body).toEqual({ content: 'text edited' });
        put.flush({ contentHash: 'h2' });
        await expect(answer).resolves.toBe('h2');
        expect(editor.dirty()).toBe(false);
    });

    it('a save meanwhile (412) or a deletion meanwhile (404) is refused with its status and sentence, never retried', async () => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ content: 'text', contentHash: 'h1' });
        const changedMeanwhile = registered().save('h1');
        http.expectOne({ method: 'PUT', url: CONTENT }).flush({ detail: 'The file was changed.' }, { status: 412, statusText: 'Precondition Failed' });
        await expect(changedMeanwhile).rejects.toEqual(new HostedSaveRefused(412, 'The file was changed.'));
        const deletedMeanwhile = registered().save('h1');
        http.expectOne({ method: 'PUT', url: CONTENT }).flush(null, { status: 404, statusText: 'Not Found' });
        await expect(deletedMeanwhile).rejects.toMatchObject({ status: 404, sentence: null });
        http.expectNone({ method: 'POST' });
    });

    it('a copy is a new file beside the one opened, never over a file; the editor stays at its own', async () => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ content: 'text', contentHash: 'h1' });
        editor.dirty.set(true);
        const answer = registered().copy!(' a (copy).txt ');
        const post = http.expectOne({ method: 'POST', url: COPIES });
        const sent = post.request.body as FormData;
        expect([sent.get('path'), sent.get('overwrite')]).toEqual(['/docs/a (copy).txt', '0']);
        expect(await (sent.get('file') as File).text()).toBe('text edited');
        post.flush({ path: '/docs/a (copy)-1.txt', contentHash: 'c1' });
        await expect(answer, 'the path the server answered').resolves.toEqual({ path: '/docs/a (copy)-1.txt' });
        expect(editor.dirty(), 'this file has none of the edits').toBe(true);
        expect(editor.target(), 'still the file it opened').toEqual({ path: '/docs/a.txt', version: 'h1' });
    });

    it('a copy goes to the folder it is given, and names the file that was read', async () => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ content: 'text', contentHash: 'h1', fileId: 'n2' });
        const answer = registered().copy!('b.txt', '/home/u1/');
        const post = http.expectOne({ method: 'POST', url: COPIES });
        const sent = post.request.body as FormData;
        expect([sent.get('path'), sent.get('copyOf')]).toEqual(['/home/u1/b.txt', 'n2']);
        post.flush({ path: '/home/u1/b.txt', contentHash: 'c1' });
        await expect(answer).resolves.toEqual({ path: '/home/u1/b.txt' });
    });

    it('a copy whose folder is gone is refused for that, not as this file deleted', async () => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ content: 'text', contentHash: 'h1' });
        const answer = registered().copy!('b.txt', '/home/u1');
        http.expectOne({ method: 'POST', url: COPIES }).flush(null, { status: 404, statusText: 'Not Found' });
        await expect(answer).rejects.toEqual(new HostedSaveRefused(0, 'The folder for the copy is no longer there.'));
    });

    it('a copy the server refuses, or a name that is none, leaves the edits here, unsaved, and says why', async () => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ content: 'text', contentHash: 'h1' });
        editor.dirty.set(true);
        const taken = registered().copy!('b.txt');
        http.expectOne({ method: 'POST', url: COPIES }).flush(
            { type: '/errors/files/already-exists', status: 409, detail: 'Something with this name is already here.' },
            { status: 409, statusText: 'Conflict' },
        );
        await expect(taken).rejects.toEqual(new HostedSaveRefused(409, 'Something with this name is already here.'));
        for (const name of ['../b.txt', '..', '  ']) {
            await expect(registered().copy!(name)).rejects.toMatchObject({ status: 0 });
        }
        http.expectNone({ method: 'POST', url: COPIES });
        expect(editor.dirty()).toBe(true);
        expect(editor.saving()).toBe(false);
    });

    it('a file it cannot read, or whose version it cannot read, is refused with its reason and never registered', () => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush(null, { status: 500, statusText: 'Error' });
        expect(host.refused).toHaveBeenCalledWith('This file could not be read, so it cannot be edited here.');
        expect(host.register).not.toHaveBeenCalled();
    });

    it('an unversioned read is refused, not offered a save', () => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ content: 'text', contentHash: null });
        expect(host.refused).toHaveBeenCalledWith('The version of this file could not be read, so it is never saved over.');
        expect(host.register).not.toHaveBeenCalled();
    });

    it.each([
        ['a save', 'PUT', CONTENT, (): Promise<unknown> => registered().save('h1')],
        ['a copy', 'POST', COPIES, (): Promise<unknown> => registered().copy!('b.txt')],
    ])('cannot be typed in while %s runs, from before its text is read until the answer, a refusal too', async (_, method, url, act) => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ content: 'text', contentHash: 'h1' });
        const said: string[] = [];
        const same = { of: (value: unknown): unknown => value };
        Object.assign(editor as unknown as Record<string, unknown>, {
            cm: { state: { EditorState: { readOnly: same, changeFilter: same } }, view: { EditorView: { editable: same } } },
            editableCompartment: { reconfigure: ([readOnly]: [boolean]): string => (readOnly ? 'locked' : 'open') },
            editorView: {
                dispatch: ({ effects }: { effects: string }): void => void said.push(effects),
                state: { doc: { toString: (): string => { said.push('read'); return 'text edited'; } } },
            },
        });

        const refused = act();
        expect(said.slice(0, 2)).toEqual(['locked', 'read']);
        http.expectOne({ method, url }).flush(null, { status: 500, statusText: 'Error' });
        await expect(refused).rejects.toMatchObject({ status: 500 });
        TestBed.tick();
        expect(said.at(-1), 'after a refusal the words can be changed again').toBe('open');
    });
});

/** A locked text stays as it is, whatever asks: CodeMirror writes a picked suggestion without a question. */
describe('A locked text of the code editor', () => {
    const opened = (locked: boolean): state.EditorState =>
        state.EditorState.create({ doc: 'col', extensions: editableExtension({ state, view }, locked) });
    /** What picking a suggestion sends: the word in place of what was typed of it, and the cursor behind it. */
    const picked = {
        changes: { from: 0, to: 3, insert: 'columns' }, selection: { anchor: 7 }, userEvent: 'input.complete',
    };

    it('takes no suggestion, and the cursor stays in the text', () => {
        const after = opened(true).update(picked).state;
        expect(after.doc.toString()).toBe('col');
        expect(after.selection.main.head).toBeLessThanOrEqual(3);
    });

    it('can still be selected, and an open one takes the suggestion', () => {
        expect(opened(true).update({ selection: { anchor: 2 } }).state.selection.main.head).toBe(2);
        expect(opened(false).update(picked).state.doc.toString()).toBe('columns');
    });
});

/** The way on of a hosted editor whose file has an address of its own: the file with the changes in it, or why there is none. */
describe('The file with the changes made in a hosted editor', () => {
    const AT = { open: '/one/open', save: '/one/save', withChanges: '/one/with-changes' };
    let http: HttpTestingController;
    const ask = (): Promise<Blob> => fileWithChanges(TestBed.inject(HttpClient), AT, 'v1', { cells: [1] });

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
        http = TestBed.inject(HttpTestingController);
    });
    afterEach(() => http.verify());

    it('is asked for with what a save would send, over the version opened, and comes back as bytes', async () => {
        const done = ask();
        const asked = http.expectOne(AT.withChanges);
        const sent = asked.request;
        expect([sent.method, sent.headers.get('If-Match'), sent.body, sent.responseType]).toEqual(['POST', '"v1"', { cells: [1] }, 'blob']);
        asked.flush(new Blob(['PK']));
        expect(await (await done).text()).toBe('PK');
    });

    it('a refusal carries its status and the words of the server; no answer at all is refused too', async () => {
        const problem = { type: '/errors/one/gone', detail: 'That version is not kept.' };
        const asBytes = ask().catch((err: unknown) => err);
        http.expectOne(AT.withChanges).flush(new Blob([JSON.stringify(problem)]), { status: 410, statusText: 'Gone' });
        const refused = await asBytes as HostedSaveRefused;
        expect(refused).toBeInstanceOf(HostedSaveRefused);
        expect([refused.status, refused.sentence]).toEqual([410, 'That version is not kept.']);

        const unheard = ask().catch((err: unknown) => err);
        http.expectOne(AT.withChanges).error(new ProgressEvent('error'));
        const offline = await unheard as HostedSaveRefused;
        expect(offline).toBeInstanceOf(HostedSaveRefused);
        expect([offline.status, typeof offline.sentence]).toEqual([0, 'string']);
    });
});
