import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Store } from '@ngxs/store';
import { Subject } from 'rxjs';
import { ElevationService, ErrorHandlerService } from '@coolms/core-angular';
import { CmsListPageComponent } from './cms-list-page.component';
import { ConfirmDialogService } from './confirm-dialog.service';
import { ToastService } from './toast.service';

/** The server locks an action for a session that is not elevated; the page asks again when that changes. */
describe('cms-list-page: its actions follow the session elevation', () => {
    let http: HttpTestingController;
    let elevated: boolean;
    let changes$: Subject<unknown>;

    function configure(stub: object): void {
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
                { provide: Store, useValue: { selectSnapshot: () => ({ navi: { graphBySlug: '/navi/{slug}' } }), dispatch: () => undefined } },
                { provide: ElevationService, useValue: stub },
                { provide: ConfirmDialogService, useValue: {} },
                { provide: ToastService, useValue: {} },
                { provide: ErrorHandlerService, useValue: { humanize: () => 'refused' } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
    }

    beforeEach(() => {
        elevated = false;
        changes$ = new Subject();
    });
    afterEach(() => http.verify());

    const open = (slug: string): ComponentFixture<CmsListPageComponent> => {
        const f = TestBed.createComponent(CmsListPageComponent);
        f.componentRef.setInput('title', 'Users');
        f.componentRef.setInput('toolbarTreeSlug', slug);
        f.detectChanges();
        return f;
    };
    const answer = (f: ComponentFixture<CmsListPageComponent>, slug: string, access: string): void => {
        http.expectOne(`/navi/${slug}`).flush({ member: [{
            id: 'n1', path: '/new', title: 'New user', parentId: null, sortOrder: 1, isActive: true, isVisible: true, access,
            meta: { action: 'create', label: 'New user', position: 'header' },
        }] });
        f.detectChanges();
    };
    const locked = (f: ComponentFixture<CmsListPageComponent>): boolean =>
        (f.componentInstance as unknown as { naviHeaderActions: () => { locked?: boolean }[] }).naviHeaderActions()[0]?.locked === true;
    const stub = (): object => ({ elevated: () => elevated, changes$ });

    it('asks again when the session is elevated, and the lock goes; the bar stays until the answer', () => {
        configure(stub());
        const f = open('a');
        answer(f, 'a', 'elevate');
        expect(locked(f)).toBe(true);
        elevated = true;
        changes$.next({});
        f.detectChanges();
        expect(locked(f), 'until the answer').toBe(true);
        answer(f, 'a', 'allowed');
        expect(locked(f)).toBe(false);
    });

    it('asks again on opening when its tree was read before the session was elevated, and only then', () => {
        configure(stub());
        const first = open('b');
        answer(first, 'b', 'elevate');
        first.destroy();
        open('b').destroy();
        http.expectNone('/navi/b');
        elevated = true;
        const again = open('b');
        answer(again, 'b', 'allowed');
        expect(locked(again)).toBe(false);
    });

    it('a page that is gone asks nothing, and a host that announces no changes is served as before', () => {
        configure(stub());
        const f = open('c');
        answer(f, 'c', 'elevate');
        f.destroy();
        changes$.next({});
        http.expectNone('/navi/c');
        TestBed.resetTestingModule();
        configure({ elevated: () => false });
        answer(open('d'), 'd', 'allowed');
    });
});
