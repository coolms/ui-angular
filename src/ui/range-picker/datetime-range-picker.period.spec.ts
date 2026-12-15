import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { UserCalendarPreferencesService } from '../../util/user-calendar-preferences.service';
import { DateTimeRangePickerComponent, type DateTimeRangeValue } from './datetime-range-picker.component';

const PREFS = {
    tz: signal('Europe/Berlin'),
    dateFormat: signal('dd MMM yyyy'),
    timeFormat: signal<'12h' | '24h'>('24h'),
    firstDay: signal<0 | 1>(1),
    ensureLoaded: () => Promise.resolve(),
};

@Component({
    standalone: true,
    imports: [DateTimeRangePickerComponent],
    template: `<app-datetime-range-picker [value]="value()" label="When" />`,
})
class HostComponent {
    readonly value = signal<DateTimeRangeValue | null>(null);
}

/**
 * The range picker's field reads the period compactly in the person's profile formats ("9-11 Nov 2026",
 * "9 Nov, 10:00-11:00"), never the device's, and is named for a screen reader with the same period spoken.
 */
describe('the date-time range field reads the period', () => {
    let fixture: ComponentFixture<HostComponent>;
    const trigger = (): HTMLButtonElement => (fixture.nativeElement as HTMLElement).querySelector('.picker__trigger')!;
    const text = (): string => trigger().querySelector('.picker__value')!.textContent!.trim();
    const show = (value: DateTimeRangeValue | null): void => {
        fixture.componentInstance.value.set(value);
        fixture.detectChanges();
    };

    beforeEach(() => {
        PREFS.dateFormat.set('dd MMM yyyy');
        PREFS.timeFormat.set('24h');
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: UserCalendarPreferencesService, useValue: PREFS }],
        });
        fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
    });

    it('all day across days, compact, with its spoken name', () => {
        show({ start: '2026-11-09', end: '2026-11-11', allDay: true });
        expect(text()).toBe('9-11 Nov 2026');
        expect(trigger().getAttribute('aria-label')).toBe('When: 9 to 11 Nov 2026');
    });

    it('one day with times', () => {
        show({ start: '2026-11-09T10:00:00', end: '2026-11-09T11:00:00', allDay: false });
        expect(text()).toBe('9 Nov, 10:00-11:00');
    });

    it("a numeric profile shows both ends whole joined by the word, never the device's format", () => {
        PREFS.dateFormat.set('yyyy-MM-dd');
        show({ start: '2026-11-09T00:00:00.000Z', end: '2026-11-11T00:00:00.000Z', allDay: true });
        expect(text()).toBe('2026-11-09 to 2026-11-11');
    });

    it('empty, it says so', () => {
        show(null);
        expect(text()).toBe('Select datetime range');
        expect(trigger().getAttribute('aria-label')).toBe('When: No period chosen');
    });
});

/** The zone line is said only when the profile's zone differs from the device's, in the words ruled for it. */
describe("the date-time range picker says the zone only when it differs from the device's", () => {
    let picker: DateTimeRangePickerComponent;
    const device = Intl.DateTimeFormat().resolvedOptions().timeZone;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [DateTimeRangePickerComponent],
            providers: [{ provide: UserCalendarPreferencesService, useValue: PREFS }],
        });
        picker = TestBed.createComponent(DateTimeRangePickerComponent).componentInstance;
    });

    afterEach(() => PREFS.tz.set('Europe/Berlin'));

    it("says nothing when the profile keeps the device's zone", () => {
        PREFS.tz.set(device);
        expect(picker.tzHint()).toBeNull();
    });

    it("says the profile's zone in the ruled words when it differs", () => {
        const other = device === 'Pacific/Auckland' ? 'America/New_York' : 'Pacific/Auckland';
        PREFS.tz.set(other);
        expect(picker.tzHint()).toBe(`Times are shown in ${other}, as set in your profile.`);
    });
});

/** A moved start time moves the end with it, keeping the length: the same rule as every other drawing of the period. */
describe('the date-time range picker keeps the length when the start time moves', () => {
    let picker: DateTimeRangePickerComponent;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [DateTimeRangePickerComponent],
            providers: [{ provide: UserCalendarPreferencesService, useValue: PREFS }],
        });
        picker = TestBed.createComponent(DateTimeRangePickerComponent).componentInstance;
    });

    const pend = (start: string, startTime: string, end: string, endTime: string): void => {
        picker.pendingStartDate.set(start);
        picker.pendingStartTime.set(startTime);
        picker.pendingEndDate.set(end);
        picker.pendingEndTime.set(endTime);
    };
    const pending = (): string[] => [picker.pendingStartTime(), picker.pendingEndDate()!, picker.pendingEndTime()];

    it('moves the end by the same amount, into the next day past midnight', () => {
        pend('2026-11-09', '10:00', '2026-11-09', '11:00');
        picker.onStartTime('15:30');
        expect(pending()).toEqual(['15:30', '2026-11-09', '16:30']);
        picker.onStartTime('23:30');
        expect(pending()).toEqual(['23:30', '2026-11-10', '00:30']);
    });

    it('moves the start alone when no days are chosen yet', () => {
        picker.pendingEndTime.set('17:00');
        picker.onStartTime('15:30');
        expect([picker.pendingStartTime(), picker.pendingEndDate(), picker.pendingEndTime()]).toEqual(['15:30', null, '17:00']);
    });
});
