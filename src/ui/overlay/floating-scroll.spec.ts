import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { NgxsModule } from '@ngxs/store';
import { AuthState } from '@coolms/core-angular';

import { LazySelectComponent } from '../lazy-select/lazy-select.component';
import { MultiOptionSelectComponent } from '../multi-option-select/multi-option-select.component';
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

/**
 * A dialog's body where a banner appears above the field while its list is open (the banner Edit User shows after the
 * first pick): nothing scrolls, the field moves down, and the open list must move with it, never covering the field.
 */
@Component({
    standalone: true,
    imports: [LazySelectComponent, MultiOptionSelectComponent],
    template: `<div class="body" style="position: fixed; top: 0; left: 0; width: 360px; height: 600px">
                   @if (banner()) { <div class="banner" style="height: 64px">Saved. Choose the primary group.</div> }
                   <div style="height: 40px"></div>
                   @if (multi()) {
                       <app-multi-option-select [options]="many" />
                   } @else {
                       <app-lazy-select [options]="rows" />
                   }
               </div>`,
})
class BannerAbove {
    readonly banner = signal(false);
    readonly multi = signal(false);
    readonly rows = [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }];
    readonly many = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
}

describe('An open list follows its field when content above the field changes', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule, NgxsModule.forRoot([AuthState]), BannerAbove],
            providers: [provideFloatingScroll()],
        });
    });

    const frames = (n: number): Promise<void> => new Promise((done) => {
        const step = (k: number): void => { if (k === 0) { done(); } else { requestAnimationFrame(() => step(k - 1)); } };
        step(n);
    });

    async function moves(multi: boolean, triggerClass: string, dropClass: string): Promise<void> {
        const f = TestBed.createComponent(BannerAbove);
        f.componentInstance.multi.set(multi);
        document.body.appendChild(f.nativeElement);
        f.detectChanges();
        const host = f.nativeElement as HTMLElement;
        const trigger = host.querySelector<HTMLElement>(triggerClass)!;
        trigger.click();
        f.detectChanges();
        await f.whenStable();
        await frames(2);
        const drop = (): HTMLElement => document.querySelector<HTMLElement>(dropClass)!;
        expect(drop()).withContext('the list is open').not.toBeNull();
        const gap = (): number => Math.round(drop().getBoundingClientRect().top - trigger.getBoundingClientRect().bottom);
        const before = gap();
        const triggerTop = trigger.getBoundingClientRect().top;

        f.componentInstance.banner.set(true);
        f.detectChanges();
        await frames(3);

        expect(Math.round(trigger.getBoundingClientRect().top - triggerTop))
            .withContext('the banner moved the field down, with no scroll').toBe(64);
        expect(gap()).withContext('the list moved with its field').toBe(before);
        expect(drop().getBoundingClientRect().top).withContext('the list does not cover the field')
            .toBeGreaterThanOrEqual(trigger.getBoundingClientRect().bottom);

        f.componentInstance.banner.set(false);
        f.detectChanges();
        await frames(3);
        expect(gap()).withContext('and back up when the banner goes').toBe(before);
        f.destroy();
        host.remove();
    }

    it('a single choice (the lazy select)', async () => {
        await moves(false, '.lzs-trigger', '.lzs-dropdown');
    });

    it('a choice of several (the multi-option select)', async () => {
        await moves(true, '.mos-trigger', '.mos-dropdown');
    });
});
