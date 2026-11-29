import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EntitySearchService, type EntitySearchResult } from '@coolms/core-angular';
import { of } from 'rxjs';

import { CmsEntityPickerComponent } from './cms-entity-picker.component';

@Component({
    standalone: true,
    imports: [CmsEntityPickerComponent],
    template: `<cms-entity-picker entityType="person" [value]="value()" [labels]="labels()" unknownLabel="Someone chosen"
                                  (chosen)="chosen.push($event)" />`,
})
class HostComponent {
    readonly value = signal<string | null>(null);
    readonly labels = signal<Record<string, string>>({});
    readonly chosen: (readonly EntitySearchResult[])[] = [];
}

/** A chosen record is said by its name, never by its id: an id is not a name. */
describe('CmsEntityPickerComponent: what a chosen record reads as', () => {
    const shown = (f: { nativeElement: HTMLElement }) => (f.nativeElement.querySelector('.cms-entity-picker__single-label')?.textContent ?? '').trim();

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: EntitySearchService, useValue: { search: () => of([{ id: 'u-2', label: 'Grace Hopper' }]) } }],
        });
    });

    it('a chosen id given back with its label reads as that label', () => {
        const f = TestBed.createComponent(HostComponent);
        f.componentInstance.labels.set({ 'u-1': 'Ada Lovelace' });
        f.componentInstance.value.set('u-1');
        f.detectChanges();
        expect(shown(f)).toBe('Ada Lovelace');
    });

    it('a chosen id with no label known reads as the host\'s words, never the id', () => {
        const f = TestBed.createComponent(HostComponent);
        f.componentInstance.value.set('u-1');
        f.detectChanges();
        expect(shown(f)).toBe('Someone chosen');
        expect((f.nativeElement as HTMLElement).textContent).not.toContain('u-1');
    });

    it('labels given after the value still name a chosen id', () => {
        const f = TestBed.createComponent(HostComponent);
        f.componentInstance.value.set('u-1');
        f.detectChanges();
        expect(shown(f)).toBe('Someone chosen');
        f.componentInstance.labels.set({ 'u-1': 'Ada Lovelace' });
        f.detectChanges();
        expect(shown(f)).toBe('Ada Lovelace');
    });

    it('a choice says what was chosen, with its label, and a cleared one says nothing is', () => {
        const f = TestBed.createComponent(HostComponent);
        f.detectChanges();
        const picker = f.debugElement.children[0].componentInstance as unknown as {
            onSelectResult: (r: EntitySearchResult) => void;
            onRemoveSingle: () => void;
        };
        picker.onSelectResult({ id: 'u-2', label: 'Grace Hopper' });
        picker.onRemoveSingle();
        expect(f.componentInstance.chosen).toEqual([[{ id: 'u-2', label: 'Grace Hopper' }], []]);
    });

    it('floats its results above the page, never cut off by a clipping box, and opens above the field with no room below', async () => {
        // A dialog's body as it clips: a short box near the window's bottom edge, overflow hidden.
        @Component({
            standalone: true,
            imports: [CmsEntityPickerComponent],
            template: `<div class="clip" style="position: fixed; left: 20px; right: 20px; bottom: 10px; height: 60px; overflow: hidden">
                           <cms-entity-picker entityType="person" /></div>`,
        })
        class InDialog {}
        const f = TestBed.createComponent(InDialog);
        document.body.appendChild(f.nativeElement);
        f.detectChanges();
        const input = (f.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.cms-entity-picker__input')!;
        input.focus();
        input.value = 'Gra';
        input.dispatchEvent(new Event('input'));
        // The search reads the query on a change-detection pass, then waits out its debounce.
        f.detectChanges();
        await new Promise((r) => setTimeout(r, 350));
        f.detectChanges();
        await f.whenStable();
        f.detectChanges();
        const results = document.querySelector<HTMLElement>('.cms-entity-picker__results');
        expect(results).withContext('the results are drawn').not.toBeNull();
        const clip = (f.nativeElement as HTMLElement).querySelector('.clip')!;
        expect(clip.contains(results)).withContext('not inside the clipping box').toBeFalse();
        expect(results!.closest('.cdk-overlay-container')).withContext('in the overlay layer').not.toBeNull();
        const r = results!.getBoundingClientRect();
        const field = input.getBoundingClientRect();
        expect(r.bottom).withContext('above the field: there is no room below it').toBeLessThanOrEqual(field.top + 1);
        expect(r.top).withContext('whole in the window').toBeGreaterThanOrEqual(0);
        const wrap = (f.nativeElement as HTMLElement).querySelector<HTMLElement>('.cms-entity-picker__input-wrap')!;
        expect(Math.round(r.width)).withContext('as wide as the field').toBe(wrap.offsetWidth);
        (f.nativeElement as HTMLElement).remove();
    });

    it('Esc closes the results, and typing on brings them back', async () => {
        const f = TestBed.createComponent(HostComponent);
        document.body.appendChild(f.nativeElement);
        f.detectChanges();
        const input = (f.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.cms-entity-picker__input')!;
        const type = async (text: string) => {
            input.value = text;
            input.dispatchEvent(new Event('input'));
            f.detectChanges();
            await new Promise((r) => setTimeout(r, 350));
            f.detectChanges();
            await f.whenStable();
            f.detectChanges();
        };
        input.focus();
        await type('Gra');
        expect(document.querySelector('.cms-entity-picker__results')).withContext('open').not.toBeNull();
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
        f.detectChanges();
        expect(document.querySelector('.cms-entity-picker__results')).withContext('Esc closed them').toBeNull();
        await type('Grac');
        expect(document.querySelector('.cms-entity-picker__results')).withContext('typing on brings them back').not.toBeNull();
        (f.nativeElement as HTMLElement).remove();
    });
});
