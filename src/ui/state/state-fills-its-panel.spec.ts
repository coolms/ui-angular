import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ElevationService } from '@coolms/core-angular';
import { EmptyStateComponent } from './empty-state.component';
import { StateComponent, type StatePlacement } from './state.component';

/**
 * A pane's empty state sits in the middle of its panel, top to bottom, not at its top. The panel here is a 400px
 * flex column with a 40px bar above the state, as a list pane with its toolbar is. Measured in the browser.
 */
describe('StateComponent -- a pane state is centred in its panel', () => {
    @Component({
        selector: 'spec-panel',
        standalone: true,
        imports: [StateComponent, EmptyStateComponent],
        template: `
            <div class="panel" style="height:400px; display:flex; flex-direction:column">
                <div class="bar" style="height:40px; flex:none"></div>
                @if (wrapper()) {
                    <app-empty-state [placement]="placement()" title="No documents in this folder." />
                } @else {
                    <cms-state kind="empty" [placement]="placement()" title="No documents in this folder." />
                }
            </div>`,
    })
    class SpecPanel {
        readonly placement = signal<StatePlacement>('page');
        readonly wrapper = signal(false);
    }

    function draw(placement: StatePlacement, wrapper: boolean): { free: DOMRect; box: DOMRect } {
        TestBed.configureTestingModule({
            providers: [{ provide: ElevationService, useValue: { offerFor: () => of(true), elevated: () => true, available: true } }],
        });
        const fixture = TestBed.createComponent(SpecPanel);
        fixture.componentInstance.placement.set(placement);
        fixture.componentInstance.wrapper.set(wrapper);
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        document.body.appendChild(root);
        const panel = root.querySelector('.panel')!.getBoundingClientRect();
        const bar = root.querySelector('.bar')!.getBoundingClientRect();
        const content = root.querySelector('.cms-state__text')!.parentElement!;
        // The free area is the panel below the bar; the box is what the state draws (its icon and text).
        const free = new DOMRect(panel.x, bar.bottom, panel.width, panel.bottom - bar.bottom);
        const icon = content.querySelector('.cms-state__icon')!.getBoundingClientRect();
        const text = content.querySelector('.cms-state__text')!.getBoundingClientRect();
        const box = new DOMRect(text.x, icon.top, text.width, text.bottom - icon.top);
        return { free, box };
    }

    const middle = (r: DOMRect): number => r.top + r.height / 2;

    it('centres its icon and text in the free height of the panel', () => {
        const { free, box } = draw('page', false);
        expect(Math.abs(middle(box) - middle(free)), `state middle ${middle(box)}, free middle ${middle(free)}`).toBeLessThanOrEqual(2);
    });

    it('does so through the empty-state component as well', () => {
        const { free, box } = draw('page', true);
        expect(Math.abs(middle(box) - middle(free)), `state middle ${middle(box)}, free middle ${middle(free)}`).toBeLessThanOrEqual(2);
    });

    it('leaves a block state at the top of what it sits in, its own height', () => {
        const { free, box } = draw('block', false);
        expect(box.top - free.top).toBeLessThan(free.height / 4);
    });
});
