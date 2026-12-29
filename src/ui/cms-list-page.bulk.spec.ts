import { vi } from 'vitest';
import { UNWORDED_REASON } from '../context-menu/unworded-reason';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ELEVATION_REQUIRED_PROBLEM_TYPE, ElevationService, ErrorHandlerService, type NaviGraphNode } from '@coolms/core-angular';
import { CmsListPageComponent } from './cms-list-page.component';
import { ConfirmDialogService, type ConfirmDialogData } from './confirm-dialog.service';
import type { ConfirmQuestion } from './dialog/native-dialog.service';
import { ToastService } from './toast.service';
import type { BoundGrid } from './row-menu-source';
import { capabilityStateOf, refusalPhraseOf } from './capability-state';

/**
 * A bulk Delete on the Groups page: with 3 rows selected, one danger confirmation naming them,
 * then one request per row; a refused row (403/409) stays selected and the summary gives its declared reason, never
 * the server's raw text; done rows leave the grid as it reloads.
 */
describe('cms-list-page: an action run once per selected row', () => {
    let page: CmsListPageComponent;
    let http: HttpTestingController;
    let asked: ConfirmDialogData[];
    let questions: ConfirmQuestion[];
    /** What the person answers to a question; null when they cancel. */
    let answer: string | null;
    let toasts: string[];
    let selected: string[] | null;
    let reloads: number;
    let elevated: boolean;
    let offers: number;
    let grantOnOffer: boolean;
    const ROWS = [{ id: 'g1', label: 'Backup' }, { id: 'g2', label: 'Content' }, { id: 'g3', label: 'Media' }];
    const DELETE: NaviGraphNode = {
        id: '/delete', path: '/delete', title: 'Delete', parentId: null, sortOrder: 0, isActive: true, isVisible: true, children: [],
        meta: {
            action: 'delete', danger: true, selection: 'multiple',
            bulk: { resource: 'DELETE /api/v1/auth/groups/{id}', noun: 'group', nouns: 'groups', labelField: 'label' }, showWhen: { field: '_selected', op: 'eq', value: true },
        },
    };

    beforeEach(() => {
        asked = []; questions = []; answer = 'The contract ended.'; toasts = []; selected = null; reloads = 0; elevated = false; offers = 0; grantOnOffer = true;
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(), provideHttpClientTesting(),
                { provide: ConfirmDialogService, useValue: {
                    open: (d: ConfirmDialogData) => { asked.push(d); return of(true); },
                    ask: (d: ConfirmDialogData, q: ConfirmQuestion) => { asked.push(d); questions.push(q); return of(answer); },
                } },
                { provide: ToastService, useValue: { success: (t: string) => toasts.push(t), error: (): void => {} } },
                { provide: ElevationService, useValue: {
                    offerFor: () => { offers++; elevated = grantOnOffer; return of(false); },
                    elevated: () => elevated,
                } },
                // The kit's words for a refusal: a declared problem's detail, else the general phrase (never raw text).
                { provide: ErrorHandlerService, useValue: { humanize: (e: HttpErrorResponse) => (e.error as { type?: string; detail?: string })?.type ? (e.error as { detail: string }).detail : 'Something went wrong.' } },
            ],
        });
        const ref = TestBed.createComponent(CmsListPageComponent);
        ref.componentRef.setInput('toolbarTreeSlug', 'navi.toolbar.identity.groups');
        page = ref.componentInstance;
        (page as unknown as { treeNodes: { set: (n: NaviGraphNode[]) => void } }).treeNodes.set([DELETE]);
        const grid: BoundGrid = {
            selectedRows: () => ROWS, select: ids => { selected = [...ids]; }, reload: () => { reloads++; },
            reloadKeeping: ids => { selected = [...ids]; reloads++; },
            columnChoice: () => null,
            chooseColumns: () => undefined,
            resetColumns: () => undefined,
        };
        page.attachGrid(grid);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    /** Lets the runner reach its next request. */
    const settle = (): Promise<void> => new Promise(r => setTimeout(r, 0));

    /** The groups' Delete with a note the server fills: asked once, when the confirmation opens. */
    function withServerNote(): void {
        (page as unknown as { treeNodes: { set: (n: NaviGraphNode[]) => void } }).treeNodes.set([{
            ...DELETE,
            meta: { ...DELETE.meta, bulk: {
                ...(DELETE.meta['bulk'] as Record<string, unknown>),
                note: 'Gone after {days} days.', notes: 'All gone after {days} days.', noteFrom: 'GET /api/v1/auth/deletion-policy',
            } },
        }]);
    }

    const withQuestion = (ask: unknown): void => {
        (page as unknown as { treeNodes: { set: (n: NaviGraphNode[]) => void } }).treeNodes.set([{
            ...DELETE, meta: { ...DELETE.meta, bulk: { ...(DELETE.meta['bulk'] as Record<string, unknown>), ask } },
        }]);
    };
    const WHY = { field: 'reason', label: 'Why is the group deleted?', labels: 'Why are the groups deleted?', hint: 'Say why, not who.', maxLength: 200 };

    it('the bar has Reload and Clear for its grid, and draws the grid column picker, so the grid draws none', () => {
        const columns = [{ field: 'label', header: 'Name', hideable: true }, { field: 'members', header: 'Members', hideable: true }];
        let chosen: string[] | null = null;
        let reset = 0;
        page.attachGrid({
            selectedRows: () => ROWS, select: ids => { selected = [...ids]; }, reload: () => { reloads++; },
            reloadKeeping: () => undefined,
            columnChoice: () => ({ columns: columns as never, visibleFields: ['label'] }),
            chooseColumns: fields => { chosen = fields; },
            resetColumns: () => { reset++; },
        });
        const own = page as unknown as {
            listActions(): { id: string }[];
            columnChoice(): { visibleFields: string[] } | null;
            chooseColumns(fields: string[]): void;
            resetColumns(): void;
            clearSelection(): void;
        };
        expect(own.listActions().map(a => a.id)).toEqual(['list-reload']);
        page.onAction('list-reload');
        expect(reloads).toBe(1);
        own.clearSelection();
        expect(selected).toEqual([]);
        expect(own.columnChoice()?.visibleFields).toEqual(['label']);
        expect(page.drawsColumns(), 'the grid leaves its header picker to the bar').toBe(true);
        own.chooseColumns(['members', 'label']);
        expect(chosen).toEqual(['members', 'label']);
        own.resetColumns();
        expect(reset).toBe(1);
    });

    it('one Reload on the bar: the tree\'s where it brings one, which is the page\'s; the list\'s own otherwise', () => {
        const RELOAD: NaviGraphNode = {
            id: '/reload', path: '/reload', title: 'Reload', parentId: null, sortOrder: 0, isActive: true, isVisible: true, children: [],
            meta: { action: 'reload', icon: 'arrow-clockwise', position: 'right' },
        };
        const own = (...nodes: NaviGraphNode[]): string[] => {
            (page as unknown as { treeNodes: { set: (n: NaviGraphNode[]) => void } }).treeNodes.set([DELETE, ...nodes]);
            return (page as unknown as { listActions(): { id: string }[] }).listActions().map(a => a.id);
        };
        const clicked: string[] = [];
        page.actionClick.subscribe(id => clicked.push(id));

        const unread = TestBed.createComponent(CmsListPageComponent);
        const bar = unread.componentInstance as unknown as { listActions(): unknown[] };
        unread.componentInstance.attachGrid({} as BoundGrid);
        expect(bar.listActions(), 'a page without a tree has the list\'s own at once').toHaveLength(1);
        unread.componentRef.setInput('toolbarTreeSlug', 'navi.toolbar.identity.groups');
        expect(bar.listActions(), 'none while the tree is not read').toEqual([]);

        expect(own(), 'no Reload in the tree').toEqual(['list-reload']);
        expect(own(RELOAD)).toEqual([]);
        expect(own({ ...RELOAD, meta: { ...RELOAD.meta, action: 'refresh' } }), 'by its other name').toEqual([]);
        page.onAction('refresh');
        expect([clicked, reloads], 'the page reads its rows again, not the grid').toEqual([['refresh'], 0]);

        for (const elsewhere of [
            { ...RELOAD, meta: { ...RELOAD.meta, surface: 'context' } },
            { ...RELOAD, meta: { ...RELOAD.meta, showWhen: { field: '_kind', op: 'eq', value: 'background' } } },
            { ...RELOAD, isVisible: false },
            { ...RELOAD, isActive: false },
        ]) {
            expect(own(elsewhere), JSON.stringify(elsewhere.meta)).toEqual(['list-reload']);
        }
    });

    it('a declared question is asked once and its answer sent with every item', async () => {
        withQuestion(WHY);
        page.onAction('delete');
        await settle();

        expect(asked.length).toBe(1);
        expect(asked[0]).toMatchObject({ title: 'Delete 3 groups?', danger: true });
        expect(questions).toEqual([{ label: 'Why are the groups deleted?', hint: 'Say why, not who.', maxLength: 200, required: true }]);
        for (const row of ROWS) {
            const req = http.expectOne(`/api/v1/auth/groups/${row.id}`);
            expect([req.request.method, req.request.body]).toEqual(['DELETE', { reason: 'The contract ended.' }]);
            req.flush(null, { status: 204, statusText: 'No Content' });
            await settle();
        }
    });

    it('a question not answered: nothing is sent; one declared without words or with no field is not asked', async () => {
        withQuestion(WHY);
        answer = null;
        page.onAction('delete');
        await settle();
        http.expectNone(() => true);

        for (const half of [{ ...WHY, label: ' ' }, { ...WHY, field: 'a-b' }, 'why?']) {
            withQuestion(half);
            page.onAction('delete');
            await settle();
            for (const row of ROWS) {
                const req = http.expectOne(`/api/v1/auth/groups/${row.id}`);
                expect(req.request.body).toBeNull();
                req.flush(null, { status: 204, statusText: 'No Content' });
                await settle();
            }
        }
        expect(questions.length).toBe(1);
    });

    it('a note the server fills: asked when the confirmation opens, said under the names', async () => {
        withServerNote();
        page.onAction('delete');
        await settle();
        const policy = http.expectOne('/api/v1/auth/deletion-policy');
        expect(policy.request.method).toBe('GET');
        policy.flush({ days: 30 });
        await settle();

        expect(asked[0].message).toBe('Backup, Content, Media.\nAll gone after 30 days.');
        for (const row of ROWS) { http.expectOne(`/api/v1/auth/groups/${row.id}`).flush(null, { status: 204, statusText: 'No Content' }); await settle(); }
    });

    it('the server not answering for the note: the confirmation names the items and says the delete cannot be undone', async () => {
        withServerNote();
        page.onAction('delete');
        await settle();
        http.expectOne('/api/v1/auth/deletion-policy').flush('down', { status: 503, statusText: 'Service Unavailable' });
        await settle();

        expect(asked[0].message).toBe("Backup, Content, Media.\nThis can't be undone.");
        for (const row of ROWS) { http.expectOne(`/api/v1/auth/groups/${row.id}`).flush(null, { status: 204, statusText: 'No Content' }); await settle(); }
    });

    it('the server never answering for the note: after a short wait the confirmation opens, saying the delete cannot be undone', async () => {
        withServerNote();
        (page as unknown as { noteWaitMs: number }).noteWaitMs = 20;
        page.onAction('delete');
        await settle();
        // The read is asked and never answered.
        const policy = http.match('/api/v1/auth/deletion-policy');
        expect(policy.length).toBe(1);
        expect(asked.length, 'nothing opens while the answer is awaited').toBe(0);
        await new Promise((r) => setTimeout(r, 60));
        await settle();

        expect(asked[0].message).toBe("Backup, Content, Media.\nThis can't be undone.");
        expect(policy[0].cancelled, 'the read given up on is cancelled').toBe(true);
        for (const row of ROWS) { http.expectOne(`/api/v1/auth/groups/${row.id}`).flush(null, { status: 204, statusText: 'No Content' }); await settle(); }
    });

    it('3 selected: one danger confirmation naming them, then Delete removes all 3', async () => {
        let toPage = 0;
        page.actionClick.subscribe(() => toPage++);
        page.onAction('delete');
        await settle();

        expect(asked[0]).toEqual(expect.objectContaining({ title: 'Delete 3 groups?', message: "Backup, Content, Media.\nThis can't be undone.", danger: true }));
        for (const row of ROWS) {
            const req = http.expectOne(`/api/v1/auth/groups/${row.id}`);
            expect(req.request.method).toBe('DELETE');
            req.flush(null, { status: 204, statusText: 'No Content' });
            await settle();
        }
        expect(selected).toEqual([]);
        expect(reloads).toBe(1);
        expect(toasts).toEqual(['Delete: 3 groups done']);
        expect(toPage, 'the kit ran it: the page\'s own handler is not called').toBe(0);
    });

    it('one refused (409, declared): the summary gives its declared reason, it stays selected, the rest are done', async () => {
        page.onAction('delete');
        await settle();
        http.expectOne('/api/v1/auth/groups/g1').flush(
            { type: '/problems/group-is-system', detail: 'A system group cannot be deleted.' },
            { status: 409, statusText: 'Conflict' });
        await settle();
        http.expectOne('/api/v1/auth/groups/g2').flush(null, { status: 204, statusText: 'No Content' });
        await settle();
        http.expectOne('/api/v1/auth/groups/g3').flush('<html>raw 403 page</html>', { status: 403, statusText: 'Forbidden' });
        await settle();
        await settle();

        expect(selected).toEqual(['g1', 'g3']);
        expect(reloads).toBe(1);
        const summary = asked[1];
        expect(summary.title).toBe('Delete: 1 of 3 groups done');
        expect(summary.message).toBe('Not done:\nBackup: A system group cannot be deleted.\nMedia: Something went wrong.');
        expect(summary.message).not.toContain('raw 403');
        expect(summary.cancelLabel).toBe('');
    });

    it('one run at a time: Delete again while the items are being sent asks nothing and sends nothing twice', async () => {
        page.onAction('delete');
        await settle();
        http.expectOne('/api/v1/auth/groups/g1').flush(null, { status: 204, statusText: 'No Content' });
        await settle();
        page.onAction('delete');
        await settle();

        expect(asked.length, 'no second confirmation').toBe(1);
        for (const id of ['g2', 'g3']) {
            http.expectOne(`/api/v1/auth/groups/${id}`).flush(null, { status: 204, statusText: 'No Content' });
            await settle();
        }
        expect(toasts).toEqual(['Delete: 3 groups done']);

        page.onAction('delete');
        await settle();
        expect(asked.length, 'the run over, another may start').toBe(2);
        for (const id of ['g1', 'g2', 'g3']) {
            http.expectOne(`/api/v1/auth/groups/${id}`).flush(null, { status: 204, statusText: 'No Content' });
            await settle();
        }
    });

    it('an action its node does not declare per row goes to the page, as before', () => {
        let toPage: string | null = null;
        page.actionClick.subscribe(id => { toPage = id; });
        page.onAction('edit');

        expect(toPage as string | null).toBe('edit');
        http.expectNone(() => true);
    });

    it('asks for elevation once for the run, not once per item: the refused item is sent again once granted', async () => {
        page.onAction('delete');
        await settle();
        http.expectOne('/api/v1/auth/groups/g1').flush({ type: ELEVATION_REQUIRED_PROBLEM_TYPE, detail: 'Elevate first.' }, { status: 403, statusText: 'Forbidden' });
        await settle();
        for (const id of ['g1', 'g2', 'g3']) {
            http.expectOne(`/api/v1/auth/groups/${id}`).flush(null, { status: 204, statusText: 'No Content' });
            await settle();
        }

        expect(offers).toBe(1);
        expect(toasts).toEqual(['Delete: 3 groups done']);
    });

    it('declined elevation: nothing more is sent, and every item is listed as not done with that reason', async () => {
        grantOnOffer = false;
        page.onAction('delete');
        await settle();
        http.expectOne('/api/v1/auth/groups/g1').flush({ type: ELEVATION_REQUIRED_PROBLEM_TYPE, detail: 'Elevate first.' }, { status: 403, statusText: 'Forbidden' });
        await settle();
        await settle();

        expect(offers).toBe(1);
        expect(selected).toEqual(['g1', 'g2', 'g3']);
        expect(asked[1].message).toBe('Not done:\nBackup: Elevate first.\nContent: Elevate first.\nMedia: Elevate first.');
    });

    it('a locked action asks for elevation first: declined, nothing runs; granted, it runs as its button would', async () => {
        const locked: NaviGraphNode = { ...DELETE, id: '/edit', path: '/edit', title: 'Edit', access: 'elevate', meta: { action: 'edit', showWhen: { field: '_selected', op: 'eq', value: true } } };
        (page as unknown as { treeNodes: { set: (n: NaviGraphNode[]) => void } }).treeNodes.set([locked]);
        const toPage: string[] = [];
        page.actionClick.subscribe(id => toPage.push(id));

        grantOnOffer = false;
        page.onAction('edit');
        await settle();
        expect(offers).toBe(1);
        expect(toPage).toEqual([]);

        grantOnOffer = true;
        page.onAction('edit');
        await settle();
        expect(offers).toBe(2);
        expect(toPage).toEqual(['edit']);
    });

    describe('with the server asked about each selected item first (bulk.action)', () => {
        const SYSTEM = 'A system group cannot be deleted.';
        const CAPS = `/api/v1/capabilities?actions=identity.group.delete&subjects=g1,g2,g3`;
        const answer = (states: Record<string, [string, string | null, string | null]>) => ({ results: Object.entries(states).map(
            ([subject, [state, reason, reasonText]]) => ({ subject, action: 'identity.group.delete', state, reason, reasonText })) });

        beforeEach(() => {
            (page as unknown as { treeNodes: { set: (n: NaviGraphNode[]) => void } }).treeNodes.set([{
                ...DELETE,
                meta: { ...DELETE.meta, bulk: { ...(DELETE.meta['bulk'] as Record<string, unknown>), action: 'identity.group.delete' } },
            }]);
        });

        it('one refused: the confirmation counts and names the two that run, and says why the third is not included', async () => {
            page.onAction('delete');
            await settle();
            http.expectOne(CAPS).flush(answer({ g1: ['denied', 'system-group', SYSTEM], g2: ['allowed', null, null], g3: ['allowed', null, null] }));
            await settle();

            expect(asked[0].title).toBe('Delete 2 groups?');
            expect(asked[0].message).toBe(`Content, Media.\nThis can't be undone.\nNot included: Backup. ${SYSTEM}`);
            for (const id of ['g2', 'g3']) { http.expectOne(`/api/v1/auth/groups/${id}`).flush(null, { status: 204, statusText: 'No Content' }); await settle(); }
            http.expectNone('/api/v1/auth/groups/g1');
        });

        it('every one refused: it says why and sends nothing', async () => {
            page.onAction('delete');
            await settle();
            http.expectOne(CAPS).flush(answer({ g1: ['denied', 'system-group', SYSTEM], g2: ['denied', 'not-allowed', null], g3: ['denied', 'system-group', SYSTEM] }));
            await settle();

            expect(asked.length).toBe(1);
            expect(asked[0].confirmLabel).toBe('Close');
            expect(asked[0].message).toBe(`Not included: Backup, Media. ${SYSTEM}\nNot included: Content. ${UNWORDED_REASON}`);
        });

        it('the server not answering: the action runs on every selected item, as before', async () => {
            page.onAction('delete');
            await settle();
            http.expectOne(CAPS).flush('down', { status: 503, statusText: 'Service Unavailable' });
            await settle();

            expect(asked[0].title).toBe('Delete 3 groups?');
            for (const row of ROWS) { http.expectOne(`/api/v1/auth/groups/${row.id}`).flush(null, { status: 204, statusText: 'No Content' }); await settle(); }
        });

        it('the bar: disabled with the server\'s reason only when every selected item is refused', async () => {
            page.selectionChanged(3);
            await new Promise(r => setTimeout(r, 300));
            http.expectOne(CAPS).flush(answer({ g1: ['denied', 'system-group', SYSTEM], g2: ['denied', 'system-group', SYSTEM], g3: ['denied', 'system-group', SYSTEM] }));
            await settle();
            const node = (page as unknown as { treeNodes: () => NaviGraphNode[] }).treeNodes()[0];
            expect(capabilityStateOf(node.meta, page.context())).toBe('denied');
            expect(refusalPhraseOf(node.meta, page.context())).toBe(SYSTEM);

            page.selectionChanged(3);
            await new Promise(r => setTimeout(r, 300));
            http.expectOne(CAPS).flush(answer({ g1: ['denied', 'system-group', SYSTEM], g2: ['allowed', null, null], g3: ['allowed', null, null] }));
            await settle();
            expect(capabilityStateOf(node.meta, page.context())).toBe('allowed');
        });

        describe('beside actions that take one row and name a right', () => {
            const GRANTS = 'identity.group.set_role_grants';
            const MEMBERS = 'identity.group.member.list';
            const OWNED = 'The members of this group are set by its module.';
            const DEL = '/api/v1/capabilities?actions=identity.group.delete&subjects=g1';
            const OF_ONE = `/api/v1/capabilities?actions=${GRANTS},${MEMBERS}&subjects=g1`;
            const node = (id: string, meta: Record<string, unknown>): NaviGraphNode => ({ ...DELETE, id, path: id, meta });
            const grants = node('/role-grants', { action: 'role-grants', selection: 'single', capability: GRANTS });
            const members = node('/members', { action: 'members', selection: 'single', capability: MEMBERS });
            const invite = node('/invite', { action: 'invite', position: 'header', capability: 'identity.user.invite' });
            const del = node('/delete', { ...DELETE.meta, bulk: { ...(DELETE.meta['bulk'] as Record<string, unknown>), action: 'identity.group.delete' } });
            const wait = (): Promise<void> => new Promise(r => setTimeout(r, 300));
            const said = (n: NaviGraphNode): unknown => capabilityStateOf(n.meta, page.context());
            const ofOne = (one: string, two: [string, string | null]) => ({ results: [
                { subject: 'g1', action: GRANTS, state: one, reason: null, reasonText: null },
                { subject: 'g1', action: MEMBERS, state: two[0], reason: null, reasonText: two[1] },
            ] });

            beforeEach(() => {
                (page as unknown as { treeNodes: { set: (n: NaviGraphNode[]) => void } }).treeNodes.set([invite, grants, members, del]);
                const grid = { selectedRows: () => [ROWS[0]] } as unknown as BoundGrid;
                page.attachGrid(grid);
            });

            it('a refused Delete leaves the others to their own answers', async () => {
                page.selectionChanged(1);
                await wait();
                http.expectOne(DEL).flush(answer({ g1: ['denied', 'system-group', SYSTEM] }));
                http.expectOne(OF_ONE).flush(ofOne('allowed', ['allowed', null]));
                await settle();
                expect([grants, members, del].map(said)).toEqual(['allowed', 'allowed', 'denied']);
                expect(said(invite), 'nobody asked about it: it is not refused').toBeUndefined();
            });

            it('one refused says the server\'s reason', async () => {
                page.selectionChanged(1);
                await wait();
                http.expectOne(DEL).flush(answer({ g1: ['allowed', null, null] }));
                http.expectOne(OF_ONE).flush(ofOne('allowed', ['denied', OWNED]));
                await settle();
                expect(said(members)).toBe('denied');
                expect(refusalPhraseOf(members.meta, page.context())).toBe(OWNED);
            });

            it('no answer about them: they run as always, and the server has the last word', async () => {
                page.selectionChanged(1);
                await wait();
                http.expectOne(DEL).flush(answer({ g1: ['denied', 'system-group', SYSTEM] }));
                http.expectOne(OF_ONE).flush('down', { status: 503, statusText: 'Service Unavailable' });
                await settle();
                expect([grants, members, del].map(said)).toEqual([undefined, undefined, 'denied']);
            });
        });
    });
});
