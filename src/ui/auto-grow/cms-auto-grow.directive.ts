import { Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

/**
 * A textarea that starts at one line and grows with its text, up to `cmsAutoGrowMax` lines when given (then it
 * scrolls). It shrinks again as text is removed. The height follows every input, a value set from code included.
 */
@Directive({
    selector: 'textarea[cmsAutoGrow]',
    standalone: true,
    host: {
        rows: '1',
        '[style.overflow-y]': 'scrolls ? "auto" : "hidden"',
        '[style.resize]': '"none"',
        '(input)': 'fit()',
    },
})
export class CmsAutoGrowDirective {
    /** The most lines it grows to before scrolling; 0 grows without limit. */
    readonly cmsAutoGrowMax = input(0);

    protected scrolls = false;
    private readonly element = inject<ElementRef<HTMLTextAreaElement>>(ElementRef).nativeElement;

    constructor() {
        afterNextRender(() => this.fit());
        // A value set from code (a model bound later, a reset) fires no input event: follow it as well.
        const descriptor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
        if (descriptor?.set && descriptor.get) {
            const { get, set } = descriptor;
            Object.defineProperty(this.element, 'value', {
                configurable: true,
                get: () => get.call(this.element),
                set: (v: string) => {
                    set.call(this.element, v);
                    this.fit();
                },
            });
        }
    }

    /** The height of the text, within the limit. */
    fit(): void {
        const el = this.element;
        el.style.height = 'auto';
        const style = getComputedStyle(el);
        const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.4;
        const chrome = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
            + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
        const max = this.cmsAutoGrowMax() > 0 ? this.cmsAutoGrowMax() * line + chrome : Infinity;
        const wanted = el.scrollHeight + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
        this.scrolls = wanted > max;
        el.style.height = `${Math.min(wanted, max)}px`;
    }
}
