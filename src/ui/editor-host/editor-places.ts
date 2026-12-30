import { HttpClient, HttpContext, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { DOCUMENT, DestroyRef, InjectionToken, inject, type Provider } from '@angular/core';
import { AppConfigState, BACKGROUND_REQUEST } from '@coolms/core-angular';
import { Store } from '@ngxs/store';
import { firstValueFrom, fromEvent, timeout } from 'rxjs';

/** Where a person was in a workbook. Any part may be missing, and may name what the file no longer has. */
export interface WorkbookPlace {
    readonly sheet?: string;
    /** The cell with the cursor, in capital letters. */
    readonly cell?: string;
    /** The first cell seen at the upper left, below and beside what is frozen. */
    readonly corner?: string;
    /** In per cent, a whole number. */
    readonly zoom?: number;
}

/** Where a person was in a text. Any part may be missing, and may name what the file no longer has. */
export interface TextPlace {
    /** The block at the upper edge, counted from 0. */
    readonly block?: number;
    /** How far into that block the edge is, and how far the page is moved sideways: whole pixels at 100 per cent. */
    readonly into?: number;
    readonly left?: number;
    /** In per cent, a whole number, or fitted to the width. */
    readonly zoom?: number | 'fit';
}

export type EditorPlace = WorkbookPlace | TextPlace;

/** A phone and a wide window keep places of their own: `wide` is an editor of 640 pixels and more. */
export type EditorPlaceWidth = 'wide' | 'narrow';

/**
 * Where the person was in each file: an editor asks for it as the file opens, and tells it as the person moves. It is the
 * person's own, kept apart from the file: it makes no version and no change, and nobody else sees it. The id is the one of
 * the file, so that a file which is renamed or moved keeps its place.
 */
export interface EditorPlaces {
    /**
     * The place left last, or null: there is none, or it did not come in time. It never fails, and no file may wait for it.
     * The editor drops an answer that finds the person moving already.
     */
    before<P extends EditorPlace>(file: string, width: EditorPlaceWidth): Promise<P | null>;
    /** The person is here now. Told as often as it moves; it is saved once the moves rest, and when the page is left. */
    now(file: string, width: EditorPlaceWidth, place: EditorPlace): void;
}

/** Present where places are remembered; without it an editor opens every file at its beginning. */
export const EDITOR_PLACES = new InjectionToken<EditorPlaces>('EDITOR_PLACES');

/** The access token of the person signed in, or null: a request that outlives its page is signed by hand. */
export type SignedInWith = () => string | null | Promise<string | null>;

/** How long the moves rest before the place is saved. */
export const PLACE_RESTS_MS = 2000;

/** How long an answer is waited for. A page that jumped later than this would pull the text away from a person reading. */
export const PLACE_IN_TIME_MS = 3000;

interface Waiting {
    readonly file: string;
    readonly place: EditorPlace;
    readonly said: string;
    readonly timer: ReturnType<typeof setTimeout>;
}

/** The same for two places that say the same, in whatever order the server wrote them. */
const saying = (place: EditorPlace): string => JSON.stringify(place, Object.keys(place).sort());

const isPlace = (body: unknown): body is EditorPlace => typeof body === 'object' && body !== null && !Array.isArray(body);

/** The places as the server keeps them, one for each person, file and width. Every refusal passes without a word. */
export class RememberedPlaces implements EditorPlaces {
    private readonly http = inject(HttpClient);
    private readonly store = inject(Store);
    private readonly document = inject(DOCUMENT);

    /** What the server has not confirmed yet, each under its address. */
    private readonly waiting = new Map<string, Waiting>();
    /** What the server has, as far as this window knows. */
    private readonly kept = new Map<string, string>();
    /**
     * The files the server keeps no place for: not of a kind that has one, gone, or no longer shared with the person.
     * Nothing is sent for them until they are opened again.
     */
    private readonly without = new Set<string>();

    constructor(private readonly signedInWith: SignedInWith) {
        const view = this.document.defaultView;
        const leaving = [
            ...(view === null ? [] : [fromEvent(view, 'pagehide').subscribe(() => this.sendAllNow())]),
            fromEvent(this.document, 'visibilitychange').subscribe(() => {
                if (this.document.visibilityState === 'hidden') this.sendAllNow();
            }),
        ];
        inject(DestroyRef).onDestroy(() => {
            for (const one of leaving) one.unsubscribe();
            for (const { timer } of this.waiting.values()) clearTimeout(timer);
            this.waiting.clear();
        });
    }

    async before<P extends EditorPlace>(file: string, width: EditorPlaceWidth): Promise<P | null> {
        const url = this.address(file, width);
        // Closed and opened again before the place was saved: the server would answer an older one.
        const waiting = this.waiting.get(url);
        if (waiting !== undefined) return waiting.place as P;
        this.kept.delete(url);
        try {
            const body = await firstValueFrom(this.http.get<unknown>(url, { context: quietly() }).pipe(timeout(PLACE_IN_TIME_MS)));
            this.without.delete(file);
            if (!isPlace(body)) return null;
            this.kept.set(url, saying(body));

            return body as P;
        } catch (err: unknown) {
            this.refused(file, err);

            return null;
        }
    }

    now(file: string, width: EditorPlaceWidth, place: EditorPlace): void {
        if (this.without.has(file)) return;
        const url = this.address(file, width), said = saying(place), waiting = this.waiting.get(url);
        if (said === waiting?.said) return;
        if (waiting !== undefined) clearTimeout(waiting.timer);
        // Moved and moved back.
        if (said === this.kept.get(url)) this.waiting.delete(url);
        else this.waiting.set(url, { file, place, said, timer: setTimeout(() => void this.send(url), PLACE_RESTS_MS) });
    }

    private address(file: string, width: EditorPlaceWidth): string {
        const base = this.store.selectSnapshot(AppConfigState.manifest)?.apiBase ?? '/api/v1';

        return `${base}/document/place?${new HttpParams({ fromObject: { id: file, width } }).toString()}`;
    }

    private async send(url: string): Promise<void> {
        const sent = this.waiting.get(url);
        if (sent === undefined) return;
        // Which of the two places the server has is not known until it answers.
        this.kept.delete(url);
        try {
            // Signed out meanwhile: there is nobody to save it for.
            if (null !== await this.signedInWith()) {
                await firstValueFrom(this.http.put(url, sent.place, { context: quietly() }));
                this.kept.set(url, sent.said);
            }
        } catch (err: unknown) {
            this.refused(sent.file, err);
        }
        if (this.waiting.get(url) === sent) this.waiting.delete(url);
    }

    /** No place is kept for this file; after any other refusal the next move is saved again. */
    private refused(file: string, err: unknown): void {
        if (err instanceof HttpErrorResponse && err.status === 404) this.without.add(file);
    }

    /** The page is left or hidden: with fetch, whose request is still sent when the page is gone. */
    private sendAllNow(): void {
        const all = [...this.waiting];
        if (all.length === 0) return;
        for (const [url, { timer, said }] of all) {
            clearTimeout(timer);
            this.waiting.delete(url);
            this.kept.set(url, said);
        }
        const send = (token: string | null): void => {
            if (token === null) return;
            for (const [url, { file, place }] of all) {
                void this.document.defaultView?.fetch(url, {
                    method: 'PUT', keepalive: true, credentials: 'include', body: JSON.stringify(place),
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}` },
                }).then(({ ok, status }) => {
                    if (!ok) this.kept.delete(url);
                    if (status === 404) this.without.add(file);
                }, () => this.kept.delete(url));
            }
        };
        const token = this.signedInWith();
        if (token === null || typeof token === 'string') send(token);
        else token.then(send, () => undefined);
    }
}

/** Asked and told on the way, not a step the person waits on: a refusal opens no question and no notice. */
const quietly = (): HttpContext => new HttpContext().set(BACKGROUND_REQUEST, true);

/**
 * Every editor under it remembers where the person was in a file. `signedInWith` is made in the injection context: it is
 * how this page knows the token of the person signed in.
 */
export function provideEditorPlaces(signedInWith: () => SignedInWith): Provider {
    return { provide: EDITOR_PLACES, useFactory: () => new RememberedPlaces(signedInWith()) };
}
