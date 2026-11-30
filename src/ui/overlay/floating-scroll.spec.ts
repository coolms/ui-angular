import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { NgxsModule } from '@ngxs/store';
import { AuthState } from '@coolms/core-angular';

import { LazySelectComponent } from '../lazy-select/lazy-select.component';
import { provideFloatingScroll } from './floating-scroll';

/** A pane that scrolls (overflow: auto, not the document), holding a select with room to scroll. */
@Component({
    standalone: true,
    imports: [LazySelectComponent],
    template: `<div class="pane" style="position: fixed; top: 0; left: 0; width: 320px; height: 300px; overflow: auto">
                   <div style="height: 80px"></div>
                   <app-lazy-select [options]="rows" />
                   <div style="height: 900px"></div>
               </div>`,
})
class InPane {
    readonly rows = [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }];
}

describe('Floating elements follow their field when a box scrolls under them', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule, NgxsModule.forRoot([AuthState]), InPane],
            providers: [provideFloatingScroll()],
        });
    });

    it('an open dropdown stays under its trigger while the pane it sits in scrolls', async () => {
        const f = TestBed.createComponent(InPane);
        document.body.appendChild(f.nativeElement);
        f.detectChanges();
        const host = f.nativeElement as HTMLElement;
        const pane = host.querySelector<HTMLElement>('.pane')!;
        const trigger = host.querySelector<HTMLElement>('.lzs-trigger')!;
        trigger.click();
        f.detectChanges();
        await f.whenStable();
        const drop = (): HTMLElement => document.querySelector<HTMLElement>('.lzs-dropdown')!;
        const gap = (): number => Math.round(drop().getBoundingClientRect().top - trigger.getBoundingClientRect().bottom);
        const before = gap();

        pane.scrollTop = 50;
        pane.dispatchEvent(new Event('scroll'));
        await new Promise((r) => setTimeout(r, 120));
        f.detectChanges();

        expect(trigger.getBoundingClientRect().top).withContext('the pane scrolled the trigger up').toBeLessThan(40);
        expect(gap()).withContext('the dropdown moved with its trigger').toBe(before);
        host.remove();
    });
});
