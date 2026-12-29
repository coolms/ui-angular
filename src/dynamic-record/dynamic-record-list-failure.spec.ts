import { Component, input, output, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { Dialog } from '@angular/cdk/dialog';
import { Store } from '@ngxs/store';
import { type Observable, of, Subject, throwError } from 'rxjs';
import { ElevationService, ErrorHandlerService } from '@coolms/core-angular';

import { DataGridComponent } from '../datagrid/datagrid.component';
import { type DataGridData } from '../datagrid/datagrid.types';
import { RUNTIME_TYPES_PORT } from '../schema/runtime-types.port';
import { ConfirmDialogService } from '../ui/confirm-dialog.service';
import { PageTitleService } from '../ui/page-title.service';
import { ToastService } from '../ui/toast.service';
import { DynamicRecordListComponent } from './dynamic-record-list.component';
import { type DynamicRecordListResult, DynamicRecordService } from './dynamic-record.service';

interface LoadMore { offset: number; sort: string | null; reset: boolean; columnFilters: ReadonlyArray<string> }

/** Stands where the grid does and says what it would draw: its rows, or that there are none. */
@Component({
    selector: 'coolms-datagrid',
    standalone: true,
    template: '{{ externalData().hasMore ? "reading" : externalData().items.length === 0 ? "Nothing here yet" : "rows" }}',
})
class GridStubComponent {
    readonly embedded = input<boolean>(false);
    readonly gridId = input<string>('');
    readonly configBaseUrl = input<string>('');
    readonly externalData = input.required<DataGridData>();
    readonly rowSelected = output<Record<string, unknown> | null>();
    readonly rowContextMenu = output<MouseEvent>();
    readonly backgroundContextMenu = output<MouseEvent>();
    readonly rowActionTriggered = output<{ action: string; row: Record<string, unknown> }>();
    readonly loadMore = output<LoadMore>();
    readonly configError = output<void>();
}

@Component({
    standalone: true,
    imports: [DynamicRecordListComponent],
    template: `<app-dynamic-record-list [typeAlias]="alias()" [embedded]="true" [revision]="revision()"
                   (totalChange)="said.push($event)" (loadFailed)="said.push('failed'); refusal = $event" />`,
})
class HostComponent {
    readonly alias = signal('contract');
    readonly revision = signal(0);
    readonly said: (number | string)[] = [];
    refusal: unknown = null;
}

/**
 * A list whose records could not be read says so, and offers the way on: Elevate where the refusal is for want of
 * elevation, Try again for a failure. It never draws the empty grid, which would say that there are no records.
 */
describe('DynamicRecordListComponent -- records that could not be read', () => {
    const first: LoadMore = { offset: 0, sort: null, reset: false, columnFilters: [] };
    const page = (n: number, total = n): DynamicRecordListResult => ({
        items: Array.from({ length: n }, (_, i) => ({ id: `r${i}` })) as unknown as DynamicRecordListResult['items'],
        total,
    });

    let answers: (() => Observable<DynamicRecordListResult>)[];
    let asked: string[];
    let toasts: string[];
    let fixture: ComponentFixture<HostComponent>;

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const grid = (): HTMLElement => host().querySelector<HTMLElement>('coolms-datagrid')!;
    const state = (): HTMLElement | null => host().querySelector<HTMLElement>('.cms-state');
    const press = (test: string): void => {
        host().querySelector<HTMLButtonElement>(`[data-test="${test}"]`)!.click();
        fixture.detectChanges();
    };
    const emit = (event: LoadMore): void => {
        const stub = fixture.debugElement.query(d => d.componentInstance instanceof GridStubComponent);
        (stub.componentInstance as GridStubComponent).loadMore.emit(event);
        fixture.detectChanges();
    };

    beforeEach(() => {
        asked = [];
        toasts = [];
        const manifest = { dataGrid: { configBase: '/api/v1/datagrids' } };
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [
                provideRouter([]),
                { provide: Store, useValue: { selectSnapshot: () => manifest } },
                { provide: RUNTIME_TYPES_PORT, useValue: { listRuntimeTypes: () => of([]) } },
                { provide: Dialog, useValue: {} },
                { provide: ConfirmDialogService, useValue: {} },
                { provide: PageTitleService, useValue: { set: (): void => {} } },
                { provide: ToastService, useValue: { error: (m: string) => toasts.push(m), success: (): void => {} } },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: ElevationService, useValue: { elevated: () => false, available: true } },
                {
                    provide: DynamicRecordService,
                    useValue: {
                        listRecords: (alias: string) => answers[Math.min(asked.push(alias) - 1, answers.length - 1)](),
                    },
                },
            ],
        });
        TestBed.overrideComponent(DynamicRecordListComponent, {
            remove: { imports: [DataGridComponent] },
            add: { imports: [GridStubComponent] },
        });
        fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
    });

    it('a failed read shows that it failed, not an empty list, and Try again reads once more', () => {
        const second = new Subject<DynamicRecordListResult>();
        answers = [() => throwError(() => new HttpErrorResponse({ status: 500 })), () => second];
        emit(first);

        expect(state()?.textContent).toContain('The records could not be loaded');
        expect(grid().hidden, 'the empty grid is not drawn').toBe(true);
        expect(fixture.componentInstance.said, 'the host is told').toEqual(['failed']);
        expect((fixture.componentInstance.refusal as HttpErrorResponse).status, 'and why').toBe(500);
        expect(toasts, 'the message stands on the page, not in a toast').toEqual([]);

        press('state-action');
        expect(asked.length).toBe(2);
        expect(state()?.dataset['kind'], 'while it is read again').toBe('loading');

        second.next(page(5));
        fixture.detectChanges();
        expect(state()).toBeNull();
        expect(grid().hidden).toBe(false);
        expect(grid().textContent).toContain('rows');
        expect(fixture.componentInstance.said).toEqual(['failed', 5]);
    });

    it('a refusal for want of elevation offers Elevate', () => {
        const refusal = new HttpErrorResponse({
            status: 403,
            headers: new HttpHeaders({ 'X-Elevation-Required': 'dynamic_entity.records_access' }),
            error: { type: '/errors/elevation-required' },
        });
        answers = [() => throwError(() => refusal)];
        emit(first);

        expect(state()?.dataset['kind']).toBe('elevation-required');
        expect(host().querySelector('[data-test="elevate"]')).not.toBeNull();
        expect(host().querySelector('[data-test="state-action"]')).toBeNull();
        expect(state()?.textContent).toContain('elevated session');
    });

    it('a list with no records still says so, after a good answer', () => {
        answers = [() => of(page(0))];
        emit(first);

        expect(state()).toBeNull();
        expect(grid().hidden).toBe(false);
        expect(grid().textContent).toContain('Nothing here yet');
        expect(fixture.componentInstance.said).toEqual([0]);
    });

    it('a further page that fails leaves the rows already read', () => {
        answers = [() => of(page(50, 80)), () => throwError(() => new HttpErrorResponse({ status: 500 }))];
        emit(first);
        emit({ ...first, offset: 50 });

        expect(state()).toBeNull();
        expect(grid().hidden).toBe(false);
        expect(grid().textContent).toContain('rows');
        expect(toasts).toEqual(['The records could not be loaded']);
    });

    it('another type starts without the failure of the last, and a late answer of the last is not taken', () => {
        const late = new Subject<DynamicRecordListResult>();
        answers = [() => late, () => throwError(() => new HttpErrorResponse({ status: 500 })), () => of(page(2))];
        emit(first);
        fixture.componentInstance.alias.set('invoice');
        fixture.detectChanges();
        late.next(page(5));
        fixture.detectChanges();
        expect(fixture.componentInstance.said, 'the late answer of the first type').toEqual([]);

        emit(first);
        expect(state()).not.toBeNull();
        fixture.componentInstance.alias.set('order');
        fixture.detectChanges();
        expect(state(), 'the third type has not failed').toBeNull();
        emit(first);
        expect(asked).toEqual(['contract', 'invoice', 'order']);
        expect(fixture.componentInstance.said).toEqual(['failed', 2]);
    });

    it('reads again when the host says a record changed, and not before', () => {
        answers = [() => of(page(1)), () => of(page(2))];
        emit(first);
        expect(asked.length).toBe(1);

        fixture.componentInstance.revision.set(1);
        fixture.detectChanges();
        expect(asked.length).toBe(2);
        expect(fixture.componentInstance.said).toEqual([1, 2]);
    });
});
