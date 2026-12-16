import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UserCalendarPreferencesService } from '../../util/user-calendar-preferences.service';
import { DateTimeRangePickerComponent, type DateTimeRangeValue } from './datetime-range-picker.component';

@Component({
    standalone: true,
    imports: [DateTimeRangePickerComponent],
    template: `<app-datetime-range-picker [value]="value()" (valueChange)="given.push($event)" />`,
})
class HostComponent {
    readonly value = signal<DateTimeRangeValue | null>({ start: '2026-12-09', end: '2026-12-11', allDay: true });
    readonly given: (DateTimeRangeValue | null)[] = [];
}

describe('days chosen in a range that has a value', () => {
    it('stay chosen, and Apply gives them', () => {
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: UserCalendarPreferencesService, useValue: {
                tz: signal('Europe/Berlin'), dateFormat: signal('yyyy-MM-dd'), timeFormat: signal('24h'), firstDay: signal(1),
                ensureLoaded: () => Promise.resolve(),
            } }],
        });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.picker__trigger')!.click();
        fixture.detectChanges();
        const panel = document.querySelector('.cdk-overlay-container .overlay')!;
        const day = (n: number): void => {
            [...panel.querySelectorAll<HTMLButtonElement>('.month__cell:not(.month__cell--other)')].find((c) => c.textContent!.trim() === String(n))!.click();
            fixture.detectChanges();
        };
        day(16);
        day(18);
        expect(panel.querySelector('.overlay__summary')!.textContent!.trim().replace(/\s+/g, ' ')).toBe('2026-12-16 to 2026-12-18');
        panel.querySelector<HTMLButtonElement>('.overlay__foot .cms-btn-primary')!.click();
        fixture.detectChanges();
        expect(fixture.componentInstance.given).toEqual([{ start: '2026-12-16', end: '2026-12-18', allDay: true }]);
        fixture.destroy();
    });
});
