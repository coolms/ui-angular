import { Component } from '@angular/core';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NgxsModule } from '@ngxs/store';
import { AuthState } from '@coolms/core-angular';

import { MultiOptionSelectComponent, type MultiOptionRow } from './multi-option-select.component';

const ROWS: readonly MultiOptionRow[] = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
    { value: 'c', label: 'Gamma' },
];

/** A dialog's body as it clips: a short box near the window's bottom edge, overflow hidden. */
@Component({
    standalone: true,
    imports: [MultiOptionSelectComponent],
    template: `<div class="clip" style="position: fixed; left: 20px; right: 20px; bottom: 10px; height: 60px; overflow: hidden">
                   <app-multi-option-select [options]="rows" /></div>`,
})
class InDialog {
    readonly rows = ROWS;
}

describe('MultiOptionSelectComponent: where its dropdown floats', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule, NgxsModule.forRoot([AuthState]), InDialog],
        });
    });

    it('floats its dropdown above the page, never cut off by a clipping box, above the trigger with no room below, as wide as the trigger', async () => {
        const f = TestBed.createComponent(InDialog);
        document.body.appendChild(f.nativeElement);
        f.detectChanges();
        const host = f.nativeElement as HTMLElement;
        const trigger = host.querySelector<HTMLElement>('.mos-trigger')!;
        trigger.click();
        f.detectChanges();
        await f.whenStable();
        f.detectChanges();
        const drop = document.querySelector<HTMLElement>('.mos-dropdown');
        expect(drop).withContext('the dropdown is drawn').not.toBeNull();
        expect(host.querySelector('.clip')!.contains(drop)).withContext('not inside the clipping box').toBeFalse();
        expect(drop!.closest('.cdk-overlay-container')).withContext('in the overlay layer').not.toBeNull();
        const r = drop!.getBoundingClientRect();
        const t = trigger.getBoundingClientRect();
        expect(r.bottom).withContext('above the trigger: there is no room below it').toBeLessThanOrEqual(t.top + 1);
        expect(r.top).withContext('whole in the window').toBeGreaterThanOrEqual(0);
        expect(Math.round(r.width)).withContext('as wide as the trigger').toBe(Math.max(Math.round(t.width), 260));
        host.remove();
    });

    it('Esc closes the dropdown, and the trigger opens it again', async () => {
        const f = TestBed.createComponent(InDialog);
        document.body.appendChild(f.nativeElement);
        f.detectChanges();
        const host = f.nativeElement as HTMLElement;
        const trigger = host.querySelector<HTMLElement>('.mos-trigger')!;
        trigger.click();
        f.detectChanges();
        expect(document.querySelector('.mos-dropdown')).withContext('open').not.toBeNull();
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
        f.detectChanges();
        expect(document.querySelector('.mos-dropdown')).withContext('Esc closed it').toBeNull();
        trigger.click();
        f.detectChanges();
        expect(document.querySelector('.mos-dropdown')).withContext('the trigger opens it again').not.toBeNull();
        host.remove();
    });
});
