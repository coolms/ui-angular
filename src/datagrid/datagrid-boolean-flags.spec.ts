import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NgxsModule } from '@ngxs/store';
import { AppConfigState } from '@coolms/core-angular';
import { DataGridComponent } from './datagrid.component';
import type { DataGridColumnDef } from './datagrid.types';

/**
 * Green means success and active only (decided 2026-12-03). A read-only boolean is a flag: a badge on its notable value
 * (true by default; `options.flag.when: false` for Unverified) with the flag's label, neutral grey or the warning tint,
 * and nothing on the other value. Only a column that says it is an on/off state (`options.state: true`: Enabled,
 * Active, Visible) keeps green Yes and grey No.
 */
describe('DataGridComponent: a boolean column is a flag unless it is a state', () => {
    let component: DataGridComponent;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule, DataGridComponent, NgxsModule.forRoot([AppConfigState])],
        });
        component = TestBed.createComponent(DataGridComponent).componentInstance;
    });

    const col = (label: string, options?: Record<string, unknown>): DataGridColumnDef =>
        ({ field: 'f', label, type: 'boolean', ...(options === undefined ? {} : { options }) }) as unknown as DataGridColumnDef;

    it('a plain flag shows a grey badge named by its column on true, and nothing on false', () => {
        const system = col('System');
        expect(component.booleanIsState(system)).toBeFalse();
        expect(component.booleanFlagShows(system, true)).toBeTrue();
        expect(component.booleanFlagShows(system, false)).toBeFalse();
        expect(component.booleanFlagLabel(system)).toBe('System');
        expect(component.booleanFlagClass(system)).toBe('cms-badge cms-badge--muted');
        expect(component.booleanFlagLabel(col('  '))).toBe('Yes');
    });

    it('a flag on false (Unverified) shows its own label in the warning tint on false only', () => {
        const verified = col('Verified', { flag: { when: false, label: 'Unverified', tone: 'warning' } });
        expect(component.booleanFlagShows(verified, false)).toBeTrue();
        expect(component.booleanFlagShows(verified, true)).toBeFalse();
        // A value the server does not know is no claim: neither flag shows on it.
        expect(component.booleanFlagShows(verified, null)).withContext('null').toBeFalse();
        expect(component.booleanFlagShows(verified, undefined)).withContext('missing').toBeFalse();
        expect(component.booleanFlagShows(col('System', { flag: {} }), null)).withContext('a flag on true, null').toBeFalse();
        expect(component.booleanFlagLabel(verified)).toBe('Unverified');
        expect(component.booleanFlagClass(verified)).toBe('cms-badge cms-badge--warning');
    });

    it('a tone other than warning stays neutral: no success, danger or info tint on a flag', () => {
        expect(component.booleanFlagClass(col('Draft', { flag: { tone: 'success' } }))).toBe('cms-badge cms-badge--muted');
    });

    it('the control: a column that declares options.state is a state, and only `true` counts', () => {
        expect(component.booleanIsState(col('Enabled', { state: true }))).toBeTrue();
        expect(component.booleanIsState(col('Enabled', { state: 'yes' }))).toBeFalse();
    });
});
