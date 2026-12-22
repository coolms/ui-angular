import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NgxsModule } from '@ngxs/store';
import { AppConfigState } from '@coolms/core-angular';
import { DataGridComponent } from './datagrid.component';
import type { DataGridColumnDef, DataGridConfig, DataGridData } from './datagrid.types';

/**
 * Green means success and active only. A read-only boolean is a flag: a badge on its notable value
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
        expect(component.booleanIsState(system)).toBe(false);
        expect(component.booleanFlagShows(system, true)).toBe(true);
        expect(component.booleanFlagShows(system, false)).toBe(false);
        expect(component.booleanFlagLabel(system)).toBe('System');
        expect(component.booleanFlagClass(system)).toBe('cms-badge cms-badge--muted');
        expect(component.booleanFlagLabel(col('  '))).toBe('Yes');
    });

    it('a flag on false (Unverified) shows its own label in the warning tint on false only', () => {
        const verified = col('Verified', { flag: { when: false, label: 'Unverified', tone: 'warning' } });
        expect(component.booleanFlagShows(verified, false)).toBe(true);
        expect(component.booleanFlagShows(verified, true)).toBe(false);
        // A value the server does not know is no claim: neither flag shows on it.
        expect(component.booleanFlagShows(verified, null), 'null').toBe(false);
        expect(component.booleanFlagShows(verified, undefined), 'missing').toBe(false);
        expect(component.booleanFlagShows(col('System', { flag: {} }), null), 'a flag on true, null').toBe(false);
        expect(component.booleanFlagLabel(verified)).toBe('Unverified');
        expect(component.booleanFlagClass(verified)).toBe('cms-badge cms-badge--warning');
    });

    it('a tone other than warning stays neutral: no success, danger or info tint on a flag', () => {
        expect(component.booleanFlagClass(col('Draft', { flag: { tone: 'success' } }))).toBe('cms-badge cms-badge--muted');
    });

    it('the control: a column that declares options.state is a state, and only `true` counts', () => {
        expect(component.booleanIsState(col('Enabled', { state: true }))).toBe(true);
        expect(component.booleanIsState(col('Enabled', { state: 'yes' }))).toBe(false);
    });
});

/** A cell drawn as a link leads only where a link may lead (linkMayLead, @coolms/ui-client); any other shows its text. */
describe('DataGridComponent: a link cell', () => {
    const REFUSED = [
        'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'javascript:///%0aalert(1)', 'javascript://a:99999/%0aalert(1)',
        'vbscript:msgbox(1)', 'data:text/html,x', 'file:///etc/hosts', 'ms-word:ofe|u|https://example.test/a.docx',
    ];
    let host: HTMLElement;

    /** The cells of a grid with one link column, a row for each address, by the row's order. */
    function cells(addresses: readonly string[], options: Record<string, unknown> = {}): HTMLElement[] {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule, DataGridComponent, NgxsModule.forRoot([AppConfigState])],
        });
        const fixture = TestBed.createComponent(DataGridComponent);
        host = fixture.nativeElement as HTMLElement;
        document.body.appendChild(host);
        const items = addresses.map((source, i) => ({ id: `r${i}`, source }));
        fixture.componentRef.setInput('externalConfig', {
            id: 'test:links', label: '', draggable: false, perPage: 50, rowActions: [], loadingMode: 'all',
            columns: [{ field: 'source', label: 'Source', type: 'link', hideable: false, options }],
        } as unknown as DataGridConfig);
        fixture.componentRef.setInput('externalData', { items, totalItems: items.length, page: 1, limit: 50, totalPages: 1 } as DataGridData);
        fixture.detectChanges();
        fixture.detectChanges();
        fixture.detectChanges();

        return addresses.map((address) => {
            const cell = [...host.querySelectorAll<HTMLElement>('tbody td')].find((td) => td.textContent?.trim() === address);
            expect(cell, `the cell of ${address}`).toBeDefined();
            return cell!;
        });
    }

    afterEach(() => host.remove());

    it('is a link to a web, mail or phone address and to a page of the site', () => {
        const addresses = ['https://example.test/a', 'mailto:a@example.test', 'tel:+15550100', '/content/a'];
        expect(cells(addresses).map((cell) => cell.querySelector('a.dg-link')?.getAttribute('href'))).toEqual(addresses);
    });

    it('shows any other address as its text', () => {
        expect(cells(REFUSED).filter((cell) => cell.querySelector('a') !== null)).toEqual([]);
    });

    it('asks about the whole address, its prefix with it', () => {
        expect(cells(['alert(1)'], { hrefPrefix: 'javascript:' })[0].querySelector('a')).toBeNull();
        host.remove();
        TestBed.resetTestingModule();
        expect(cells(['l-1'], { hrefPrefix: '/leads/' })[0].querySelector('a')?.getAttribute('href')).toBe('/leads/l-1');
    });
});
