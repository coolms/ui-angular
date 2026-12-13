import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NgxsModule } from '@ngxs/store';
import { AppConfigState } from '@coolms/core-angular';
import { DataGridComponent } from './datagrid.component';
import type { DataGridData } from './datagrid.types';

/**
 * A page that supplies its rows (`externalData`) and whose config base URL arrives after them -- the Centrifugo page's
 * Namespaces: the rows show on first open, not only after Refresh. The config fetch that starts once the
 * URL is known must not drop the rows the page already gave.
 */
describe('DataGridComponent -- rows the page gave before its config', () => {
    it('keeps them when the config is fetched later', () => {
        TestBed.configureTestingModule({
            imports: [DataGridComponent, NgxsModule.forRoot([AppConfigState])],
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        const http = TestBed.inject(HttpTestingController);
        const fixture = TestBed.createComponent(DataGridComponent);
        fixture.componentRef.setInput('gridId', 'centrifugo:namespaces');
        fixture.componentRef.setInput('configBaseUrl', '');
        const rows: DataGridData = {
            items: [{ id: 'chat', name: 'chat' }, { id: 'presence', name: 'presence' }],
            totalItems: 2, page: 1, limit: 2, totalPages: 1, hasMore: false,
        };
        fixture.componentRef.setInput('externalData', rows);
        fixture.detectChanges();

        fixture.componentRef.setInput('configBaseUrl', '/api/v1/datagrids');
        fixture.detectChanges();
        http.expectOne(r => decodeURIComponent(r.url) === '/api/v1/datagrids/centrifugo:namespaces').flush({
            id: 'centrifugo:namespaces', label: '', columns: [{ field: 'name', label: 'Name', type: 'text' }],
            draggable: false, perPage: 50, rowActions: [],
        });
        fixture.detectChanges();

        expect(fixture.componentInstance.rows().map(r => r['id'])).toEqual(['chat', 'presence']);
    });

    it('draws its loading state while the config is on its way, though the rows are there', () => {
        TestBed.configureTestingModule({
            imports: [DataGridComponent, NgxsModule.forRoot([AppConfigState])],
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        const http = TestBed.inject(HttpTestingController);
        const fixture = TestBed.createComponent(DataGridComponent);
        fixture.componentRef.setInput('gridId', 'centrifugo:namespaces');
        fixture.componentRef.setInput('configBaseUrl', '/api/v1/datagrids');
        fixture.componentRef.setInput('externalData', {
            items: [{ id: 'chat', name: 'chat' }], totalItems: 1, page: 1, limit: 1, totalPages: 1, hasMore: false,
        } satisfies DataGridData);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('app-loading'), 'the wait is drawn, not an empty card').not.toBeNull();

        http.expectOne(r => decodeURIComponent(r.url) === '/api/v1/datagrids/centrifugo:namespaces').flush({
            id: 'centrifugo:namespaces', label: '', columns: [{ field: 'name', label: 'Name', type: 'text' }],
            draggable: false, perPage: 50, rowActions: [],
        });
        fixture.detectChanges();
        expect(el.querySelector('app-loading'), 'gone once the config came').toBeNull();
        expect(fixture.componentInstance.rows().map(r => r['id'])).toEqual(['chat']);
    });
});
