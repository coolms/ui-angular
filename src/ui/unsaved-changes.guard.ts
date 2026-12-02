import { inject } from '@angular/core';
import { type CanActivateChildFn, type CanDeactivateFn, type Route, Router } from '@angular/router';

import { UnsavedChangesService } from './unsaved-changes.service';

/**
 * A route component that can hold unsaved work.
 *
 * Structural on purpose: any component exposing `dirty()` qualifies, so the
 * guard needs no registry and no base class to extend.
 */
export interface HasUnsavedChanges {
    dirty(): boolean;
}

/** The navigation in progress, so every guard that sees it gets the one answer. */
const navigationId = (): number | undefined => inject(Router).getCurrentNavigation()?.id;

/**
 * Asks before the ROUTER leaves a page with unsaved work.
 *
 * The layers, and why each is needed:
 *
 *   dialog close     the editor's own question -- Cancel, the X, Esc, the backdrop
 *   beforeunload     UnsavedChangesService -- tab close, reload
 *   canDeactivate    THIS -- a sidebar link, the back button, any in-SPA nav away from a page with unsaved work
 *   the shell route  withUnsavedChangesGuard -- the same for an editor open in a dialog over the page
 *
 * Every layer asks through UnsavedChangesService: Save, Don't save or Cancel, once per page change.
 *
 *  Attach this ONLY to routes whose component actually exposes `dirty()`.
 * Adding it to a route that does not is worse than leaving it off -- the route
 * config then reads as guarded while nothing is checked, and the next person
 * has no reason to look.
 */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) => {
    // Optional-called rather than assumed: a component can be destroyed or
    // mid-init when the router asks, and a guard that throws would strand the
    // user on the page with no way out -- a worse failure than the one it
    // exists to prevent.
    if (true !== component?.dirty?.()) return true;

    return inject(UnsavedChangesService).mayLeave(navigationId(), true);
};

/** Moving to another page below the route asks first about any editor's unsaved changes, dialogs included. */
export const unsavedChangesChildGuard: CanActivateChildFn = () =>
    inject(UnsavedChangesService).mayLeave(navigationId());

/** Leaving the route altogether (signing out, say) asks first about any editor's unsaved changes. */
export const unsavedChangesLeaveGuard: CanDeactivateFn<unknown> = () =>
    inject(UnsavedChangesService).mayLeave(navigationId());

/**
 * The route, usually the application's shell, guarded for unsaved changes in any editor registered with
 * UnsavedChangesService, an editor open in a dialog included: moving to any page below it (lazy pages too) and
 * leaving it altogether both ask first.
 */
export function withUnsavedChangesGuard(route: Route): Route {
    return {
        ...route,
        canActivateChild: [...(route.canActivateChild ?? []), unsavedChangesChildGuard],
        canDeactivate: [...(route.canDeactivate ?? []), unsavedChangesLeaveGuard],
    };
}
