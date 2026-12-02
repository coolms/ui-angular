import { DOCUMENT } from '@angular/common';
import { Overlay, type OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { type ComponentRef, DestroyRef, Directive, ElementRef, Renderer2, effect, inject, input } from '@angular/core';
import { DisabledReasonTipComponent } from './disabled-reason-tip.component';

let reasons = 0;

/**
 * An action that is off for a reason, the kit's way: `aria-disabled` rather than `disabled`, so it stays focusable and
 * its reason reaches the keyboard and a screen reader. The reason is the element's description (aria-describedby, a
 * hidden text inside it) and a tip drawn in the overlay layer on hover, on keyboard focus and on a press, below the
 * action or above it when there is no room; Escape or leaving hides it. The host's own static title is set aside while
 * the action is off and comes back once it is on (do not bind [title] on the same host: the two would overwrite each
 * other). Pressed while off, it does nothing: the click is stopped before the host's own handler runs. With no reason
 * it is an ordinary control; an action off with nothing to say (busy, say) stays plainly `disabled`.
 *
 *     <button class="cms-btn" [cmsDisabledReason]="waitReason()" (click)="publish()">Publish</button>
 */
@Directive({
    selector: '[cmsDisabledReason]',
    standalone: true,
    host: {
        '[attr.aria-disabled]': 'cmsDisabledReason() ? "true" : null',
        '[attr.aria-describedby]': 'cmsDisabledReason() ? reasonId : null',
        '[class.cms-off-with-reason]': '!!cmsDisabledReason()',
    },
})
export class DisabledReasonDirective {
    /** Why the action is off; null, undefined or empty when it is on. */
    readonly cmsDisabledReason = input<string | null | undefined>(null);

    protected readonly reasonId = `cms-off-reason-${++reasons}`;
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly renderer = inject(Renderer2);
    private readonly overlay = inject(Overlay);
    private readonly description: HTMLElement;
    private tipRef: OverlayRef | null = null;
    private tip: ComponentRef<DisabledReasonTipComponent> | null = null;
    private readonly document = inject(DOCUMENT);
    /** Escape hides the tip wherever the focus is: a tip shown by hover can be put away without moving the pointer. */
    private readonly onEscape = (event: KeyboardEvent): void => {
        if (event.key === 'Escape') this.hideTip();
    };

    constructor() {
        const element = this.host.nativeElement;
        const ownTitle = element.getAttribute('title');
        this.description = this.renderer.createElement('span') as HTMLElement;
        this.renderer.setAttribute(this.description, 'id', this.reasonId);
        this.renderer.setAttribute(this.description, 'hidden', '');
        this.renderer.appendChild(element, this.description);

        // A press while off does nothing but show why: stopped in the capture phase, ahead of the host's own handlers.
        const stop = (event: Event): void => {
            if (!this.cmsDisabledReason()) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            this.showTip();
        };
        const onFocus = (): void => { if (element.matches(':focus-visible')) this.showTip(); };
        const onEnter = (): void => this.showTip();
        const onLeave = (): void => this.hideTip();
        const listeners: [string, EventListener, boolean][] = [
            ['click', stop, true], ['focus', onFocus, false], ['mouseenter', onEnter, false],
            ['mouseleave', onLeave, false], ['blur', onLeave, false],
        ];
        for (const [type, listener, capture] of listeners) element.addEventListener(type, listener, capture);
        inject(DestroyRef).onDestroy(() => {
            for (const [type, listener, capture] of listeners) element.removeEventListener(type, listener, capture);
            this.document.removeEventListener('keydown', this.onEscape, true);
            this.tipRef?.dispose();
            this.tipRef = null;
        });

        effect(() => {
            const reason = this.cmsDisabledReason() || '';
            this.description.textContent = reason;
            // Off, the drawn tip says why, so the browser's own tooltip is set aside; on, the host's own title again.
            if (reason) this.renderer.removeAttribute(element, 'title');
            else if (ownTitle !== null) this.renderer.setAttribute(element, 'title', ownTitle);
            else this.renderer.removeAttribute(element, 'title');
            if (!reason) this.hideTip();
            else if (this.tipRef?.hasAttached()) this.showTip();
        });
    }

    private showTip(): void {
        const reason = this.cmsDisabledReason();
        if (!reason) return;
        if (!this.tipRef) {
            this.tipRef = this.overlay.create({
                positionStrategy: this.overlay.position().flexibleConnectedTo(this.host).withPush(true).withPositions([
                    { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 4 },
                    { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -4 },
                ]),
                scrollStrategy: this.overlay.scrollStrategies.reposition(),
                panelClass: 'cms-disabled-reason-tip-pane',
            });
        }
        if (!this.tipRef.hasAttached()) {
            this.tip = this.tipRef.attach(new ComponentPortal(DisabledReasonTipComponent));
            this.document.addEventListener('keydown', this.onEscape, true);
        }
        this.tip?.instance.text.set(reason);
        this.tip?.changeDetectorRef.detectChanges();
        this.tipRef.updatePosition();
    }

    private hideTip(): void {
        this.document.removeEventListener('keydown', this.onEscape, true);
        if (this.tipRef?.hasAttached()) this.tipRef.detach();
        this.tip = null;
    }
}
