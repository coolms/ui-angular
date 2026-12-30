import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Store } from '@ngxs/store';
import { Observable, Subject, of, throwError } from 'rxjs';

import { IdentityApiClient } from '@coolms/core-angular';
import { browserClock, calendarPrefsFromSettings, clockInForce, UserCalendarPreferencesService } from './user-calendar-preferences.service';

/**
 * `update()` is the seam the Profile page saves through, and fed it a
 * keyless Hydra bag for as long as `updateSettings()` went out without
 * `Accept: application/json`.
 *
 * Both halves of that are worth pinning. `merge()` rebuilds the VO field by
 * field from a whitelist, so the bag could never put `undefined` into
 * FullCalendar's `timeZone` or `firstDay` -- that guard is why the bug was
 * silent instead of loud, and it should stay. The price of the silence is the
 * second spec: an update that carries none of the known fields leaves the
 * cache exactly as it was, so a save the user watched succeed changed nothing
 * on screen. The service cannot do better -- the values are in the bag, but
 * their names are gone -- which is why the fix had to be the request header.
 */
describe('UserCalendarPreferencesService.followDeviceZone()', () => {
    let service: UserCalendarPreferencesService;
    let answer: Record<string, unknown>;

    beforeEach(() => {
        answer = { region: { timezone: 'Europe/Berlin' } };
        TestBed.configureTestingModule({
            providers: [
                { provide: IdentityApiClient, useValue: { getSettings: () => of(answer) } },
                { provide: Store, useValue: { selectSnapshot: () => null } },
            ],
        });
        service = TestBed.inject(UserCalendarPreferencesService);
    });

    it('holds over a write of the whole section', () => {
        service.followDeviceZone('Asia/Tokyo');

        service.update({ tz: 'UTC', weekStart: 'sunday' });

        expect(service.tz()).toBe('Asia/Tokyo');
        expect(service.prefs().weekStart).toBe('sunday');
    });

    it('holds over a read of the section, first or forced', () => {
        service.followDeviceZone('Asia/Tokyo');

        service.ensureLoaded().subscribe();
        expect(service.tz()).toBe('Asia/Tokyo');

        service.refresh().subscribe();
        expect(service.tz()).toBe('Asia/Tokyo');
    });

    it('null puts back the zone the section last answered', () => {
        service.ensureLoaded().subscribe();
        service.followDeviceZone('Asia/Tokyo');

        service.followDeviceZone(null);

        expect(service.tz()).toBe('Europe/Berlin');
    });

    it('null also takes a zone written while following', () => {
        service.followDeviceZone('Asia/Tokyo');
        service.update({ tz: 'Europe/Paris' });

        service.followDeviceZone(null);

        expect(service.tz()).toBe('Europe/Paris');
    });

    it('a sign-out ends it: the next person is not on the last one\'s device zone', () => {
        service.followDeviceZone('Asia/Tokyo');

        service.reset();
        service.update({ tz: 'Europe/Paris' });

        expect(service.tz()).toBe('Europe/Paris');
    });
});

describe('UserCalendarPreferencesService.update()', () => {
    const PLATFORM_DEFAULTS = {
        timezone:   'UTC',
        dateFormat: 'yyyy-MM-dd',
        timeFormat: '24h',
        weekStart:  'monday',
    };

    const STORED = {
        tz:                  'Europe/Berlin',
        dateFormat:          'dd.MM.yyyy',
        timeFormat:          '12h' as const,
        weekStart:           'sunday' as const,
        defaultCalendarSlug: 'team-ops',
    };

    function setup(installation: Record<string, string> = PLATFORM_DEFAULTS): UserCalendarPreferencesService {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            providers: [
                UserCalendarPreferencesService,
                // Mock the collaborator the service actually injects. It used to
                // name `ApiService`, whose `getSettings()` was a pass-through to
                // this client -- and once the service stopped asking for it, the
                // stub stood for nothing while the specs stayed green, because
                // `update()` never reaches the wire.
                { provide: IdentityApiClient, useValue: { getSettings: () => of({ calendar: {} }) } },
                {
                    provide: Store,
                    useValue: { selectSnapshot: () => ({ platformDefaults: installation }) },
                },
            ],
        });

        return TestBed.inject(UserCalendarPreferencesService);
    }

    it('applies a keyed section to the live signals', () => {
        const svc = setup();

        svc.update(STORED);

        expect(svc.tz()).toBe('Europe/Berlin');
        expect(svc.dateFormat()).toBe('dd.MM.yyyy');
        expect(svc.timeFormat()).toBe('12h');
        expect(svc.weekStart()).toBe('sunday');
        expect(svc.firstDay()).toBe(0);
        expect(svc.defaultCalendarSlug()).toBe('team-ops');
    });

    it('says how numbers are written, a saved choice at once and the point until one is known', () => {
        const svc = setup();
        expect(svc.numberFormat()).toBe('comma-point');

        svc.update({ numberFormat: 'space-comma' });
        expect(svc.numberFormat()).toBe('space-comma');

        svc.update({ weekStart: 'sunday' });
        expect(svc.numberFormat(), 'and another choice leaves it').toBe('space-comma');
    });

    it('writes numbers as the installation does for a person who chose nothing, and as they are written today where it names no format or an unknown one', () => {
        const without = (named: Record<string, string>): string => {
            const svc = setup({ ...PLATFORM_DEFAULTS, ...named });
            svc.update({ weekStart: 'sunday' });

            return svc.numberFormat();
        };
        expect([without({ numberFormat: 'point-comma' }), without({}), without({ numberFormat: 'comma-comma' })]).toEqual(['point-comma', 'comma-point', 'comma-point']);
    });

    it('keeps wire junk out of the VO — a keyless bag stores nothing and changes nothing', () => {
        const svc = setup();
        svc.update(STORED);
        const before = svc.language();

        // The ld+json rendering of the very same section: same values, no keys.
        const hydra = { member: Object.values(STORED), totalItems: 5 };
        svc.update(hydra as unknown as Partial<typeof STORED>);

        // Nothing from the bag reached the VO -- not as a stray property, and
        // not as an `undefined` where a widget expects a string.
        expect(Object.keys(svc.prefs()).sort()).toEqual(
            ['dateFormat', 'defaultCalendarSlug', 'language', 'numberFormat', 'timeFormat', 'tz', 'weekStart'],
        );
        expect(svc.language()).toBe(before);
        // ...and nothing changed, which is the part the user saw: the save
        // succeeded server-side and the calendar kept its previous settings
        // until something re-fetched /auth/me/settings.
        expect(svc.tz()).toBe('Europe/Berlin');
        expect(svc.firstDay()).toBe(0);
    });
});

describe('calendarPrefsFromSettings()', () => {
    it('reads the zone, the formats and the week start from region, and the default calendar from calendar', () => {
        expect(calendarPrefsFromSettings({
            region: { timezone: 'Europe/Kyiv', dateFormat: 'dd/MM/yyyy', timeFormat: '12h', weekStart: 'sunday' },
            calendar: { defaultCalendarSlug: 'team' },
        })).toEqual({
            tz: 'Europe/Kyiv', dateFormat: 'dd/MM/yyyy', timeFormat: '12h', weekStart: 'sunday', defaultCalendarSlug: 'team',
        });
    });

    it('reads the interface language from region; an empty one is left out', () => {
        expect(calendarPrefsFromSettings({ region: { language: 'ru' } })).toEqual({ language: 'ru' });
        expect(calendarPrefsFromSettings({ region: { language: '' } })).toEqual({});
    });

    it('reads how numbers are written; a word it does not know is left out', () => {
        expect(calendarPrefsFromSettings({ region: { numberFormat: 'space-comma' } })).toEqual({ numberFormat: 'space-comma' });
        expect(calendarPrefsFromSettings({ region: { numberFormat: 'comma-comma' } })).toEqual({});
    });

    it('reads automatic as no zone of the person\'s: null, so a reader leaves the zone it had', () => {
        expect(calendarPrefsFromSettings({ region: { timezone: 'automatic' } }).tz).toBeNull();
    });

    it('reads nothing from the keys the calendar section held before region', () => {
        expect(calendarPrefsFromSettings({
            calendar: { tz: 'Europe/Berlin', dateFormat: 'dd/MM/yyyy', timeFormat: '12h', weekStart: 'sunday' },
        })).toEqual({});
    });

    it('keeps out a value of the wrong kind, and an answer with no sections', () => {
        expect(calendarPrefsFromSettings({ region: { timeFormat: 'noon', weekStart: 'friday', timezone: 3 } })).toEqual({});
        expect(calendarPrefsFromSettings(null)).toEqual({});
    });
});

describe('UserCalendarPreferencesService.ensureLoaded()', () => {
    it('takes the zone from region, and a person following their device keeps the default until the device says', () => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            providers: [
                {
                    provide: IdentityApiClient,
                    useValue: { getSettings: () => of({ region: { timezone: 'automatic', weekStart: 'sunday' } }) },
                },
                { provide: Store, useValue: { selectSnapshot: () => null } },
            ],
        });
        const service = TestBed.inject(UserCalendarPreferencesService);

        service.ensureLoaded().subscribe();

        expect(service.tz()).toBe('UTC');
        expect(service.weekStart()).toBe('sunday');
    });

    function asking(getSettings: () => Observable<unknown>, getDeclaredSettings?: () => Observable<unknown>): UserCalendarPreferencesService {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            providers: [
                { provide: IdentityApiClient, useValue: { getSettings, getDeclaredSettings } },
                { provide: Store, useValue: { selectSnapshot: () => null } },
            ],
        });
        return TestBed.inject(UserCalendarPreferencesService);
    }

    it('asks the server once, though nobody waits for the answer', () => {
        let asked = 0;
        const service = asking(() => { asked++; return of({ region: { dateFormat: 'dd.MM.yyyy' } }); });

        service.ensureLoaded();
        service.ensureLoaded().subscribe();

        expect(service.dateFormat()).toBe('dd.MM.yyyy');
        expect(asked).toBe(1);
    });

    it('does not take an answer that comes after a sign-out', () => {
        const answer = new Subject<unknown>();
        const service = asking(() => answer);
        const before = service.dateFormat();
        service.ensureLoaded();
        service.reset();

        answer.next({ region: { dateFormat: 'dd.MM.yyyy', timezone: 'Asia/Tokyo' } });

        expect(service.dateFormat()).toBe(before);
        service.followDeviceZone(null);
        expect(service.tz(), 'nor its zone, later').toBe('UTC');
    });

    it('keeps the defaults while the addresses of the server are not known, and asks again after that', () => {
        let known = false;
        const answer = (): Observable<unknown> => {
            if (!known) throw new Error('no addresses yet');
            return of({ region: { dateFormat: 'dd.MM.yyyy' } });
        };
        const service = asking(answer);
        const before = service.dateFormat();

        expect(() => service.ensureLoaded()).not.toThrow();
        expect(service.dateFormat()).toBe(before);

        known = true;
        service.ensureLoaded();
        expect(service.dateFormat()).toBe('dd.MM.yyyy');
    });
});

describe('UserCalendarPreferencesService: a zone set back to automatic', () => {
    let service: UserCalendarPreferencesService;

    beforeEach(() => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            providers: [
                { provide: IdentityApiClient, useValue: { getSettings: () => of({}) } },
                { provide: Store, useValue: { selectSnapshot: () => null } },
            ],
        });
        service = TestBed.inject(UserCalendarPreferencesService);
    });

    it('leaves the explicit zone behind: the default applies, and stays when device following ends', () => {
        service.update({ tz: 'Europe/Kyiv' });

        service.update(calendarPrefsFromSettings({ region: { timezone: 'automatic' } }));

        expect(service.tz()).toBe('UTC');
        service.followDeviceZone(null);
        expect(service.tz()).toBe('UTC');
    });

    it('update({ tz: null }) clears the explicit zone: the device zone if one is followed, else the default', () => {
        service.update({ tz: 'Europe/Kyiv' });
        service.update({ tz: null });
        expect(service.tz()).toBe('UTC');

        service.update({ tz: 'Europe/Kyiv' });
        service.followDeviceZone('Asia/Tokyo');
        service.update({ tz: null });
        expect(service.tz()).toBe('Asia/Tokyo');
    });

    it('takes the device zone while one is followed, and the default after, never the explicit zone', () => {
        service.update({ tz: 'Europe/Kyiv' });
        service.followDeviceZone('Asia/Tokyo');

        service.update(calendarPrefsFromSettings({ region: { timezone: 'automatic' } }));

        expect(service.tz()).toBe('Asia/Tokyo');
        service.followDeviceZone(null);
        expect(service.tz()).toBe('UTC');
    });
});

describe('clockInForce()', () => {
    const at = (over: Record<string, unknown>) => ({ value: '24h', own: null, locked: false, default: '24h', ...over });

    it('takes the installation\'s locked clock before the person\'s own', () => {
        expect(clockInForce(at({ value: '12h', own: '24h', locked: true }), '24h')).toBe('12h');
        expect(clockInForce(at({ value: '24h', locked: true }), '12h'), 'locked to the declared one').toBe('24h');
    });

    it('then the person\'s own, before the installation\'s default and the browser\'s', () => {
        expect(clockInForce(at({ value: '24h', own: '24h' }), '12h')).toBe('24h');
        expect(clockInForce(at({ value: '12h', own: '12h' }), '24h')).toBe('12h');
    });

    it('then the installation\'s value, before the browser\'s', () => {
        expect(clockInForce(at({ value: '12h' }), '24h')).toBe('12h');
        expect(clockInForce(at({ value: '24h', default: '12h' }), '12h')).toBe('24h');
    });

    it('an untouched installation default counts: the browser does not override it', () => {
        expect(clockInForce(at({}), '12h'), '24h declared and untouched, a 12h browser').toBe('24h');
        expect(clockInForce(at({ value: '12h', default: '12h' }), '24h')).toBe('12h');
    });

    it('a lock overrides an earlier own choice, even when it locks the declared default', () => {
        expect(clockInForce(at({ value: '24h', own: '12h', locked: true }), '12h')).toBe('24h');
    });

    it('the browser\'s only when the server names no clock', () => {
        expect(clockInForce({}, '12h')).toBe('12h');
        expect(clockInForce({}, '24h')).toBe('24h');
        expect(clockInForce({ value: 'sundial', own: null, default: null }, '12h')).toBe('12h');
        expect(clockInForce({}, null)).toBeNull();
    });
});

describe('browserClock()', () => {
    it('is the language\'s own hour cycle', () => {
        expect(['en-US', 'en-GB', 'ru', 'de', 'ar-EG', 'ja'].map(l => browserClock(l))).toEqual(['12h', '24h', '24h', '24h', '12h', '24h']);
        expect(browserClock('not a language')).toBeNull();
    });
});

describe('UserCalendarPreferencesService: the clock and the language', () => {
    const declared = (over: Record<string, unknown>) => [{
        section: 'region', keys: [{ key: 'timeFormat', value: '24h', own: null, locked: false, default: '24h', ...over }],
    }];
    const browser = browserClock() ?? '24h';
    const other = browser === '12h' ? '24h' : '12h';

    function make(settings: Record<string, unknown>, read: () => Observable<unknown>): UserCalendarPreferencesService {
        TestBed.configureTestingModule({
            providers: [
                { provide: IdentityApiClient, useValue: { getSettings: () => of(settings), getDeclaredSettings: read } },
                { provide: Store, useValue: { selectSnapshot: () => null } },
            ],
        });

        return TestBed.inject(UserCalendarPreferencesService);
    }

    it('an untouched installation default wins over the browser\'s', () => {
        const service = make({ region: { timeFormat: other } }, () => of(declared({ value: other, default: other })));
        service.ensureLoaded().subscribe();
        expect(service.timeFormat()).toBe(other);
    });

    it('a region that names no clock takes the browser\'s', () => {
        const service = make({ region: { timeFormat: other } }, () => of([{ section: 'region', keys: [] }]));
        service.ensureLoaded().subscribe();
        expect(service.timeFormat()).toBe(browser);
    });

    it('keeps the settings\' answer until the declared ones come, and when they cannot be read', () => {
        const answer = new Subject<unknown>();
        const service = make({ region: { timeFormat: other } }, () => answer);
        service.ensureLoaded().subscribe();
        expect(service.timeFormat(), 'not answered yet').toBe(other);
        answer.next(declared({ value: browser, default: other }));
        expect(service.timeFormat()).toBe(browser);

        TestBed.resetTestingModule();
        const failed = make({ region: { timeFormat: other } }, () => throwError(() => new Error('no')));
        failed.ensureLoaded().subscribe();
        expect(failed.timeFormat()).toBe(other);
    });

    it('a saved choice shows at once, and a later answer that says it is the person\'s keeps it', () => {
        const answers: Array<Subject<unknown>> = [];
        const service = make({ region: { timeFormat: '24h' } }, () => (answers[answers.length] = new Subject<unknown>()));
        service.ensureLoaded().subscribe();
        answers[0].next(declared({}));
        service.update({ timeFormat: other });
        expect(service.timeFormat()).toBe(other);
        answers[0].next(declared({}));
        expect(service.timeFormat(), 'the earlier read is dropped').toBe(other);
        answers[1].next(declared({ value: other, own: other }));
        expect(service.timeFormat()).toBe(other);
    });

    it('a sign-out drops the clock, and an answer that comes after it', () => {
        const answer = new Subject<unknown>();
        const service = make({ region: {} }, () => answer);
        service.ensureLoaded().subscribe();
        service.reset();
        answer.next(declared({ value: '12h', own: '12h' }));
        expect(service.timeFormat()).toBe('24h');
    });

    it('keeps the interface language the settings answer', () => {
        const service = make({ region: { language: 'uk' } }, () => of(declared({})));
        expect(service.language()).toBe('en');
        service.ensureLoaded().subscribe();
        expect(service.language()).toBe('uk');
        service.update({ weekStart: 'sunday' });
        expect(service.language(), 'a save of another key keeps it').toBe('uk');
    });
});
