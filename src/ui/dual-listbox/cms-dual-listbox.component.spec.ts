import { Component, signal } from '@angular/core';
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
