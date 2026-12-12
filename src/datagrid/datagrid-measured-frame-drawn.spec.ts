import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { NgZone, provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgxsModule } from '@ngxs/store';
import { AppConfigState } from '@coolms/core-angular';
import { DataGridComponent } from './datagrid.component';
import type { DataGridData } from './datagrid.types';

/**
 * The table is held unseen for the one frame between its content-sized first draw and its measured layout. Ending
 * that hold must draw the table by itself, as the admin runs it: zone change detection, the config's answer arriving
 * in the zone, and no other event after it. The Centrifugo page's Namespaces (rows given by the page, the config the
 * last answer to arrive) stayed blank on first open until any click on the page.
 *
 * What is checked is the table as drawn, not the grid's state: the rows were there all along.
 */
describe('DataGridComponent -- the measured first frame is drawn by itself', () => {
    it('shows the table once its config has come, with no other event', async () => {
        TestBed.configureTestingModule({
            imports: [DataGridComponent, NgxsModule.forRoot([AppConfigState])],
            providers: [provideZoneChangeDetection(), provideHttpClient(), provideHttpClientTesting()],
        });
        const http = TestBed.inject(HttpTestingController);
        const zone = TestBed.inject(NgZone);
        const fixture = TestBed.createComponent(DataGridComponent);
        const rows: DataGridData = {
            items: [{ id: 'chat', name: 'chat' }, { id: 'presence', name: 'presence' }],
            totalItems: 2, page: 1, limit: 2, totalPages: 1, hasMore: false,
        };
        fixture.componentRef.setInput('gridId', 'centrifugo:namespaces');
        fixture.componentRef.setInput('configBaseUrl', '/api/v1/datagrids');
        fixture.componentRef.setInput('externalData', rows);
        fixture.autoDetectChanges();
        await fixture.whenStable();

        zone.run(() => {
            http.match(r => r.url.startsWith('/api/v1/datagrids/centrifugo')).forEach(r => r.flush({
                // A config as the server sends one: every field it always carries, the row actions none.
                id: 'centrifugo:namespaces', label: '', columns: [{ field: 'name', label: 'Name', type: 'text' }],
                rowActions: [], draggable: false, perPage: 25,
            }));
        });
        await fixture.whenStable();

        const table = (fixture.nativeElement as HTMLElement).querySelector('table');
        expect(table, 'the grid draws its table once the config has come').not.toBeNull();
        expect(table!.style.visibility, 'the measured frame is drawn without another event').not.toBe('hidden');
        const drawn = [...table!.querySelectorAll('tbody tr')].map(tr => tr.textContent ?? '');
        expect(drawn.some(t => t.includes('chat')) && drawn.some(t => t.includes('presence')), 'both rows drawn').toBe(true);
    });
});
