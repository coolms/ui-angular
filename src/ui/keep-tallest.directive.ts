import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/**
 * Keeps an element at the tallest height it has had: a panel that grows later grows it, one that gets shorter never
 * shrinks it. A tabbed dialog uses it so that it does not change height while it is open.
 */
@Directive({
    selector: '[cmsKeepTallest]',
    standalone: true,
    host: { style: 'box-sizing: border-box' },
})
export class KeepTallestDirective {
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private tallest = 0;

    constructor() {
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            if (typeof ResizeObserver === 'undefined') return;
            const element = this.host.nativeElement;
            const observer = new ResizeObserver(() => this.hold(element));
            observer.observe(element);
            this.hold(element);
            destroyRef.onDestroy(() => observer.disconnect());
        });
    }

    private hold(element: HTMLElement): void {
        const height = element.getBoundingClientRect().height;
        if (height > this.tallest) {
            this.tallest = height;
            element.style.minHeight = `${height}px`;
        }
    }
}
