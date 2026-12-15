import { CdkDrag, type CdkDragDrop } from '@angular/cdk/drag-drop';
import { Component, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { ListboxItem } from '@coolms/ui-client';
import { CmsDualListboxComponent } from './cms-dual-listbox.component';

const ITEMS: ListboxItem[] = [
    { id: 'editors', label: 'Editors', description: 'Change pages and files' },
    { id: 'readers', label: 'Readers' },
    { id: 'authors', label: 'Authors' },
    { id: 'everyone', label: 'Everyone', fixed: true },
];

@Component({
    standalone: true,
    imports: [CmsDualListboxComponent],
    template: `<cms-dual-listbox [items]="items" [(chosen)]="chosen" [labels]="{ chosen: 'Member of' }" />`,
})
class HostComponent {
    readonly items = ITEMS;
    readonly chosen = signal<string[]>(['everyone']);
}

/**
 * The dual listbox draws @coolms/ui-client's core: what each list shows, what a click, a button and a key do, and what
 * a screen reader is told; the chosen ids come back through the two-way binding.
 */
describe('CmsDualListboxComponent', () => {
    let fixture: ComponentFixture<HostComponent>;
    const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const list = (side: 'available' | 'chosen'): HTMLElement => el().querySelector(`[data-side="${side}"] [role="listbox"]`)!;
    const labels = (side: 'available' | 'chosen'): string[] =>
        [...list(side).querySelectorAll('[role="option"] .cms-dual-listbox__label')].map(n => n.textContent!.trim());
    const option = (side: 'available' | 'chosen', label: string): HTMLElement =>
        [...list(side).querySelectorAll<HTMLElement>('[role="option"]')].find(n => n.textContent!.includes(label))!;
    const button = (move: string): HTMLButtonElement => el().querySelector(`[data-move="${move}"]`)!;
    const press = (side: 'available' | 'chosen', key: string, init: KeyboardEventInit = {}): void => {
        list(side).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
        fixture.detectChanges();
    };

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
    });

    it('shows each item on its side, with its description line, and the page\'s own words', () => {
        expect(labels('available')).toEqual(['Editors', 'Readers', 'Authors']);
        expect(labels('chosen')).toEqual(['Everyone']);
        expect(option('available', 'Editors').querySelector('.cms-dual-listbox__description')?.textContent).toContain('Change pages');
        expect(el().querySelector('[data-side="chosen"] .cms-dual-listbox__title')?.textContent).toContain('Member of');
        expect(list('available').getAttribute('aria-multiselectable')).toBe('true');
    });

    it('moves a clicked item with Add, and gives the chosen ids back', () => {
        option('available', 'Readers').click();
        fixture.detectChanges();
        expect(option('available', 'Readers').getAttribute('aria-selected')).toBe('true');
        button('add').click();
        fixture.detectChanges();
        expect(labels('chosen')).toEqual(['Readers', 'Everyone']);
        expect(fixture.componentInstance.chosen()).toEqual(['readers', 'everyone']);
        expect(el().querySelector('[role="status"]')?.textContent).toContain('Readers moved to Member of');
    });

    it('moves the selection with Enter and sends it back with Delete', () => {
        list('available').focus();
        press('available', 'ArrowDown');
        press('available', ' ');
        press('available', 'Enter');
        expect(labels('chosen')).toContain('Editors');
        press('chosen', 'ArrowDown');
        press('chosen', ' ');
        press('chosen', 'Delete');
        expect(labels('available')).toContain('Editors');
    });

    it('selects every item shown with Ctrl+A, and a search narrows what is shown and moved', () => {
        const search = el().querySelector<HTMLInputElement>('[data-side="available"] input[type="search"]')!;
        search.value = 'aut';
        search.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(labels('available')).toEqual(['Authors']);
        press('available', 'a', { ctrlKey: true });
        button('add').click();
        fixture.detectChanges();
        expect(fixture.componentInstance.chosen()).toEqual(['authors', 'everyone']);
    });

    it('never moves a fixed item, not even with Remove all', () => {
        button('remove-all').click();
        fixture.detectChanges();
        expect(labels('chosen')).toEqual(['Everyone']);
        expect(option('chosen', 'Everyone').getAttribute('aria-disabled')).toBe('true');
    });
});

@Component({
    standalone: true,
    imports: [CmsDualListboxComponent],
    template: `<cms-dual-listbox [items]="items" [(chosen)]="chosen" [orderable]="orderable()" />`,
})
class OrderHostComponent {
    readonly items = ITEMS;
    readonly chosen = signal<string[]>(['readers', 'everyone', 'editors', 'authors']);
    readonly orderable = signal(true);
}

/**
 * Drag and drop is an addition to click, buttons and keys: a drop moves the carried rows by the core's rules, a touch
 * drag waits for a long press, and an orderable list can be reordered by Move up, Move down and Alt with the arrows.
 */
describe('CmsDualListboxComponent: drag and drop and an order', () => {
    let fixture: ComponentFixture<OrderHostComponent>;
    const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const list = (side: 'available' | 'chosen'): HTMLElement => el().querySelector(`[data-side="${side}"] [role="listbox"]`)!;
    const labels = (side: 'available' | 'chosen'): string[] =>
        [...list(side).querySelectorAll('[role="option"] .cms-dual-listbox__label')].map(n => n.textContent!.trim());
    const option = (side: 'available' | 'chosen', label: string): HTMLElement =>
        [...list(side).querySelectorAll<HTMLElement>('[role="option"]')].find(n => n.textContent!.includes(label))!;
    const listbox = (): CmsDualListboxComponent => fixture.debugElement.query(By.directive(CmsDualListboxComponent)).componentInstance;
    const dropped = (from: 'available' | 'chosen', to: 'available' | 'chosen', id: string, currentIndex: number): void => {
        const box = listbox() as unknown as { onDragStart(side: string, e: unknown): void; onDrop(e: CdkDragDrop<string, string, string>): void };
        box.onDragStart(from, { source: { data: id } });
        box.onDrop({ previousContainer: { data: from }, container: { data: to }, item: { data: id }, currentIndex } as unknown as CdkDragDrop<string, string, string>);
        fixture.detectChanges();
    };

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [OrderHostComponent] });
        fixture = TestBed.createComponent(OrderHostComponent);
        fixture.detectChanges();
    });

    it('shows the chosen list in its order, and Move up and Move down only when orderable', () => {
        expect(labels('chosen')).toEqual(['Readers', 'Everyone', 'Editors', 'Authors']);
        expect(el().querySelector('[data-move="up"]')).not.toBeNull();
        fixture.componentInstance.orderable.set(false);
        fixture.detectChanges();
        expect(el().querySelector('[data-move="up"]')).toBeNull();
        expect(labels('chosen')).toEqual(['Editors', 'Readers', 'Authors', 'Everyone']);
    });

    it('moves the selection with Move down and with Alt and the arrows, and gives the order back', () => {
        option('chosen', 'Editors').click();
        fixture.detectChanges();
        (el().querySelector('[data-move="down"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(fixture.componentInstance.chosen()).toEqual(['readers', 'everyone', 'authors', 'editors']);
        list('chosen').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true }));
        fixture.detectChanges();
        expect(fixture.componentInstance.chosen()).toEqual(['readers', 'everyone', 'editors', 'authors']);
        expect(el().querySelector('.cms-dual-listbox__said')?.textContent).toContain('moved in');
    });

    it('a drop from the other list moves the carried rows at the line; one in its own list reorders it', () => {
        dropped('chosen', 'chosen', 'authors', 2);
        expect(fixture.componentInstance.chosen()).toEqual(['readers', 'everyone', 'authors', 'editors']);
        dropped('chosen', 'available', 'readers', 0);
        expect(fixture.componentInstance.chosen()).toEqual(['everyone', 'authors', 'editors']);
        expect(labels('available')).toEqual(['Readers']);
    });

    it('starts a touch drag on a long press, a mouse drag at once, and never drags a fixed row', () => {
        const drags = fixture.debugElement.queryAll(By.directive(CdkDrag)).map(d => d.injector.get(CdkDrag));
        expect(drags[0].dragStartDelay).toEqual({ touch: 400, mouse: 0 });
        const fixed = drags.find(d => d.data === 'everyone')!;
        expect(fixed.disabled).toBe(true);
    });
});

@Component({
    standalone: true,
    imports: [CmsDualListboxComponent],
    template: `<div [style.width.px]="width()"><cms-dual-listbox [items]="items" [chosen]="[]" /></div>`,
})
class WidthHostComponent {
    readonly items = ITEMS;
    readonly width = signal(900);
}

/** The moves are chevrons, each named; on a narrow box the lists stack and the chevrons turn down and up. */
describe('CmsDualListboxComponent: the moves as chevrons', () => {
    let fixture: ComponentFixture<WidthHostComponent>;
    const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const move = (m: string): HTMLButtonElement => el().querySelector(`[data-move="${m}"]`)!;

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [WidthHostComponent] });
        fixture = TestBed.createComponent(WidthHostComponent);
        fixture.detectChanges();
    });

    it('draws each move as its chevron, with its name as tooltip and accessible name, and no words', () => {
        const expected: [string, string, string][] = [
            ['add', 'bi-chevron-right', 'Add selected'], ['add-all', 'bi-chevron-double-right', 'Add all'],
            ['remove', 'bi-chevron-left', 'Remove selected'], ['remove-all', 'bi-chevron-double-left', 'Remove all'],
        ];
        for (const [m, icon, name] of expected) {
            const b = move(m);
            expect(b.querySelector(`i.${icon}`), m).not.toBeNull();
            expect([b.title, b.getAttribute('aria-label'), b.textContent!.trim()], m).toEqual([name, name, '']);
        }
    });

    it('side by side when wide; stacked with the chevrons turned when narrow', () => {
        const grid = (): string => getComputedStyle(el().querySelector('.cms-dual-listbox')!).gridTemplateColumns.split(' ').length.toString();
        const turned = (): string => getComputedStyle(move('add').querySelector('i')!).transform;
        expect(grid()).toBe('3');
        expect(turned()).toBe('none');
        fixture.componentInstance.width.set(360);
        fixture.detectChanges();
        expect(grid()).toBe('1');
        expect(turned()).not.toBe('none');
    });
});

