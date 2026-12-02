import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { DisabledReasonDirective } from './disabled-reason.directive';

@Component({
    standalone: true,
    imports: [DisabledReasonDirective],
    template: `<button type="button" title="Publish the page" [cmsDisabledReason]="reason()" (click)="pressed = pressed + 1">Publish</button>`,
})
class HostComponent {
    readonly reason = signal<string | null>("Waiting for the page's body to load.");
    pressed = 0;
}

/** An action off for a reason stays focusable, says why to the keyboard and a screen reader, and does nothing when pressed. */
describe('DisabledReasonDirective', () => {
    function render(): { host: HostComponent; button: HTMLButtonElement; detect: () => void } {
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return { host: fixture.componentInstance, button: fixture.nativeElement.querySelector('button'), detect: () => fixture.detectChanges() };
    }

    const tipText = (): string | null =>
        document.querySelector('.cms-disabled-reason-tip-pane cms-disabled-reason-tip')?.textContent?.trim() ?? null;

    afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach(c => c.remove()));

    it('off: aria-disabled, not disabled, the reason its description; pressed, the host handler does not run', () => {
        const { host, button } = render();
        expect(button.disabled).toBeFalse();
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.hasAttribute('title')).withContext('the drawn tip says why, not the browser tooltip').toBeFalse();
        const description = button.querySelector(`#${button.getAttribute('aria-describedby')}`);
        expect(description?.textContent).toBe("Waiting for the page's body to load.");
        expect(description?.hasAttribute('hidden')).withContext('read through aria-describedby, not shown').toBeTrue();

        button.click();
        expect(host.pressed).toBe(0);
        expect(tipText()).withContext('a press shows why').toBe("Waiting for the page's body to load.");
    });

    it('off: the reason is drawn on hover and on keyboard focus; leaving or Escape hides it', () => {
        const { button } = render();
        document.body.appendChild(button);
        expect(tipText()).toBeNull();

        button.dispatchEvent(new MouseEvent('mouseenter'));
        expect(tipText()).toBe("Waiting for the page's body to load.");
        button.dispatchEvent(new MouseEvent('mouseleave'));
        expect(tipText()).toBeNull();

        button.focus({ focusVisible: true } as FocusOptions);
        expect(tipText()).withContext('reached by keyboard').toBe("Waiting for the page's body to load.");
        button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(tipText()).toBeNull();
        button.remove();
    });

    it('a tip shown by hover goes on Escape while the focus is elsewhere, without moving the pointer', () => {
        const { button } = render();
        button.dispatchEvent(new MouseEvent('mouseenter'));
        expect(tipText()).toBe("Waiting for the page's body to load.");
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(tipText()).toBeNull();
    });

    it('a reason that changes while shown is redrawn, and one that clears hides the tip', () => {
        const { host, button, detect } = render();
        button.dispatchEvent(new MouseEvent('mouseenter'));
        host.reason.set('Read only.');
        detect();
        expect(tipText()).toBe('Read only.');
        host.reason.set(null);
        detect();
        expect(tipText()).toBeNull();
    });

    it('on: an ordinary button again, its own tooltip back, pressing works', () => {
        const { host, button, detect } = render();
        host.reason.set(null);
        detect();
        expect(button.hasAttribute('aria-disabled')).toBeFalse();
        expect(button.hasAttribute('aria-describedby')).toBeFalse();
        expect(button.title).toBe('Publish the page');

        button.click();
        expect(host.pressed).toBe(1);
    });

    it('focusable while off: the keyboard reaches it, and Enter on it presses nothing', () => {
        const { host, button } = render();
        document.body.appendChild(button);
        button.focus();
        expect(document.activeElement).toBe(button);
        button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        button.click();
        expect(host.pressed).toBe(0);
        button.remove();
    });
});
