import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { UserCalendarPreferencesService } from '../../util/user-calendar-preferences.service';
import { DateRangePickerComponent } from './date-range-picker.component';
import { DateTimeRangePickerComponent } from './datetime-range-picker.component';
import { TimeRangePickerComponent } from './time-range-picker.component';

/** The person's calendar preferences, as the platform defaults them. */
const PREFS = {
    tz: signal('UTC'),
    dateFormat: signal('yyyy-MM-dd'),
    timeFormat: signal<'12h' | '24h'>('24h'),
    firstDay: signal<0 | 1>(1),
    ensureLoaded: () => Promise.resolve(),
};

/** Each picker inside a dialog's body as it clips: a short box near the window's bottom edge, overflow hidden. */
@Component({
    standalone: true,
    imports: [DateRangePickerComponent, TimeRangePickerComponent, DateTimeRangePickerComponent],
    template: `<div class="clip" style="position: fixed; left: 20px; right: 20px; bottom: 10px; height: 60px; overflow: hidden">
                   @switch (kind) {
                       @case ('date') { <app-date-range-picker /> }
                       @case ('time') { <app-time-range-picker /> }
                       @default { <app-datetime-range-picker /> }
                   }
               </div>`,
})
class InDialog {
    kind: 'date' | 'time' | 'datetime' = 'date';
}

describe('Range pickers: where the panel floats', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [InDialog],
            providers: [{ provide: UserCalendarPreferencesService, useValue: PREFS }],
        });
    });

    for (const [kind, panel] of [['date', '.picker__overlay-anchor'], ['time', '.picker__overlay'], ['datetime', '.overlay']] as const) {
        it(`the ${kind} range picker floats its panel above the page, never cut off by a clipping box, above the trigger with no room below`, async () => {
            const f = TestBed.createComponent(InDialog);
            f.componentInstance.kind = kind;
            document.body.appendChild(f.nativeElement);
            f.detectChanges();
            const host = f.nativeElement as HTMLElement;
            const trigger = host.querySelector<HTMLButtonElement>('.picker__trigger')!;
            trigger.click();
            f.detectChanges();
            await f.whenStable();
            f.detectChanges();
            const drawn = document.querySelector<HTMLElement>(`.cdk-overlay-container ${panel}`);
            expect(drawn).withContext('the panel is drawn in the overlay layer').not.toBeNull();
            expect(host.querySelector('.clip')!.contains(drawn)).withContext('not inside the clipping box').toBeFalse();
            const r = drawn!.getBoundingClientRect();
            const t = trigger.getBoundingClientRect();
            // Above the trigger when the panel fits there; a window too short for it either way (the test runner's
            // can be) gets it pushed whole into the window instead.
            if (r.height + 4 <= t.top) {
                expect(r.bottom).withContext('above the trigger: there is no room below it').toBeLessThanOrEqual(t.top + 1);
            }
            // Within the 2px gap the positions keep from the trigger, which the overlay applies after a push.
            expect(r.top).withContext('whole in the window').toBeGreaterThanOrEqual(-2);
            expect(r.bottom).withContext('whole in the window').toBeLessThanOrEqual(window.innerHeight + 2);

            document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
            f.detectChanges();
            expect(document.querySelector(`.cdk-overlay-container ${panel}`)).withContext('Esc closed it').toBeNull();
            trigger.click();
            f.detectChanges();
            expect(document.querySelector(`.cdk-overlay-container ${panel}`)).withContext('the trigger opens it again').not.toBeNull();
            host.remove();
        });
    }
});
