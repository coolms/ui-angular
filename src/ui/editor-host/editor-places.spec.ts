import type { Mock } from 'vitest';
import { HttpClientTestingModule, HttpTestingController, type TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BACKGROUND_REQUEST } from '@coolms/core-angular';
import { Store } from '@ngxs/store';
import { EDITOR_PLACES, PLACE_IN_TIME_MS, PLACE_RESTS_MS, provideEditorPlaces, type EditorPlaces, type SignedInWith } from './editor-places';

describe('where a person was in a file', () => {
    const FILE = '0192f0c1-7a5e-7c3d-9b1e-3f2a4d5c6b7a', OTHER = '0192f0c1-7a5e-7c3d-9b1e-000000000002';
    const AT = `/api/v1/document/place?id=${FILE}&width=wide`;
    const C14 = { sheet: 'Costs', cell: 'C14', corner: 'A2', zoom: 125 };
    let places: EditorPlaces;
    let http: HttpTestingController;
    let signedInWith: SignedInWith;
    let onLeaving: Mock;

    beforeEach(() => {
        vi.useFakeTimers();
        signedInWith = () => 'a-token';
        onLeaving = vi.fn(() => Promise.resolve({ ok: true }));
        vi.stubGlobal('fetch', onLeaving);
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule],
            providers: [{ provide: Store, useValue: { selectSnapshot: () => ({ apiBase: '/api/v1' }) } }, provideEditorPlaces(() => () => signedInWith())],
        });
        places = TestBed.inject(EDITOR_PLACES);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        http.verify();
        TestBed.resetTestingModule();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    const rested = (ms = PLACE_RESTS_MS): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
    const saved = (url = AT): TestRequest => http.expectOne(r => r.method === 'PUT' && r.url === url);
    const noneSaved = (): void => void http.expectNone(r => r.method === 'PUT');

    /** Opened, with this answer of the server. */
    async function opened(body: object | null = null, file = FILE): Promise<unknown> {
        const before = places.before(file, 'wide');
        http.expectOne(r => r.method === 'GET' && r.url.includes(file)).flush(body, { status: body === null ? 204 : 200, statusText: 'x' });

        return before;
    }

    it('is asked for by the id of the file and the width, without a question to the person', async () => {
        const before = places.before(FILE, 'narrow');
        const asked = http.expectOne(`/api/v1/document/place?id=${FILE}&width=narrow`);
        expect([asked.request.method, asked.request.context.get(BACKGROUND_REQUEST)]).toEqual(['GET', true]);
        asked.flush(C14);
        expect(await before).toEqual(C14);
    });

    it('is none where the server has none, refuses or does not answer in time', async () => {
        expect(await opened(null)).toBeNull();
        for (const status of [404, 422, 429, 500, 0]) {
            const before = places.before(FILE, 'wide'), asked = http.expectOne(AT);
            if (status === 0) asked.error(new ProgressEvent('error'));
            else asked.flush({ title: 'x' }, { status, statusText: 'x' });
            expect(await before, String(status)).toBeNull();
        }
        const late = places.before(FILE, 'wide'), asked = http.expectOne(AT);
        await rested(PLACE_IN_TIME_MS);
        expect(await late).toBeNull();
        expect(asked.cancelled).toBe(true);
    });

    it('is saved once for twenty moves, when they rest', async () => {
        await opened();
        for (let row = 1; row <= 20; row++) {
            places.now(FILE, 'wide', { ...C14, cell: 'C' + row });
            await rested(PLACE_RESTS_MS - 1);
        }
        noneSaved();
        await rested(1);
        const save = saved();
        expect([save.request.body, save.request.context.get(BACKGROUND_REQUEST)]).toEqual([{ ...C14, cell: 'C20' }, true]);
        save.flush(null, { status: 204, statusText: 'x' });
        await rested();

        places.now(FILE, 'wide', { ...C14, cell: 'C20' });
        await rested();
        noneSaved();
    });

    it('is not saved for being put back, nor for a move there and back', async () => {
        await opened({ zoom: 125, corner: 'A2', cell: 'C14', sheet: 'Costs' });
        places.now(FILE, 'wide', C14);
        await rested();
        places.now(FILE, 'wide', { ...C14, cell: 'D1' });
        places.now(FILE, 'wide', C14);
        await rested();
        noneSaved();
    });

    it('is the one not saved yet when the file is opened again at once', async () => {
        await opened();
        places.now(FILE, 'wide', C14);
        expect(await places.before(FILE, 'wide')).toEqual(C14);
        http.expectNone(r => r.method === 'GET');
        await rested();
        const save = saved();
        expect(await places.before(FILE, 'wide'), 'on its way').toEqual(C14);
        save.flush(null, { status: 204, statusText: 'x' });
        await rested(0);
        expect(await opened({ ...C14, cell: 'A1' }), 'another window has moved it since').toEqual({ ...C14, cell: 'A1' });
    });

    it('is saved again when the person moves while it is saved, and after a refusal', async () => {
        await opened();
        places.now(FILE, 'wide', C14);
        await rested();
        const first = saved();
        places.now(FILE, 'wide', { ...C14, cell: 'D1' });
        first.flush(null, { status: 204, statusText: 'x' });
        await rested();
        const second = saved();
        expect(second.request.body.cell).toBe('D1');
        second.flush({ title: 'x' }, { status: 429, statusText: 'x' });
        await rested();
        noneSaved();

        places.now(FILE, 'wide', { ...C14, cell: 'D1' });
        await rested();
        expect(saved().request.body.cell).toBe('D1');
    });

    it('is kept apart for each file and for a phone and a wide window', async () => {
        places.now(FILE, 'wide', C14);
        places.now(FILE, 'narrow', { block: 1 });
        places.now(OTHER, 'wide', { block: 2, zoom: 'fit' });
        await rested();
        expect(saved().request.body).toEqual(C14);
        expect(saved(AT.replace('wide', 'narrow')).request.body).toEqual({ block: 1 });
        expect(saved(AT.replace(FILE, OTHER)).request.body).toEqual({ block: 2, zoom: 'fit' });
    });

    it('is not told to a server that keeps none for this file, until the file is opened again', async () => {
        const before = places.before(FILE, 'wide');
        http.expectOne(AT).flush(null, { status: 404, statusText: 'x' });
        await before;
        places.now(FILE, 'wide', C14);
        places.now(FILE, 'narrow', C14);
        await rested();
        noneSaved();

        await opened();
        places.now(FILE, 'wide', C14);
        await rested();
        saved();
    });

    it('is told no more of a file that is gone while it is open, until it is opened again', async () => {
        await opened();
        places.now(FILE, 'wide', C14);
        await rested();
        saved().flush({ title: 'x' }, { status: 404, statusText: 'x' });
        await rested(0);
        places.now(FILE, 'wide', { ...C14, cell: 'D1' });
        await rested();
        noneSaved();

        await opened();
        places.now(FILE, 'wide', { ...C14, cell: 'D1' });
        await rested();
        expect(saved().request.body.cell).toBe('D1');
    });

    describe('on leaving the page', () => {
        const leave = (): void => void window.dispatchEvent(new Event('pagehide'));

        function hide(state: 'hidden' | 'visible'): void {
            const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
            document.dispatchEvent(new Event('visibilitychange'));
            spy.mockRestore();
        }

        it('is sent at once by a request that outlives the page, and once', async () => {
            await opened();
            leave();
            expect(onLeaving, 'nothing has moved').not.toHaveBeenCalled();
            places.now(FILE, 'wide', C14);
            leave();
            hide('hidden');
            expect(onLeaving).toHaveBeenCalledTimes(1);
            const [url, how] = onLeaving.mock.calls[0]!;
            expect(url).toBe(AT);
            expect(how).toMatchObject({ method: 'PUT', keepalive: true, headers: { Authorization: 'Bearer a-token', 'Content-Type': 'application/json' } });
            expect(JSON.parse(how.body)).toEqual(C14);
            await rested();
            noneSaved();
        });

        it('is sent when the page is hidden, not when it is shown, and with a token that is given later', async () => {
            signedInWith = () => Promise.resolve('later');
            places.now(FILE, 'wide', C14);
            hide('visible');
            await rested(0);
            expect(onLeaving).not.toHaveBeenCalled();
            hide('hidden');
            await rested(0);
            expect(onLeaving.mock.calls[0]![1].headers.Authorization).toBe('Bearer later');
        });

        it('is sent again after a refusal, when the person moves', async () => {
            onLeaving.mockResolvedValue({ ok: false });
            places.now(FILE, 'wide', C14);
            hide('hidden');
            await rested(0);
            places.now(FILE, 'wide', C14);
            await rested();
            expect(saved().request.body).toEqual(C14);
        });

        it('is told no more of a file that is gone, when the page was only hidden', async () => {
            onLeaving.mockResolvedValue({ ok: false, status: 404 });
            places.now(FILE, 'wide', C14);
            hide('hidden');
            await rested(0);
            places.now(FILE, 'wide', { ...C14, cell: 'D1' });
            await rested();
            noneSaved();
        });

        it('is sent for nobody who has signed out', async () => {
            for (const gone of [() => null, () => Promise.resolve(null), () => Promise.reject(new Error('signed out'))]) {
                signedInWith = gone;
                places.now(FILE, 'wide', C14);
                hide('hidden');
                await rested();
                places.now(FILE, 'wide', { ...C14, cell: 'D1' });
                await rested();
            }
            expect(onLeaving).not.toHaveBeenCalled();
            noneSaved();
        });
    });
});
