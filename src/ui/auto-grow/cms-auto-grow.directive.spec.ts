import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { CmsAutoGrowDirective } from './cms-auto-grow.directive';

@Component({
    standalone: true,
    imports: [CmsAutoGrowDirective],
    template: `<textarea cmsAutoGrow [cmsAutoGrowMax]="max()" style="width: 200px; line-height: 20px; font-size: 14px; padding: 4px; border: 1px solid; box-sizing: border-box"></textarea>`,
})
class HostComponent {
    readonly max = signal(0);
}

/** A textarea that starts at one line, grows with its text and shrinks back, and scrolls past its limit. */
describe('CmsAutoGrowDirective', () => {
    let fixture: ComponentFixture<HostComponent>;
    const area = (): HTMLTextAreaElement => (fixture.nativeElement as HTMLElement).querySelector('textarea')!;
    const type = (text: string): number => {
        area().value = text;
        area().dispatchEvent(new Event('input'));
        return area().getBoundingClientRect().height;
    };

    beforeEach(async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        fixture = TestBed.createComponent(HostComponent);
        document.body.appendChild(fixture.nativeElement);
        fixture.detectChanges();
        await fixture.whenStable();
    });
    afterEach(() => fixture.nativeElement.remove());

    it('starts at one line', () => {
        expect(area().getAttribute('rows')).toBe('1');
        expect(type('one')).toBeLessThan(35);
    });

    it('grows with its text and shrinks back when text is removed', () => {
        const one = type('one');
        const four = type('one\ntwo\nthree\nfour');
        expect(four).toBeGreaterThan(one + 50);
        expect(type('one')).toBe(one);
    });

    it('follows a value set from code', () => {
        const one = type('one');
        area().value = 'a\nb\nc';
        fixture.detectChanges();
        expect(area().getBoundingClientRect().height).toBeGreaterThan(one + 30);
    });

    it('stops at its limit and scrolls', () => {
        fixture.componentInstance.max.set(2);
        fixture.detectChanges();
        const two = type('a\nb');
        expect(type('a\nb\nc\nd\ne')).toBe(two);
        fixture.detectChanges();
        expect(area().style.overflowY).toBe('auto');
    });
});
