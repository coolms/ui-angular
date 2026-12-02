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

    it('off: aria-disabled, not disabled, the reason its tooltip and description; pressed, the host handler does not run', () => {
        const { host, button } = render();
        expect(button.disabled).toBeFalse();
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.title).toBe("Waiting for the page's body to load.");
        const description = button.querySelector(`#${button.getAttribute('aria-describedby')}`);
        expect(description?.textContent).toBe("Waiting for the page's body to load.");
        expect(description?.hasAttribute('hidden')).withContext('read through aria-describedby, not shown').toBeTrue();

        button.click();
        expect(host.pressed).toBe(0);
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
