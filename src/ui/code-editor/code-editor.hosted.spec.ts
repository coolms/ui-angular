import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { ElementRef, signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DIALOG_DATA } from '@angular/cdk/dialog';
import { Store } from '@ngxs/store';
import { ThemeService } from '@coolms/core-angular';
import { CodeEditorComponent } from './code-editor.component';
import { ToastService } from '../toast.service';
import { NativeDialogService } from '../dialog/native-dialog.service';
import { EDITOR_HOST, HostedSaveRefused, type HostedEditor } from '../editor-host/editor-host';
import type { VfsNodeDto } from '../../vfs/vfs.types';

/**
 * Drawn in a host page, the code editor draws only its body: it tells the host of each change and of a file it cannot
 * edit, hands it a save over the version the host names (If-Match) that answers the version written or the server's
 * refusal, and follows the host's read only in place. No dialog is needed. Built over stubs; the CodeMirror view is a
 * stand-in, so nothing here loads CodeMirror.
 */
describe('CodeEditorComponent -- drawn in a host page', () => {
    const CONTENT = '/api/v1/vfs/files/content?path=%2Fdocs%2Fa.txt';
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
                { provide: Store, useValue: { selectSnapshot: () => ({ vfs: { fileContentUrl: '/api/v1/vfs/files/content?path={path}' } }) } },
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

    it('cannot be typed in while a save runs, from before its text is read until the answer, a refusal too', async () => {
        http.expectOne({ method: 'GET', url: CONTENT }).flush({ content: 'text', contentHash: 'h1' });
        const said: string[] = [];
        const same = { of: (value: unknown): unknown => value };
        Object.assign(editor as unknown as Record<string, unknown>, {
            cm: { state: { EditorState: { readOnly: same } }, view: { EditorView: { editable: same } } },
            editableCompartment: { reconfigure: ([readOnly]: [boolean]): string => (readOnly ? 'locked' : 'open') },
            editorView: {
                dispatch: ({ effects }: { effects: string }): void => void said.push(effects),
                state: { doc: { toString: (): string => { said.push('read'); return 'text edited'; } } },
            },
        });

        const refused = registered().save('h1');
        expect(said.slice(0, 2)).toEqual(['locked', 'read']);
        http.expectOne({ method: 'PUT', url: CONTENT }).flush(null, { status: 500, statusText: 'Error' });
        await expect(refused).rejects.toMatchObject({ status: 500 });
        TestBed.tick();
        expect(said.at(-1), 'after a refusal the words can be changed again').toBe('open');
    });
});
