import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CmsListBoxComponent, listMatches } from './cms-list-box.component';

/** A list in a dialog over eight rows gets a box of its own and a search; up to eight it is drawn as it is. */
describe('CmsListBoxComponent', () => {
    @Component({
        selector: 'spec-list-host',
        standalone: true,
        imports: [CmsListBoxComponent],
        template: `
            <cms-list-box [count]="names().length" [(query)]="find" label="Find a folder">
                @for (n of shown(); track n) { <div class="row" style="height:40px">{{ n }}</div> }
            </cms-list-box>`,
    })
    class SpecHost {
        readonly names = signal<string[]>([]);
        readonly find = signal('');
        readonly shown = computed(() => this.names().filter(n => listMatches(n, this.find())));
    }

    function mount(count: number) {
        const fixture = TestBed.createComponent(SpecHost);
        fixture.componentInstance.names.set(Array.from({ length: count }, (_, i) => `Folder ${i + 1}`));
        fixture.detectChanges();
        document.body.appendChild(fixture.nativeElement);

        return fixture;
    }

    const part = (root: HTMLElement, name: string) => root.querySelector(`[data-part="${name}"]`) as HTMLElement | null;

    it('up to eight rows, no search and no box: the list is as tall as its rows', () => {
        const root = mount(8).nativeElement as HTMLElement;
        expect(part(root, 'list-search')).toBeNull();
        expect(part(root, 'list-rows')!.getBoundingClientRect().height).toBe(8 * 40);
    });

    it('over eight, a box about eight rows high that scrolls, and a search that filters', () => {
        const fixture = mount(20);
        const root = fixture.nativeElement as HTMLElement;
        const rows = part(root, 'list-rows')!;
        expect(rows.getBoundingClientRect().height).toBeLessThanOrEqual(8.5 * 40 + 2);
        expect(rows.scrollHeight).toBeGreaterThan(rows.clientHeight);

        const search = part(root, 'list-search') as HTMLInputElement;
        expect(search.getAttribute('aria-label')).toBe('Find a folder');
        search.value = 'folder 1';
        search.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        // Folder 1 and Folder 10 to 19; the search stays while the person types, though fewer rows are shown.
        expect(root.querySelectorAll('.row').length).toBe(11);
        expect(part(root, 'list-search')).not.toBeNull();
    });

    it('matches a row whatever its case and accents', () => {
        expect(listMatches('Résumé drafts', 'resume')).toBe(true);
        expect(listMatches('Invoices', 'INV')).toBe(true);
        expect(listMatches('Invoices', '')).toBe(true);
        expect(listMatches('Invoices', 'zzz')).toBe(false);
    });
});
