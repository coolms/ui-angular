import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { NgxsModule } from '@ngxs/store';
import { AppConfigState } from '@coolms/core-angular';
import { DataGridComponent } from './datagrid.component';
import type { DataGridConfig, DataGridData } from './datagrid.types';

/** The grid's definition read again (an elevation that changed, say) leaves the filter fields where they stand. */
describe('DataGridComponent: a filter field while the definition is read again', () => {
    let fixture: ComponentFixture<DataGridComponent>;
    let host: HTMLElement;

    const config = (): DataGridConfig => ({
        id: 'identity:users', label: '', draggable: false, perPage: 50, rowActions: [], loadingMode: 'all',
        columns: [
            { field: 'identifier', label: 'Identifier', type: 'text', filterable: true, filterOp: 'cn' },
            { field: 'name', label: 'Name', type: 'text' },
        ],
    } as unknown as DataGridConfig);

    beforeEach(() => {
        localStorage.clear();
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule, DataGridComponent, NgxsModule.forRoot([AppConfigState])],
        });
        fixture = TestBed.createComponent(DataGridComponent);
        host = fixture.nativeElement as HTMLElement;
        document.body.appendChild(host);
        fixture.componentRef.setInput('externalConfig', config());
        fixture.componentRef.setInput('externalData', { items: [], totalItems: 0, page: 1, limit: 50, totalPages: 1 } as DataGridData);
        fixture.detectChanges();
        fixture.detectChanges();
    });
    afterEach(() => { host.remove(); localStorage.clear(); });

    const field = (): HTMLInputElement => host.querySelector<HTMLInputElement>('input[placeholder="Filter Identifier"]')!;

    it('keeps the field, its words and the caret in it', () => {
        const before = field();
        before.focus();
        before.value = 'ada';
        before.dispatchEvent(new Event('input', { bubbles: true }));
        fixture.detectChanges();

        fixture.componentRef.setInput('externalConfig', config());
        fixture.detectChanges();
        fixture.detectChanges();

        expect(field()).toBe(before);
        expect(field().value).toBe('ada');
        expect(document.activeElement).toBe(before);
    });
});
