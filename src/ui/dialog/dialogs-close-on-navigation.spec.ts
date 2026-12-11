import { vi } from 'vitest';
import { Dialog, DialogModule } from '@angular/cdk/dialog';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { provideDialogsCloseOnNavigation } from './dialogs-close-on-navigation';

@Component({ standalone: true, template: '<p>a dialog</p>' })
class SomeDialogComponent {}

@Component({ standalone: true, template: '<p>a page</p>' })
class SomePageComponent {}

/** A dialog belongs to the page it was opened on: the page changing closes it. */
describe('provideDialogsCloseOnNavigation', () => {
    function setUp(withIt: boolean): { dialog: Dialog; router: Router } {
        TestBed.configureTestingModule({
            imports: [DialogModule],
            providers: [
                provideRouter([{ path: 'one', component: SomePageComponent }, { path: 'two', component: SomePageComponent }]),
                ...(withIt ? [provideDialogsCloseOnNavigation()] : []),
            ],
        });
        return { dialog: TestBed.inject(Dialog), router: TestBed.inject(Router) };
    }
    afterEach(() => TestBed.inject(Dialog).closeAll());

    it('closes every open dialog when the route changes', async () => {
        const { dialog, router } = setUp(true);
        await router.navigateByUrl('/one');
        dialog.open(SomeDialogComponent);
        dialog.open(SomeDialogComponent);
        expect(dialog.openDialogs.length).toBe(2);

        await router.navigateByUrl('/two');
        expect(dialog.openDialogs.length).toBe(0);
    });

    it('a dialog that navigates from inside closes as it goes', async () => {
        const { dialog, router } = setUp(true);
        await router.navigateByUrl('/one');
        const ref = dialog.open(SomeDialogComponent);
        const closed = vi.fn();
        ref.closed.subscribe(closed);

        // An action in the dialog that navigates: the dialog does not stay over the next page.
        await router.navigateByUrl('/two');
        expect(closed).toHaveBeenCalled();
        expect(dialog.openDialogs).not.toContain(ref);
    });

    it('a navigation that changes only the query or the fragment stays on the page, and so does the dialog', async () => {
        const { dialog, router } = setUp(true);
        await router.navigateByUrl('/one');
        const ref = dialog.open(SomeDialogComponent);

        // A settings pane or a tab kept in the URL: the page is the same.
        await router.navigate([], { queryParams: { settings: 'signature' }, queryParamsHandling: 'merge', replaceUrl: true });
        expect(router.url).toBe('/one?settings=signature');
        expect(dialog.openDialogs).toContain(ref);

        await router.navigateByUrl('/one?settings=filters#rules');
        expect(dialog.openDialogs).toContain(ref);

        await router.navigateByUrl('/two?settings=filters');
        expect(dialog.openDialogs).not.toContain(ref);
    });

    it('without it, a route change leaves the dialog open (what CDK alone does for in-app navigation)', async () => {
        const { dialog, router } = setUp(false);
        await router.navigateByUrl('/one');
        dialog.open(SomeDialogComponent);
        await router.navigateByUrl('/two');
        expect(dialog.openDialogs.length).toBe(1);
    });
});
