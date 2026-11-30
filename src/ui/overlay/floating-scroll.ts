import { Injectable, NgZone, inject, type Provider } from '@angular/core';
import { ScrollDispatcher } from '@angular/cdk/scrolling';
import { Observable, auditTime, merge } from 'rxjs';

/**
 * The CDK's scroll dispatcher, hearing a scroll in ANY box: the CDK hears only the document and the boxes marked
 * cdkScrollable, and the admin scrolls in its main area, in dialog bodies and in panes, none of them marked. An open
 * floating element (a dropdown, a picker's results, a menu) moves on what this hears, so it follows its field
 * whichever box scrolls under it, a new pane included, with nothing to mark.
 */
@Injectable()
export class FloatingScrollDispatcher extends ScrollDispatcher {
    private readonly zone = inject(NgZone);

    override scrolled(auditTimeInMs?: number): ReturnType<ScrollDispatcher['scrolled']> {
        const anyBox = new Observable<void>((observer) => this.zone.runOutsideAngular(() => {
            // Capture phase: a scroll inside an element does not bubble, so only a capturing listener hears it.
            const listener = (): void => observer.next();
            document.addEventListener('scroll', listener, { capture: true, passive: true });
            return () => document.removeEventListener('scroll', listener, { capture: true });
        }));
        const time = auditTimeInMs ?? 20;
        return merge(super.scrolled(auditTimeInMs), time > 0 ? anyBox.pipe(auditTime(time)) : anyBox);
    }
}

/** Floating elements follow their field whichever box scrolls: provide once in the application. */
export function provideFloatingScroll(): Provider[] {
    return [{ provide: ScrollDispatcher, useClass: FloatingScrollDispatcher }];
}
