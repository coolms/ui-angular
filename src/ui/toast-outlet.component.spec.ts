import { vi } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ToastOutletComponent } from './toast-outlet.component';
import { ToastService } from './toast.service';

/**
 * The one toast stack as drawn: bottom right; an arrival with its kind's icon, its count and up to two actions; the
 * old single action still drawn; the body opens what the toast announces; a ringing call drawn as urgent and announced
 * as an alert; hovering stops the clock.
 */
describe('ToastOutletComponent -- what was done and what arrived, drawn alike', () => {
    let fixture: ComponentFixture<ToastOutletComponent>;
    let toasts: ToastService;

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [ToastOutletComponent] });
        toasts = TestBed.inject(ToastService);
        fixture = TestBed.createComponent(ToastOutletComponent);
        fixture.detectChanges();
    });

    afterEach(() => {
        for (const t of toasts.toasts()) {
            toasts.dismiss(t.id);
        }
    });

    function host(): HTMLElement {
        fixture.detectChanges();
        return fixture.nativeElement as HTMLElement;
    }

    /** How far above the lower edge the stack stands in a window of that width: drawn in a frame with the same styles. */
    function bottomAt(width: number): string {
        const stack = host().querySelector('.cms-toast-container') as HTMLElement;
        const frame = document.body.appendChild(document.createElement('iframe'));
        frame.style.border = '0';
        frame.style.width = `${width}px`;
        const inner = frame.contentDocument as Document;
        inner.head.append(...Array.from(document.querySelectorAll('style'), style => inner.importNode(style, true)));
        const drawn = inner.body.appendChild(inner.importNode(stack, true));
        const bottom = (frame.contentWindow as Window).getComputedStyle(drawn).bottom;
        frame.remove();

        return bottom;
    }

    it('sits at the bottom right', () => {
        const style = getComputedStyle(host().querySelector('.cms-toast-container') as HTMLElement);

        expect(style.position).toBe('fixed');
        expect(style.right).toBe('16px');
    });

    it('stands above the buttons at the foot of a page, higher where they may take three rows', () => {
        expect(bottomAt(600)).toBe('80px');
        expect(bottomAt(599)).toBe('152px');
    });

    it('an arrival: its kind\'s icon, its count, and two actions, the first the primary one', () => {
        const reply = vi.fn();
        toasts.show({
            type: 'info', kind: 'message', groupKey: 'chat:7', title: 'Anna', message: 'Are you there?', count: 3,
            actions: [{ label: 'Reply', run: reply }, { label: 'Mute', run: () => undefined }, { label: 'Third', run: () => undefined }],
        });
        const el = host().querySelector('[data-test="toast-message"]') as HTMLElement;

        expect(el.querySelector('.bi-chat-dots-fill')).not.toBeNull();
        expect(el.querySelector('[data-test="toast-count"]')?.textContent?.trim()).toBe('3');
        const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>('[data-test="toast-action"]'));
        expect(buttons.map(b => b.textContent?.trim()), 'a third action is not drawn').toEqual(['Reply', 'Mute']);
        expect(buttons[0].classList).toContain('cms-btn-primary');
        expect(buttons[1].classList).not.toContain('cms-btn-primary');

        buttons[0].click();
        expect(reply).toHaveBeenCalledTimes(1);
        expect(toasts.toasts()).toEqual([]);
    });

    it('the single action callers already pass is still drawn, and runs once', () => {
        const elevate = vi.fn();
        toasts.show({ type: 'warning', title: 'Not allowed', message: 'Elevate to do this', action: { label: 'Elevate', run: elevate } });
        const button = host().querySelector<HTMLButtonElement>('[data-test="toast-action"]') as HTMLButtonElement;

        expect(button.textContent?.trim()).toBe('Elevate');
        button.click();
        expect(elevate).toHaveBeenCalledTimes(1);
        expect(toasts.toasts()).toEqual([]);
    });

    it('clicking the body opens what the toast announces, and dismisses it', () => {
        const open = vi.fn();
        toasts.show({ type: 'info', kind: 'mail', title: 'New mail', message: 'Invoice 42', open });

        (host().querySelector('[data-test="toast-mail"]') as HTMLElement).click();
        expect(open).toHaveBeenCalledTimes(1);
        expect(toasts.toasts()).toEqual([]);
    });

    it('a ringing call is drawn as urgent and announced as an alert; a saved change is only a status', () => {
        toasts.show({ type: 'info', kind: 'ring', groupKey: 'call:9', persistent: true, title: 'Anna', message: 'is calling' });
        toasts.success('Saved');
        const ring = host().querySelector('[data-test="toast-ring"]') as HTMLElement;
        const saved = host().querySelector('[data-test="toast-success"]') as HTMLElement;

        expect(ring.classList).toContain('cms-toast--urgent');
        expect(ring.getAttribute('role')).toBe('alert');
        expect(ring.querySelector('.bi-telephone-inbound-fill')).not.toBeNull();
        expect(saved.classList).not.toContain('cms-toast--urgent');
        expect(saved.getAttribute('role')).toBe('status');
        expect(saved.querySelector('.bi-check-circle-fill')).not.toBeNull();
    });

    it('a toast with something to open opens by keyboard: its title and message are a button of their own', () => {
        const open = vi.fn();
        toasts.show({ type: 'info', kind: 'message', title: 'Anna', message: 'Are you there?', open });
        toasts.success('Saved');
        const button = host().querySelector('[data-test="toast-message"] [data-test="toast-open"]') as HTMLButtonElement;

        expect(button.tagName).toBe('BUTTON');
        expect(button.textContent).toContain('Anna');
        expect(button.textContent).toContain('Are you there?');
        expect(host().querySelector('[data-test="toast-success"] [data-test="toast-open"]'), 'nothing to open: no button')
            .toBeNull();
        button.focus();
        button.click();
        expect(open).toHaveBeenCalledTimes(1);
        expect(toasts.toasts().map(t => t.message)).toEqual(['Saved']);
    });

    it('the count is drawn without a title too', () => {
        toasts.show({ type: 'info', kind: 'mail', message: 'New mail', count: 2 });

        expect(host().querySelector('[data-test="toast-count"]')?.textContent?.trim()).toBe('2');
    });

    it('focus in a toast stops its clock; moving between its own buttons does not start it again', async () => {
        vi.useFakeTimers();
        toasts.show({
            type: 'info', kind: 'visitor', message: 'A visitor is waiting',
            actions: [{ label: 'Accept', run: () => undefined }, { label: 'Later', run: () => undefined }],
        });
        const el = host().querySelector('[data-test="toast-visitor"]') as HTMLElement;
        const [, later] = Array.from(el.querySelectorAll<HTMLButtonElement>('[data-test="toast-action"]'));

        el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(60000);
        expect(toasts.toasts().length).toBe(1);
        el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: later }));
        await vi.advanceTimersByTimeAsync(60000);
        expect(toasts.toasts().length, 'focus is still inside the toast').toBe(1);
        el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
        await vi.advanceTimersByTimeAsync(5000);
        expect(toasts.toasts().length).toBe(0);
    });

    it('hovered and focused: the clock waits until both have left', async () => {
        vi.useFakeTimers();
        toasts.show({ type: 'info', kind: 'task', message: 'A task for you' });
        const el = host().querySelector('[data-test="toast-task"]') as HTMLElement;

        el.dispatchEvent(new MouseEvent('mouseenter'));
        el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        el.dispatchEvent(new MouseEvent('mouseleave'));
        await vi.advanceTimersByTimeAsync(60000);
        expect(toasts.toasts().length, 'still focused').toBe(1);
        el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
        await vi.advanceTimersByTimeAsync(5000);
        expect(toasts.toasts().length).toBe(0);
    });

    it('hovering a toast stops its clock; leaving starts it again', async () => {
        vi.useFakeTimers();
        toasts.show({ type: 'info', kind: 'bell', message: 'Hovered' });
        const el = host().querySelector('[data-test="toast-bell"]') as HTMLElement;

        el.dispatchEvent(new MouseEvent('mouseenter'));
        await vi.advanceTimersByTimeAsync(60000);
        expect(toasts.toasts().length).toBe(1);
        el.dispatchEvent(new MouseEvent('mouseleave'));
        await vi.advanceTimersByTimeAsync(5000);
        expect(toasts.toasts().length).toBe(0);
    });
});
