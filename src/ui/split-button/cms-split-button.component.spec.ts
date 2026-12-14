import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { CmsSplitButtonComponent, type SplitButtonItem } from './cms-split-button.component';

const ITEMS: SplitButtonItem[] = [
    { id: 'save-close', label: 'Save and close' },
    { id: 'save-as', label: 'Save as' },
    { id: 'export', label: 'Export', disabledReason: 'Nothing to export yet.' },
];

@Component({
    standalone: true,
    imports: [CmsSplitButtonComponent],
    template: `
        <cms-split-button label="Save" [items]="items()" [primaryReason]="reason()" [busy]="busy()"
            (primary)="ran.push('save')" (chosen)="ran.push($event)" (refused)="refusals.push($event)" />
        <button type="button" class="outside">Outside</button>
    `,
})
class HostComponent {
    readonly items = signal<SplitButtonItem[]>(ITEMS);
    readonly reason = signal<string | null>(null);
    readonly busy = signal(false);
    readonly ran: string[] = [];
    readonly refusals: string[] = [];
}

/**
 * The split button draws @coolms/ui-client's core as the design contract's split-button: one press for the primary,
 * an arrow menu of the further actions in the overlay layer, refused actions reachable with their reasons, busy.
 */
describe('CmsSplitButtonComponent', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;
    const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const primary = (): HTMLButtonElement => el().querySelector('[data-test="split-primary"]')!;
    const arrow = (): HTMLButtonElement | null => el().querySelector('[data-test="split-arrow"]');
    // The menu is drawn in the overlay layer, outside the component's element.
    const menu = (): HTMLElement | null => document.querySelector('[data-test="split-menu"]');
    const item = (id: string): HTMLElement => document.querySelector(`[data-test="split-item-${id}"]`)!;
    const said = (): string => el().querySelector('[data-test="split-said"]')!.textContent!.trim();
    const key = (target: HTMLElement, k: string): void => {
        target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
        fixture.detectChanges();
    };
    const settle = async (): Promise<void> => {
        fixture.detectChanges();
        await fixture.whenStable();
        await Promise.resolve();
        fixture.detectChanges();
    };

    beforeEach(async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        fixture = TestBed.createComponent(HostComponent);
        host = fixture.componentInstance;
        await settle();
    });

    afterEach(() => {
        fixture.destroy();
    });

    it('the primary is one press; the arrow is a menu button of its own', () => {
        primary().click();
        expect(host.ran).toEqual(['save']);
        expect(arrow()!.getAttribute('aria-haspopup')).toBe('menu');
        expect(arrow()!.getAttribute('aria-expanded')).toBe('false');
        expect(arrow()!.getAttribute('aria-label')).toBe('More actions');
        expect(menu()).toBeNull();
    });

    it('with no further actions there is no arrow: a plain button', async () => {
        host.items.set([]);
        await settle();
        expect(arrow()).toBeNull();
        primary().click();
        expect(host.ran).toEqual(['save']);
    });

    it('the arrow opens the menu in the overlay layer, on its first item; choosing runs it, closes, focus to the primary', async () => {
        arrow()!.click();
        await settle();
        expect(arrow()!.getAttribute('aria-expanded')).toBe('true');
        expect(menu()!.closest('.cdk-overlay-container')).not.toBeNull();
        expect(menu()!.getAttribute('aria-activedescendant')).toBe(item('save-close').id);
        item('save-as').click();
        await settle();
        expect(host.ran).toEqual(['save-as']);
        expect(menu()).toBeNull();
        expect(document.activeElement).toBe(primary());
    });

    it('a refused item is reached by the keys, says its reason when chosen, and the menu stays open on it', async () => {
        key(arrow()!, 'ArrowDown');
        await settle();
        key(menu()!, 'ArrowDown');
        key(menu()!, 'ArrowDown');
        const exp = item('export');
        expect(menu()!.getAttribute('aria-activedescendant')).toBe(exp.id);
        expect(exp.getAttribute('aria-disabled')).toBe('true');
        expect(document.getElementById(exp.getAttribute('aria-describedby')!)!.textContent).toBe('Nothing to export yet.');
        key(menu()!, 'Enter');
        await settle();
        expect(host.ran).toEqual([]);
        expect(host.refusals).toEqual(['Nothing to export yet.']);
        expect(said()).toBe('Nothing to export yet.');
        expect(menu()).not.toBeNull();
        exp.click();
        await settle();
        expect(host.refusals).toEqual(['Nothing to export yet.', 'Nothing to export yet.']);
        expect(menu()).not.toBeNull();
    });

    it('Escape closes with the focus on the arrow; ArrowUp on the arrow opens on the last item; type-ahead moves', async () => {
        key(arrow()!, 'ArrowUp');
        await settle();
        expect(menu()!.getAttribute('aria-activedescendant')).toBe(item('export').id);
        key(menu()!, 's');
        expect(menu()!.getAttribute('aria-activedescendant')).toBe(item('save-close').id);
        key(menu()!, 'Escape');
        await settle();
        expect(menu()).toBeNull();
        expect(document.activeElement).toBe(arrow());
    });

    it('a refused primary stays pressable, says its reason and runs nothing', async () => {
        host.reason.set('No changes to save.');
        await settle();
        expect(primary().getAttribute('aria-disabled')).toBe('true');
        expect(primary().disabled).toBe(false);
        expect(primary().title).toBe('No changes to save.');
        expect(document.getElementById(primary().getAttribute('aria-describedby')!)!.textContent).toBe('No changes to save.');
        primary().click();
        await settle();
        expect(host.ran).toEqual([]);
        expect(host.refusals).toEqual(['No changes to save.']);
        expect(said()).toBe('No changes to save.');
    });

    it('busy: the primary says it is running and a second press does nothing', async () => {
        host.busy.set(true);
        await settle();
        expect(primary().getAttribute('aria-busy')).toBe('true');
        primary().click();
        expect(host.ran).toEqual([]);
    });
});
