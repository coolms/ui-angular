import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NgxsModule } from '@ngxs/store';
import { AppConfigState } from '@coolms/core-angular';
import { DataGridComponent } from './datagrid.component';
import type { DataGridColumnDef } from './datagrid.types';

/**
 * A date or a time in a list is drawn whole (decided 2026-12-03): "2026-07-30 …" says nothing. Its cell does not
 * truncate, so its column takes the date's width; a column that says `truncate` itself still wins.
 */
describe('DataGridComponent: dates are never cut', () => {
    let component: DataGridComponent;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule, DataGridComponent, NgxsModule.forRoot([AppConfigState])],
        });
        component = TestBed.createComponent(DataGridComponent).componentInstance;
    });

    const col = (type: string, truncate?: boolean): DataGridColumnDef =>
        ({ field: 'f', label: 'F', type, ...(truncate === undefined ? {} : { truncate }) }) as unknown as DataGridColumnDef;

    it('a date, a datetime and a time cell do not truncate', () => {
        expect(component.cellTruncates(col('date'))).toBe(false);
        expect(component.cellTruncates(col('datetime'))).toBe(false);
        expect(component.cellTruncates(col('time'))).toBe(false);
    });

    it('a badge, a choice and a flag are drawn whole too: a word cut says nothing ("CHANGE…")', () => {
        expect(component.cellTruncates(col('badge'))).toBe(false);
        expect(component.cellTruncates(col('enum'))).toBe(false);
        expect(component.cellTruncates(col('boolean'))).toBe(false);
    });

    it('the control: a text cell still truncates, and a date column that asks to truncate does', () => {
        expect(component.cellTruncates(col('text'))).toBe(true);
        expect(component.cellTruncates(col('datetime', true))).toBe(true);
    });
});
