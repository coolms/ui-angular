import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NgxsModule } from '@ngxs/store';
import { AppConfigState } from '@coolms/core-angular';
import { DataGridComponent } from './datagrid.component';
import type { DataGridConfig, DataGridData } from './datagrid.types';

/** A column's header starts where its cells' text starts, in every column. */
describe('DataGridComponent: headers line up with their columns', () => {
    const ITEMS = [{ id: '1', slug: 'coolms-landing', label: 'CoolMS', active: true }];

    function render(): HTMLElement {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule, DataGridComponent, NgxsModule.forRoot([AppConfigState])],
        });
        const fixture = TestBed.createComponent(DataGridComponent);
        const data: DataGridData = { items: ITEMS, totalItems: 1, page: 1, limit: 50, totalPages: 1, hasMore: false };
        fixture.componentRef.setInput('externalData', data);
        fixture.componentInstance.config.set({
            id: 'test:inset',
            label: '',
            columns: [
                { field: 'slug', label: 'Slug', type: 'text', sortable: true },
                { field: 'label', label: 'Label', type: 'text' },
                { field: 'active', label: 'Active', type: 'boolean' },
            ],
            draggable: false,
            perPage: 50,
            rowActions: [],
        } as unknown as DataGridConfig);
        fixture.componentInstance.visibleColumnFields.set(['slug', 'label', 'active']);
        fixture.detectChanges();
        const root: HTMLElement = fixture.nativeElement;
        document.body.appendChild(root);
        return root;
    }

    /** Where an element's content box starts, from the left of the page. */
    const contentLeft = (el: Element): number =>
        el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft) + parseFloat(getComputedStyle(el).borderLeftWidth);

    it('each header\'s text starts at its cells\' text', () => {
        const root = render();
        const heads = Array.from(root.querySelectorAll('thead tr:first-child th[data-field]'));
        const row = root.querySelector('tbody tr[data-row-id]');
        expect(heads.length).withContext('headers drawn').toBe(3);
        expect(row).withContext('a row drawn').not.toBeNull();
        for (const th of heads) {
            const column = Array.from(th.parentElement!.children).indexOf(th);
            const cell = row!.children[column];
            const head = th.querySelector('.cms-datagrid__head')!;
            expect(Math.abs(contentLeft(head) - contentLeft(cell)))
                .withContext((th as HTMLElement).dataset['field'] ?? '')
                .toBeLessThan(1);
        }
        root.remove();
    });
});
