import { Dialog } from '@angular/cdk/dialog';
import { DestroyRef, type EnvironmentProviders, Injectable, inject, provideEnvironmentInitializer } from '@angular/core';
import { GuardsCheckEnd, Router, type UrlTree } from '@angular/router';
import { filter } from 'rxjs';

/** A URL's page: its path with matrix parameters, without the query or the fragment. */
function pageOf(tree: UrlTree): string {
    return tree.root.toString();
}

/**
 * Every open dialog closes when the page changes. A dialog belongs to the page it was opened on: when the route moves
 * -- a link, a button that navigates, the browser's back -- the dialogs over the old page close, so none is left over
 * a page it no longer belongs to. An action inside a dialog that navigates therefore closes the dialog first.
 *
 * They close once the route's guards have let the change go ahead, never before: an editor with unsaved changes is
 * asked about first (withUnsavedChangesGuard), and on Cancel the page and its dialogs stay as they were.
 *
 * CDK's own `closeOnNavigation` hears only the browser's history (popstate); this hears the router, which every
 * in-app navigation goes through.
 */
@Injectable({ providedIn: 'root' })
export class DialogsCloseOnNavigation {
    private readonly dialog = inject(Dialog);

    constructor() {
        const router = inject(Router);
        const subscription = router.events
            .pipe(
                filter((event): event is GuardsCheckEnd => event instanceof GuardsCheckEnd && event.shouldActivate),
                // Only a change of page closes them: a navigation that changes the query or the fragment alone (a
                // settings pane, a tab, a selection kept in the URL) stays on the page, and so do its dialogs.
                filter((event) => pageOf(router.parseUrl(event.urlAfterRedirects)) !== pageOf(router.parseUrl(router.url))),
            )
            .subscribe(() => {
                if (this.dialog.openDialogs.length > 0) {
                    this.dialog.closeAll();
                }
            });
        inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
    }
}

/** Makes every dialog close when the page changes; provide it once, in the application's providers. */
export function provideDialogsCloseOnNavigation(): EnvironmentProviders {
    return provideEnvironmentInitializer(() => {
        inject(DialogsCloseOnNavigation);
    });
}
