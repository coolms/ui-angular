import { DestroyRef, Directive, ElementRef, NgZone, inject } from '@angular/core';
import { CdkConnectedOverlay, CdkOverlayOrigin } from '@angular/cdk/overlay';

/**
 * An open floating element (a dropdown, a picker's results, a menu) stays with its field when the page moves the field
 * without a scroll: a banner that appears above it after the first pick, a hint that opens, a row that grows. The CDK
 * repositions on scroll and on a window resize only, so the list would stay where it opened and cover the field.
 * While the element is open, its field's place is read once a frame; when it moved, the element is placed again
 * (below the field, or above where there is no room). Nothing runs while it is closed.
 *
 * Put it beside cdkConnectedOverlay: `<ng-template cdkConnectedOverlay cmsFollowField ...>`.
 */
@Directive({
    selector: '[cdkConnectedOverlay][cmsFollowField]',
    standalone: true,
})
export class FollowFieldDirective {
    private readonly overlay = inject(CdkConnectedOverlay);
    private readonly zone = inject(NgZone);
    private frame = 0;
    private last = '';

    constructor() {
        const attached = this.overlay.attach.subscribe(() => this.start());
        const detached = this.overlay.detach.subscribe(() => this.stop());
        inject(DestroyRef).onDestroy(() => {
            attached.unsubscribe();
            detached.unsubscribe();
            this.stop();
        });
    }

    private field(): Element | null {
        const origin: unknown = this.overlay.origin;
        if (origin instanceof CdkOverlayOrigin) return origin.elementRef.nativeElement as Element;
        if (origin instanceof ElementRef) return origin.nativeElement as Element;
        if (origin instanceof Element) return origin;
        return null;
    }

    private place(el: Element): string {
        const r = el.getBoundingClientRect();
        return `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
    }

    private start(): void {
        this.stop();
        const el = this.field();
        if (el === null) return;
        this.last = this.place(el);
        this.zone.runOutsideAngular(() => {
            const tick = (): void => {
                const now = this.place(el);
                if (now !== this.last) {
                    this.last = now;
                    this.overlay.overlayRef?.updatePosition();
                }
                this.frame = requestAnimationFrame(tick);
            };
            this.frame = requestAnimationFrame(tick);
        });
    }

    private stop(): void {
        if (this.frame !== 0) cancelAnimationFrame(this.frame);
        this.frame = 0;
    }
}
