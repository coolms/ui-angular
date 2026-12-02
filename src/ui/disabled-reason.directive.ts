import { DestroyRef, Directive, ElementRef, Renderer2, effect, inject, input } from '@angular/core';

let reasons = 0;

/**
 * An action that is off for a reason, the kit's way: `aria-disabled` rather than `disabled`, so it stays focusable and
 * its reason reaches the keyboard and a screen reader -- the reason is the element's description (aria-describedby,
 * a hidden text inside it) and its tooltip, the host's own static title coming back once the action is on (do not
 * bind [title] on the same host: the two would overwrite each other). Pressed while off, it does
 * nothing: the click is stopped before the host's own handler runs. With no reason it is an ordinary control; an
 * action off with nothing to say (busy, say) stays plainly `disabled`.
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
    private readonly description: HTMLElement;

    constructor() {
        const element = this.host.nativeElement;
        const ownTitle = element.getAttribute('title');
        this.description = this.renderer.createElement('span') as HTMLElement;
        this.renderer.setAttribute(this.description, 'id', this.reasonId);
        this.renderer.setAttribute(this.description, 'hidden', '');
        this.renderer.appendChild(element, this.description);

        // A press while off does nothing: stopped in the capture phase, ahead of the host's own handlers.
        const stop = (event: Event): void => {
            if (!this.cmsDisabledReason()) return;
            event.preventDefault();
            event.stopImmediatePropagation();
        };
        element.addEventListener('click', stop, true);
        inject(DestroyRef).onDestroy(() => element.removeEventListener('click', stop, true));

        effect(() => {
            const reason = this.cmsDisabledReason() || '';
            this.description.textContent = reason;
            // Off, the reason is the tooltip; on, the host's own title again (or none).
            if (reason) this.renderer.setAttribute(element, 'title', reason);
            else if (ownTitle !== null) this.renderer.setAttribute(element, 'title', ownTitle);
            else this.renderer.removeAttribute(element, 'title');
        });
    }
}
