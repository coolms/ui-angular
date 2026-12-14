import { Directive, ElementRef, afterEveryRender, afterNextRender, inject, input } from '@angular/core';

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

    /** The text last fitted: a value set from code (a model bound later, a reset) fires no input event. */
    private fitted: string | null = null;

    constructor() {
        afterNextRender(() => this.fit());
        // After every render, a value that changed without an input event is fitted too.
        afterEveryRender(() => {
            if (this.element.value !== this.fitted) this.fit();
        });
    }

    /** The height of the text, within the limit. */
    fit(): void {
        const el = this.element;
        this.fitted = el.value;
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
