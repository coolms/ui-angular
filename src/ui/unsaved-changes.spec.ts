import { Dialog, DialogModule, type DialogRef } from '@angular/cdk/dialog';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { type Observable, of } from 'rxjs';

import { provideDialogsCloseOnNavigation } from './dialog/dialogs-close-on-navigation';
import { type UnsavedChangesChoice, UnsavedChangesDialogComponent } from './dialog/unsaved-changes-dialog.component';
import { unsavedChangesGuard, withUnsavedChangesGuard } from './unsaved-changes.guard';
import { UnsavedChangesService } from './unsaved-changes.service';

@Component({ standalone: true, template: '<p>an editor</p>' })
class SomeEditorComponent {}

@Component({ standalone: true, imports: [RouterOutlet], template: '<router-outlet />' })
class ShellComponent {}

@Component({ standalone: true, template: '<p>a page</p>' })
class SomePageComponent {}

/** A page that holds unsaved work itself, as the routed editors do. */
@Component({ standalone: true, template: '<p>an editing page</p>' })
class EditingPageComponent {
    static dirtyNow = false;
    readonly dirty = signal(EditingPageComponent.dirtyNow);
}

/** An editor that may hold unsaved changes, and whose save succeeds or not. */
function anEditor(dirty: boolean, saves = true): { isDirty: () => boolean; save: () => Observable<boolean>; saved: number } {
    const editor = {
        saved: 0,
        isDirty: () => dirty,
        save: () => { editor.saved += 1; if (saves) dirty = false; return of(saves); },
    };
    return editor;
}

/** Before unsaved changes would be lost -- leaving the page, closing the tab -- the person is asked: Save, Don't save, Cancel. */
describe('UnsavedChangesService and the shell guard', () => {
    let dialog: Dialog;
    let router: Router;
    let unsaved: UnsavedChangesService;

    beforeEach(async () => {
        EditingPageComponent.dirtyNow = false;
        TestBed.configureTestingModule({
            imports: [DialogModule],
            providers: [
                provideRouter([withUnsavedChangesGuard({
                    path: '',
                    component: ShellComponent,
                    children: [
                        { path: 'one', component: SomePageComponent },
                        { path: 'two', component: SomePageComponent },
                        { path: 'editing', component: EditingPageComponent, canDeactivate: [unsavedChangesGuard] },
                    ],
                })]),
                provideDialogsCloseOnNavigation(),
            ],
        });
        dialog = TestBed.inject(Dialog);
        router = TestBed.inject(Router);
        unsaved = TestBed.inject(UnsavedChangesService);
        await router.navigateByUrl('/one');
    });
    afterEach(() => dialog.closeAll());

    /** The questions asked so far, the last one open. */
    const questions = (): DialogRef<UnsavedChangesChoice, UnsavedChangesDialogComponent>[] =>
        dialog.openDialogs.filter((r) => r.componentInstance instanceof UnsavedChangesDialogComponent) as
            DialogRef<UnsavedChangesChoice, UnsavedChangesDialogComponent>[];

    async function theQuestion(): Promise<DialogRef<UnsavedChangesChoice, UnsavedChangesDialogComponent>> {
        for (let i = 0; i < 20; i++) {
            const open = questions();
            if (open.length > 0) return open[open.length - 1];
            await new Promise((r) => setTimeout(r));
        }
        throw new Error('the question was not asked');
    }

    /** An editor dialog open over the page, registered as the editors register. */
    function openEditor(editor: ReturnType<typeof anEditor>, name = 'Review workflow'): DialogRef<unknown, SomeEditorComponent> {
        const ref = dialog.open(SomeEditorComponent);
        const stop = unsaved.watch(ref, editor.isDirty, { save: editor.save, name: () => name });
        ref.closed.subscribe(() => stop());
        return ref;
    }

    it('with nothing unsaved, the page changes without a question and the dialog closes', async () => {
        const editor = openEditor(anEditor(false));
        expect(await router.navigateByUrl('/two')).toBeTrue();
        expect(dialog.openDialogs).not.toContain(editor);
    });

    it('Cancel stays: the page and the editor with its changes are as they were', async () => {
        const editor = openEditor(anEditor(true));
        const leaving = router.navigateByUrl('/two');
        const question = await theQuestion();
        expect(question.componentInstance!.message).toContain('Review workflow');
        expect(question.componentInstance!.canSave).toBeTrue();
        question.componentInstance!.close('cancel');

        expect(await leaving).toBeFalse();
        expect(router.url).toBe('/one');
        expect(dialog.openDialogs).toContain(editor);
    });

    it('Don\'t save goes on: the page changes and the editor closes, nothing saved', async () => {
        const editing = anEditor(true);
        const editor = openEditor(editing);
        const leaving = router.navigateByUrl('/two');
        (await theQuestion()).componentInstance!.close('discard');

        expect(await leaving).toBeTrue();
        expect(router.url).toBe('/two');
        expect(editing.saved).toBe(0);
        expect(dialog.openDialogs).not.toContain(editor);
    });

    it('Save saves first, then the page changes', async () => {
        const editing = anEditor(true);
        openEditor(editing);
        const leaving = router.navigateByUrl('/two');
        (await theQuestion()).componentInstance!.close('save');

        expect(await leaving).toBeTrue();
        expect(editing.saved).toBe(1);
        expect(router.url).toBe('/two');
    });

    it('a save that does not happen keeps the page and the editor', async () => {
        const editor = openEditor(anEditor(true, false));
        const leaving = router.navigateByUrl('/two');
        (await theQuestion()).componentInstance!.close('save');

        expect(await leaving).toBeFalse();
        expect(router.url).toBe('/one');
        expect(dialog.openDialogs).toContain(editor);
    });

    it('closing the question (X, backdrop, Esc) is Cancel', async () => {
        openEditor(anEditor(true));
        const leaving = router.navigateByUrl('/two');
        (await theQuestion()).close();
        expect(await leaving).toBeFalse();
    });

    it('an editor that cannot save is offered Don\'t save and Cancel only', async () => {
        const ref = dialog.open(SomeEditorComponent);
        unsaved.watch(ref, () => true);
        const leaving = router.navigateByUrl('/two');
        const question = await theQuestion();
        expect(question.componentInstance!.canSave).toBeFalse();
        question.componentInstance!.close('discard');
        expect(await leaving).toBeTrue();
    });

    it('a routed editing page with its own guard is asked about once, not once per guard', async () => {
        EditingPageComponent.dirtyNow = true;
        await router.navigateByUrl('/editing');
        const page = { dirty: true };
        unsaved.watch(page, () => page.dirty);
        const asked = spyOn(unsaved, 'ask').and.callThrough();
        const leaving = router.navigateByUrl('/two');
        (await theQuestion()).componentInstance!.close('discard');
        expect(await leaving).toBeTrue();
        expect(asked).toHaveBeenCalledTimes(1);
        expect(router.url).toBe('/two');
    });

    it('closing the tab with unsaved changes gets the browser\'s warning; with none, it does not', () => {
        // The service's own beforeunload listener, called with a stand-in event: a real beforeunload dispatched on the
        // window is read by the test runner as the page reloading.
        let listener: ((event: BeforeUnloadEvent) => void) | undefined;
        spyOn(window, 'addEventListener').and.callFake(((type: string, handler: EventListener) => {
            if (type === 'beforeunload') listener = handler as (event: BeforeUnloadEvent) => void;
        }) as typeof window.addEventListener);
        const service = TestBed.runInInjectionContext(() => new UnsavedChangesService());
        expect(listener).withContext('listens for beforeunload').toBeDefined();
        const unload = (): boolean => {
            let prevented = false;
            listener!({ preventDefault: () => { prevented = true; }, returnValue: undefined } as unknown as BeforeUnloadEvent);
            return prevented;
        };
        expect(unload()).withContext('nothing open').toBeFalse();
        const stop = service.watch({}, () => true);
        expect(unload()).withContext('unsaved').toBeTrue();
        stop();
        expect(unload()).withContext('closed').toBeFalse();
    });

    it('Cancel has the focus: Enter or Space on the question never throws work away', async () => {
        openEditor(anEditor(true));
        void router.navigateByUrl('/two');
        const question = await theQuestion();
        const cancel = document.querySelector('[data-choice="cancel"]');
        expect(cancel?.hasAttribute('cdkFocusInitial')).toBeTrue();
        question.componentInstance!.close('cancel');
    });
});
