import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UserCalendarPreferencesService } from '../../util/user-calendar-preferences.service';
import { DateRangePickerComponent } from './date-range-picker.component';
import { DateTimeRangePickerComponent } from './datetime-range-picker.component';
import { TimeRangePickerComponent } from './time-range-picker.component';

@Component({
    standalone: true,
    imports: [DateRangePickerComponent, TimeRangePickerComponent, DateTimeRangePickerComponent],
    template: `@switch (kind()) {
        @case ('date') { <app-date-range-picker [value]="{ start: '2026-11-09', end: '2026-11-11' }" /> }
        @case ('time') { <app-time-range-picker [value]="{ start: '09:00', end: '17:30' }" /> }
        @default { <app-datetime-range-picker [value]="{ start: '2026-11-09T10:00:00', end: '2026-11-11T11:00:00', allDay: false }" /> }
    }`,
})
class HostComponent {
    readonly kind = signal('');
}

describe('a range is joined by a word', () => {
    const ARROW = String.fromCharCode(0x2192);

    it.each([
        ['date', '2026-11-09 to 2026-11-11'],
        ['time', '09:00 to 17:30'],
        ['datetime', '2026-11-09, 10:00 to 2026-11-11, 11:00'],
    ])('%s: the field and the open panel', (kind, text) => {
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: UserCalendarPreferencesService, useValue: {
                tz: signal('Europe/Berlin'), dateFormat: signal('yyyy-MM-dd'), timeFormat: signal('24h'), firstDay: signal(1),
                ensureLoaded: () => Promise.resolve(),
            } }],
        });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.kind.set(kind);
        fixture.detectChanges();
        const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button')!;
        expect(trigger.textContent!.replace(/\s+/g, ' ')).toContain(text);
        trigger.click();
        fixture.detectChanges();
        const panel = document.querySelector('.cdk-overlay-container')!.textContent!;
        expect(panel.length).toBeGreaterThan(0);
        expect(panel + trigger.textContent).not.toContain(ARROW);
        fixture.destroy();
    });
});
