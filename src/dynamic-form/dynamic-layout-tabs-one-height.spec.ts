import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import type { FieldItem, LayoutNode } from '@coolms/core-angular';
import { KeepTallestDirective } from '../ui/keep-tallest.directive';
import { DynamicLayoutComponent } from './dynamic-layout.component';
import { FormRenderService } from './form-render.service';

/** Two frames: a resize observer's callback and the layout it causes have both run. */
const frames = (): Promise<void> =>
    new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/**
 * A tabbed dialog keeps one height: every panel is drawn in one cell, the inactive ones hidden, so switching tabs
 * never changes the dialog's height. Measured in the browser.
 */
describe('DynamicLayoutComponent -- tabs keep one height', () => {
    const field = (alias: string): FieldItem => ({
        alias, type: 'text', label: alias, required: false, readonly: false, locked: false, private: false, validators: [],
    } as FieldItem);

    const short = ['name'];
    const tall = ['street', 'city', 'zip', 'region', 'country', 'phone'];

    function mount() {
        TestBed.configureTestingModule({
            imports: [DynamicLayoutComponent],
            providers: [{ provide: FormRenderService, useValue: {} }],
        });
        const fixture = TestBed.createComponent(DynamicLayoutComponent);
        const aliases = [...short, ...tall];
        const nodes: LayoutNode[] = [{
            type: 'tabs',
            children: [
                { type: 'tab', name: 'Profile', children: short.map(a => ({ type: a })) },
                { type: 'tab', name: 'Address', children: tall.map(a => ({ type: a })) },
            ],
        }];
        fixture.componentRef.setInput('nodes', nodes);
        fixture.componentRef.setInput('itemsMap', Object.fromEntries(aliases.map(a => [a, field(a)])));
        fixture.componentRef.setInput('formGroup', new FormGroup(Object.fromEntries(aliases.map(a => [a, new FormControl('')]))));
        fixture.detectChanges();
        document.body.appendChild(fixture.nativeElement);

        return fixture;
    }

    it('is as tall on its short tab as on its tall one, and does not change on switching', async () => {
        const fixture = mount();
        await frames();
        const root = fixture.nativeElement as HTMLElement;
        const content = root.querySelector('.form-tabs__content') as HTMLElement;
        const onShort = content.getBoundingClientRect().height;

        (root.querySelectorAll<HTMLButtonElement>('.form-tabs__btn')[1]).click();
        fixture.detectChanges();
        await frames();
        const onTall = content.getBoundingClientRect().height;
        expect(onTall, 'the tall tab holds six fields').toBeGreaterThan(200);
        expect(Math.abs(onTall - onShort), `short tab ${onShort}px, tall tab ${onTall}px`).toBeLessThanOrEqual(1);
    });

    it('hides the inactive panel from sight, the keyboard and a screen reader, and names each tab\'s panel', async () => {
        const fixture = mount();
        const root = fixture.nativeElement as HTMLElement;
        const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
        const panels = Array.from(root.querySelectorAll<HTMLElement>('[role="tabpanel"]'));
        expect(root.querySelector('[role="tablist"]')).not.toBeNull();
        expect(tabs.map(t => t.getAttribute('aria-selected'))).toEqual(['true', 'false']);
        expect(panels[1].getAttribute('aria-labelledby')).toBe(tabs[1].id);
        expect(tabs[1].getAttribute('aria-controls')).toBe(panels[1].id);
        expect(getComputedStyle(panels[0]).visibility).toBe('visible');
        expect(getComputedStyle(panels[1]).visibility).toBe('hidden');
        expect(panels[1].hasAttribute('inert')).toBe(true);

        tabs[0].focus();
        tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        fixture.detectChanges();
        expect(document.activeElement).toBe(tabs[1]);
        expect(getComputedStyle(panels[1]).visibility).toBe('visible');
        expect(panels[0].hasAttribute('inert')).toBe(true);
        expect(tabs.map(t => t.getAttribute('tabindex'))).toEqual(['-1', '0']);
    });
});

describe('KeepTallestDirective', () => {
    @Component({
        selector: 'spec-keep-tallest',
        standalone: true,
        imports: [KeepTallestDirective],
        template: `<div cmsKeepTallest class="box"><div [style.height.px]="height()"></div></div>`,
    })
    class SpecHost {
        readonly height = signal(300);
    }

    it('grows with what it holds and never shrinks', async () => {
        const fixture = TestBed.createComponent(SpecHost);
        fixture.detectChanges();
        document.body.appendChild(fixture.nativeElement);
        const box = (fixture.nativeElement as HTMLElement).querySelector('.box') as HTMLElement;
        await frames();
        expect(box.getBoundingClientRect().height).toBe(300);

        fixture.componentInstance.height.set(100);
        fixture.detectChanges();
        await frames();
        expect(box.getBoundingClientRect().height, 'a later, shorter panel does not shrink it').toBe(300);

        fixture.componentInstance.height.set(420);
        fixture.detectChanges();
        await frames();
        expect(box.getBoundingClientRect().height, 'a panel that loads later grows it').toBe(420);
    });
});
