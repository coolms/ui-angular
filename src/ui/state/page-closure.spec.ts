import { computed, signal } from '@angular/core';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Store } from '@ngxs/store';
import { of } from 'rxjs';
import { ELEVATION_REQUIRED_PROBLEM_TYPE, ElevationService, ErrorHandlerService } from '@coolms/core-angular';
import { CmsListPageComponent } from '../cms-list-page.component';
import { ConfirmDialogService } from '../confirm-dialog.service';
import { ToastService } from '../toast.service';
import { PAGE_CLOSURE, type PageClosure } from './page-closure';
import { StateComponent } from './state.component';

/**
 * A state asking for elevation in place of content closes the page while it is shown, and opens it again when it
 * changes or goes; a list page leaves out its count while the page is closed.
 */
describe('PAGE_CLOSURE', () => {
    let closers: Set<object>;
    let closure: PageClosure;

    beforeEach(() => {
        closers = new Set();
        const count = signal(0);
        closure = {
            closed: computed(() => count() > 0),
            close: (by) => { closers.add(by); count.set(closers.size); },
            open: (by) => { closers.delete(by); count.set(closers.size); },
        };
        TestBed.configureTestingModule({
            imports: [StateComponent, CmsListPageComponent],
            providers: [
                { provide: PAGE_CLOSURE, useValue: closure },
                { provide: ElevationService, useValue: { offerFor: () => of(true), elevated: () => false, available: true } },
            ],
        });
    });

    it('closes the page while a state asks for elevation, and opens it when the state changes or goes', () => {
        const fixture = TestBed.createComponent(StateComponent);
        fixture.componentRef.setInput('kind', 'elevation-required');
        fixture.componentRef.setInput('title', 'This list needs an elevated session');
        fixture.detectChanges();
        expect(closure.closed()).toBe(true);

        fixture.componentRef.setInput('kind', 'empty');
        fixture.detectChanges();
        expect(closure.closed(), 'another kind').toBe(false);

        fixture.componentRef.setInput('kind', 'elevation-required');
        fixture.detectChanges();
        expect(closure.closed()).toBe(true);
        fixture.destroy();
        expect(closure.closed(), 'gone').toBe(false);
    });

    it('closes the page for an error the server refused for want of elevation, as it is drawn; not for a 500 or a 403', () => {
        const refusal = (status: number, type?: string) => new HttpErrorResponse({
            status, statusText: 'x', url: '/api/v1/backups', error: type === undefined ? { detail: 'No.' } : { type, detail: 'Elevate.' },
        });
        for (const [error, closes] of [
            [refusal(403, ELEVATION_REQUIRED_PROBLEM_TYPE), true],
            [refusal(500), false],
            [refusal(403), false],
        ] as const) {
            const fixture = TestBed.createComponent(StateComponent);
            fixture.componentRef.setInput('kind', 'error');
            fixture.componentRef.setInput('title', 'Backups could not be loaded');
            fixture.componentRef.setInput('error', error);
            fixture.detectChanges();
            expect(closure.closed(), `${error.status} ${JSON.stringify(error.error)}`).toBe(closes);
            fixture.destroy();
            expect(closure.closed()).toBe(false);
        }
    });

    it('leaves the page open for an elevation state beside text (inline)', () => {
        const fixture = TestBed.createComponent(StateComponent);
        fixture.componentRef.setInput('kind', 'elevation-required');
        fixture.componentRef.setInput('title', 'Needs an elevated session');
        fixture.componentRef.setInput('placement', 'inline');
        fixture.detectChanges();
        expect(closure.closed()).toBe(false);
    });

    it('leaves the page open for every other kind', () => {
        for (const kind of ['empty', 'error', 'loading', 'denied'] as const) {
            const fixture = TestBed.createComponent(StateComponent);
            fixture.componentRef.setInput('kind', kind);
            fixture.componentRef.setInput('title', 'A state');
            fixture.detectChanges();
            expect(closure.closed(), kind).toBe(false);
            fixture.destroy();
        }
    });

    it('a list page leaves out its count while the page is closed', () => {
        const fixture = TestBed.createComponent(CmsListPageComponent);
        fixture.componentRef.setInput('title', 'Users');
        fixture.componentRef.setInput('footerCount', '0 users');
        fixture.detectChanges();
        const footer = () => (fixture.nativeElement as HTMLElement).querySelector('.cms-list-page__footer');
        expect(footer()?.textContent?.trim()).toBe('0 users');

        closure.close({});
        fixture.detectChanges();
        expect(footer(), 'closed').toBeNull();
    });

    it('a list page hides the bar of the list\'s own actions while the page is closed, and keeps the header\'s', () => {
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
                { provide: Store, useValue: { selectSnapshot: () => ({}), dispatch: () => undefined } },
                { provide: ConfirmDialogService, useValue: {} },
                { provide: ToastService, useValue: {} },
                { provide: ErrorHandlerService, useValue: { humanize: () => 'refused' } },
            ],
        });
        const fixture = TestBed.createComponent(CmsListPageComponent);
        fixture.componentRef.setInput('title', 'Users');
        fixture.componentRef.setInput('actions', [{ id: 'invite', label: 'Invite user' }]);
        fixture.componentRef.setInput('toolbarLeftActions', [{ id: 'edit', label: 'Edit' }]);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const bar = () => host.querySelector<HTMLElement>('app-page-toolbar')!;
        expect(bar().hidden).toBe(false);

        const by = {};
        closure.close(by);
        fixture.detectChanges();
        expect(bar().hidden, 'closed').toBe(true);
        expect(host.querySelector('cms-page-header')?.textContent).toContain('Invite user');

        closure.open(by);
        fixture.detectChanges();
        expect(bar().hidden, 'open again').toBe(false);
    });
});
