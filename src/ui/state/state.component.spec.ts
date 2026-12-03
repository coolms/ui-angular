import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of } from 'rxjs';
import { ELEVATION_REQUIRED_PROBLEM_TYPE, ElevationService } from '@coolms/core-angular';
import { RELOAD_PAGE } from './error-banner.component';
import { Component } from '@angular/core';
import { ElevationRequiredComponent } from './elevation-required.component';
import { EmptyStateComponent } from './empty-state.component';
import { LoadingComponent } from './loading.component';
import { StateComponent, StateKind, StatePlacement } from './state.component';

/**
 * The state component: every kind in every placement is a polite status naming its title; loading turns a spinner
 * (never a glyph) that waits for the delay before it is seen; an action is offered as given; an error refused for want
 * of elevation is the elevation state, whose Elevate loads the page again or tells its host.
 */
describe('StateComponent', () => {
    let fixture: ComponentFixture<StateComponent>;
    let reloaded: number;
    let elevatedOut: number;

    function setup(
        kind: StateKind,
        inputs: Record<string, unknown> = {},
        opts: { withShell?: boolean; granted?: boolean; available?: boolean } = {},
    ): void {
        reloaded = 0;
        elevatedOut = 0;
        const granted = opts.granted ?? true;
        TestBed.configureTestingModule({
            imports: [StateComponent],
            providers: [
                {
                    provide: ElevationService,
                    useValue: { offerFor: () => of(granted), elevated: () => granted, available: opts.available ?? true },
                },
                ...(opts.withShell ? [{ provide: RELOAD_PAGE, useValue: () => { reloaded++; } }] : []),
            ],
        });
        fixture = TestBed.createComponent(StateComponent);
        fixture.componentRef.setInput('kind', kind);
        fixture.componentRef.setInput('title', 'The title');
        for (const [name, value] of Object.entries(inputs)) {
            fixture.componentRef.setInput(name, value);
        }
        fixture.componentInstance.elevated.subscribe(() => elevatedOut++);
        fixture.detectChanges();
    }

    const el = (sel: string): HTMLElement | null => fixture.nativeElement.querySelector(sel);
    const refusal = (): HttpErrorResponse =>
        new HttpErrorResponse({ status: 403, error: { type: ELEVATION_REQUIRED_PROBLEM_TYPE } });

    it('is a polite status naming its title and description, in each kind and placement', () => {
        const kinds: StateKind[] = ['loading', 'empty', 'error', 'denied', 'elevation-required'];
        const placements: StatePlacement[] = ['page', 'block', 'inline'];
        for (const kind of kinds) {
            for (const placement of placements) {
                TestBed.resetTestingModule();
                setup(kind, { placement, description: 'Why it is so.' });
                const box = el('.cms-state')!;
                expect(box.getAttribute('role')).withContext(`${kind}/${placement}`).toBe('status');
                expect(box.getAttribute('aria-live')).toBe('polite');
                expect(box.classList).toContain(`cms-state--${placement}`);
                expect(box.getAttribute('data-kind')).toBe(kind);
                expect(box.textContent).toContain('The title');
                if (placement === 'block') {
                    // A section inside a card is one line: its title alone.
                    expect(box.textContent).not.toContain('Why it is so.');
                } else {
                    expect(box.textContent).toContain('Why it is so.');
                }
            }
        }
    });

    it('two sizes by placement: a page draws icon, title and line centred; a card section is one muted line, no icon', () => {
        // Measured in a real layout: a 600x400 free area for the page, a card's text for the block.
        const area = document.createElement('div');
        area.style.cssText = 'display:flex;flex-direction:column;width:600px;height:400px;';
        document.body.appendChild(area);
        setup('empty', { placement: 'page', description: 'Upload a template, or create one with New Template.', iconName: 'file-earmark-text' });
        area.appendChild(fixture.nativeElement);
        fixture.detectChanges();
        const box = el('.cms-state')!;
        expect(el('.bi-file-earmark-text')).withContext('the icon the caller names').not.toBeNull();
        const a = area.getBoundingClientRect();
        const t = el('.cms-state__title')!.getBoundingClientRect();
        expect(Math.abs((t.left + t.right) / 2 - (a.left + a.right) / 2)).withContext('centred left to right').toBeLessThan(2);
        const b = box.getBoundingClientRect();
        expect(Math.round(b.height)).withContext('fills the free area').toBe(400);
        expect(getComputedStyle(el('.cms-state__icon')!).fontSize).toBe('32px');
        area.remove();

        TestBed.resetTestingModule();
        setup('empty', { placement: 'block', description: 'Not drawn in a card.', iconName: 'file-earmark-text' });
        const line = el('.cms-state')!;
        expect(el('.cms-state__icon')).withContext('no icon in a card').toBeNull();
        expect(line.textContent).not.toContain('Not drawn in a card.');
        expect(getComputedStyle(line).textAlign).toBe('start');
        expect(getComputedStyle(line).flexDirection).toBe('row');
    });

    it('a card section offers its action on the same line, as a link', () => {
        let ran = 0;
        setup('error', { placement: 'block', action: { label: 'Retry', run: () => ran++ } });
        const action = el('[data-test="state-action"]')!;
        expect(action.classList).toContain('cms-btn-link');
        action.click();
        expect(ran).toBe(1);
    });

    it('turns a spinner for loading, never a glyph, and waits the delay before it is seen', () => {
        setup('loading');

        expect(el('[data-test="state-spinner"]')).not.toBeNull();
        expect(el('.cms-state__icon')).toBeNull();
        const box = getComputedStyle(el('.cms-state')!);
        expect(box.animationName).toContain('cms-state-appear');
        expect(box.animationDelay).toBe('0.3s');
    });

    it('offers the action it is given, and runs it on a press', () => {
        let ran = 0;
        setup('error', { action: { label: 'Retry', run: () => ran++ } });

        const button = el('[data-test="state-action"]') as HTMLButtonElement;
        expect(button.textContent?.trim()).toBe('Retry');
        button.click();
        expect(ran).toBe(1);
        expect(el('[data-test="elevate"]')).toBeNull();
    });

    it('shows an error refused for want of elevation as the elevation state; after Elevate its Retry runs once, in place', () => {
        let ran = 0;
        setup('error', { error: refusal(), action: { label: 'Retry', run: () => { ran++; } } }, { withShell: true });

        expect(el('.cms-state')!.getAttribute('data-kind')).toBe('elevation-required');
        expect(el('[data-test="state-action"]')).toBeNull();
        (el('[data-test="elevate"]') as HTMLButtonElement).click();
        expect([ran, reloaded, elevatedOut]).withContext('retried, page reloaded, host told').toEqual([1, 0, 0]);
    });

    it('a refused load in a dialog, its Retry bound the Angular way: retried once after Elevate, never after a cancel', () => {
        setup('error', { error: refusal(), actionLabel: 'Retry' });
        let acted = 0;
        fixture.componentInstance.acted.subscribe(() => acted++);
        (el('[data-test="elevate"]') as HTMLButtonElement).click();
        expect([acted, elevatedOut]).withContext('granted: retried once').toEqual([1, 0]);

        TestBed.resetTestingModule();
        setup('error', { error: refusal(), actionLabel: 'Retry' }, { granted: false });
        let actedAfterCancel = 0;
        fixture.componentInstance.acted.subscribe(() => actedAfterCancel++);
        (el('[data-test="elevate"]') as HTMLButtonElement).click();
        expect([actedAfterCancel, elevatedOut]).withContext('cancelled: nothing runs').toEqual([0, 0]);
    });

    it('a refused load with no Retry of its own loads the page again after Elevate, where the shell can', () => {
        setup('error', { error: refusal() }, { withShell: true });
        (el('[data-test="elevate"]') as HTMLButtonElement).click();
        expect([reloaded, elevatedOut]).toEqual([1, 0]);
    });

    it('offers an action bound the Angular way, its label an input and its press the acted output', () => {
        setup('error', { actionLabel: 'Retry' });
        let acted = 0;
        fixture.componentInstance.acted.subscribe(() => acted++);

        const button = el('[data-test="state-action"]') as HTMLButtonElement;
        expect(button.textContent?.trim()).toBe('Retry');
        button.click();
        expect(acted).toBe(1);
    });

    it('shows an error that is a plain refusal (403) as denied, with no Retry: retrying would be refused again', () => {
        setup('error', {
            error: new HttpErrorResponse({ status: 403, error: { title: 'Forbidden' } }),
            action: { label: 'Retry', run: () => undefined },
        });

        expect(el('.cms-state')!.getAttribute('data-kind')).toBe('denied');
        expect(el('[data-test="state-action"]')).toBeNull();
        expect(el('[data-test="elevate"]')).toBeNull();
    });

    it('tells its host once elevated where there is no page to load again; a cancelled prompt does neither', () => {
        setup('elevation-required');
        (el('[data-test="elevate"]') as HTMLButtonElement).click();
        expect(elevatedOut).toBe(1);

        TestBed.resetTestingModule();
        setup('elevation-required', {}, { granted: false });
        (el('[data-test="elevate"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(elevatedOut).toBe(0);
        expect(el('[data-test="elevation-unavailable"]')).toBeNull();
    });

    it('says elevation is not available here when the installation cannot elevate', () => {
        setup('elevation-required', {}, { granted: false, available: false });

        (el('[data-test="elevate"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(el('[data-test="elevation-unavailable"]')).not.toBeNull();
        expect(elevatedOut).toBe(0);
    });
});

/** `app-loading`, kept under its old name, is the state component's loading state: every page that names it draws it. */
describe('LoadingComponent', () => {
    it('draws the loading state with its label as the title, and the spinner, never the old mark', () => {
        TestBed.configureTestingModule({ imports: [LoadingComponent] });
        const fixture = TestBed.createComponent(LoadingComponent);
        fixture.componentRef.setInput('label', 'Loading draft…');
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;

        const state = host.querySelector('cms-state .cms-state');
        expect(state).not.toBeNull();
        expect(state!.getAttribute('data-kind')).toBe('loading');
        expect(state!.getAttribute('role')).toBe('status');
        expect(state!.textContent).toContain('Loading draft…');
        expect(host.querySelector('[data-test="state-spinner"]')).not.toBeNull();
        expect(host.querySelector('cms-loader')).toBeNull();
    });
});

/** `app-empty-state`, kept under its old name, is the state component's empty state; what a page projects follows it. */
describe('EmptyStateComponent', () => {
    @Component({
        standalone: true,
        imports: [EmptyStateComponent],
        template: `<app-empty-state icon="search" title="No matches" hint="No messages matched your search.">
            <button type="button" data-test="add">Add</button>
        </app-empty-state>`,
    })
    class Host {}

    it('draws the empty state at page size with its title, hint and icon, and keeps what is projected', () => {
        TestBed.configureTestingModule({ imports: [Host] });
        const fixture = TestBed.createComponent(Host);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;

        const state = host.querySelector('cms-state .cms-state')!;
        expect(state.getAttribute('data-kind')).toBe('empty');
        expect(state.textContent).toContain('No matches');
        expect(state.textContent).toContain('No messages matched your search.');
        expect(state.classList).toContain('cms-state--page');
        expect(host.querySelector('.bi-search')).withContext('the icon the page names').not.toBeNull();
        expect(host.querySelector('.bi-inbox')).toBeNull();
        expect(host.querySelector('[data-test="add"]')).not.toBeNull();
    });
});

/** `cms-elevation-required` is the state component's elevation state, and tells its host, as it always has. */
describe('ElevationRequiredComponent', () => {
    it('emits elevated to its host even where the shell can reload the page', () => {
        let reloaded = 0;
        TestBed.configureTestingModule({
            imports: [ElevationRequiredComponent],
            providers: [
                { provide: ElevationService, useValue: { offerFor: () => of(true), elevated: () => true, available: true } },
                { provide: RELOAD_PAGE, useValue: () => { reloaded++; } },
            ],
        });
        const fixture = TestBed.createComponent(ElevationRequiredComponent);
        let told = 0;
        fixture.componentInstance.elevated.subscribe(() => told++);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;

        expect(host.querySelector('cms-state .cms-state')!.getAttribute('data-kind')).toBe('elevation-required');
        (host.querySelector('[data-test="elevate"]') as HTMLButtonElement).click();
        expect(told).toBe(1);
        expect(reloaded).toBe(0);
    });
});
