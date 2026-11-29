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
});
