import { vi } from 'vitest';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { NgxsModule } from '@ngxs/store';
import { AppConfigState, UserPreferencesService } from '@coolms/core-angular';
import { DataGridComponent } from './datagrid.component';
import type { DataGridConfig, DataGridData } from './datagrid.types';

/**
 * Drawn in a 1440px window (decided 2026-12-03): the columns share the grid's width, so the table is as wide as its
 * area and nothing scrolls sideways; dragging a border trades width with the next column only and stops at its
 * minimum; the chooser cell stays at the header's right end.
 */
describe('DataGridComponent: the columns share the grid\'s width', () => {
    let fixture: ComponentFixture<DataGridComponent>;
    let host: HTMLElement;

    const CONFIG = {
        id: 'identity:groups', label: '', draggable: false, perPage: 50, rowActions: [], loadingMode: 'all',
        columns: [
            { field: 'label', label: 'Name', type: 'text', sortable: true, hideable: false },
            { field: 'name', label: 'Key', type: 'text', sortable: true, hideable: true },
            { field: 'memberCount', label: 'Members', type: 'number', sortable: true, hideable: true },
            { field: 'isSystem', label: 'System', type: 'boolean', hideable: true },
            { field: 'createdAt', label: 'Created', type: 'datetime', sortable: true, hideable: true, defaultVisible: false },
        ],
    } as unknown as DataGridConfig;
    const ROWS = Array.from({ length: 8 }, (_, i) => ({
        id: `g${i}`, label: `A rather long group name number ${i} for the width`, name: `group_key_${i}_long_enough`,
        memberCount: i, isSystem: i % 2 === 0, createdAt: '2026-12-30T23:59:59Z',
    }));

    beforeEach(() => {
        localStorage.clear();
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule, DataGridComponent, NgxsModule.forRoot([AppConfigState])],
        });
        draw();
    });

    /** Draws the Groups grid in a 1440px window, as a page does: config, rows, then its renders. */
    function draw(): void {
        fixture = TestBed.createComponent(DataGridComponent);
        host = fixture.nativeElement as HTMLElement;
        host.style.display = 'flex';
        host.style.flexDirection = 'column';
        host.style.width = '1440px';
        host.style.height = '600px';
        document.body.appendChild(host);
        fixture.componentRef.setInput('externalConfig', CONFIG);
        fixture.componentRef.setInput('externalData', { items: ROWS, totalItems: ROWS.length, page: 1, limit: 50, totalPages: 1 } as DataGridData);
        fixture.detectChanges();
        fixture.detectChanges();
        fixture.detectChanges();
    }

    afterEach(() => { host.remove(); localStorage.clear(); });

    const scroller = (): HTMLElement => host.querySelector<HTMLElement>('[style*="overflow:auto"], [style*="overflow: auto"]')!;
    const th = (field: string): HTMLElement => host.querySelector<HTMLElement>(`thead tr:first-child th[data-field="${field}"]`)!;
    const width = (field: string): number => Math.round(th(field).getBoundingClientRect().width);
    const total = (): number => ['label', 'name', 'memberCount', 'isSystem'].reduce((s, f) => s + width(f), 0);

    function drag(field: string, dx: number): void {
        const handle = th(field).querySelector<HTMLElement>('.col-resize-handle')!;
        const x = handle.getBoundingClientRect().left + 2;
        handle.dispatchEvent(new MouseEvent('mousedown', { clientX: x, bubbles: true, cancelable: true }));
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: x + dx, bubbles: true }));
        document.dispatchEvent(new MouseEvent('mouseup', { clientX: x + dx, bubbles: true }));
        fixture.detectChanges();
    }

    it('has no horizontal scrollbar at 1440 with the default columns', () => {
        expect(scroller().scrollWidth).toBeLessThanOrEqual(scroller().clientWidth);
    });

    it('a dragged border grows the left column as the right one shrinks; the table\'s width is unchanged', () => {
        const before = { total: total(), name: width('name'), members: width('memberCount'), label: width('label'), system: width('isSystem') };
        drag('name', 60);

        expect(Math.abs(total() - before.total)).toBeLessThanOrEqual(1);
        expect(width('name')).toBeGreaterThan(before.name + 50);
        expect(width('memberCount')).toBeLessThan(before.members - 50);
        expect(Math.abs(width('label') - before.label)).toBeLessThanOrEqual(1);
        expect(Math.abs(width('isSystem') - before.system)).toBeLessThanOrEqual(1);
        expect(scroller().scrollWidth).toBeLessThanOrEqual(scroller().clientWidth);
    });

    it('the drag stops when the right column reaches its minimum, and nothing scrolls', () => {
        const before = total();
        drag('name', 5000);
        const members = width('memberCount');
        drag('name', 200);

        expect(width('memberCount')).toBe(members);
        expect(members).toBeGreaterThanOrEqual(60);
        expect(Math.abs(total() - before)).toBeLessThanOrEqual(1);
        expect(scroller().scrollWidth).toBeLessThanOrEqual(scroller().clientWidth);
    });

    it('a date column shown from the chooser after the first render has its minimum: a drag stops at the whole date, as if shown from the start', () => {
        const fields = ['label', 'name', 'createdAt', 'memberCount', 'isSystem'];
        fixture.componentInstance.onColumnsChange(fields);
        fixture.detectChanges();
        fixture.detectChanges();
        drag('name', 5000);
        const viaChooser = width('createdAt');

        // The same columns visible from the first render: the minimum measured then is the one to match.
        host.remove();
        localStorage.clear();
        TestBed.inject(UserPreferencesService).setColumns('identity:groups', fields);
        draw();
        drag('name', 5000);
        const fromStart = width('createdAt');

        expect(fromStart).toBeGreaterThan(100);
        expect(Math.abs(viaChooser - fromStart)).toBeLessThanOrEqual(1);
    });

    it('kept shares that miss a visible column keep their proportions; the new column takes their average', () => {
        host.remove();
        localStorage.clear();
        TestBed.inject(UserPreferencesService).setColumnFractions('identity:groups', { label: 0.5, name: 0.3, memberCount: 0.2 });
        draw();

        expect(Math.abs(width('label') / width('name') - 0.5 / 0.3)).toBeLessThan(0.03);
        expect(Math.abs(width('name') / width('memberCount') - 0.3 / 0.2)).toBeLessThan(0.03);
        expect(Math.abs(width('isSystem') / width('label') - (1 / 3) / 0.5)).toBeLessThan(0.03);
    });

    it('the list scrolls no wider than it shows, after load and after a drag, with the chooser button at its themed size', () => {
        // The admin theme draws the chooser's button 34px wide (cms-btn-sm); unthemed it is narrower and hides an overflow.
        const style = document.createElement('style');
        style.textContent = 'coolms-column-chooser button { width: 34px; min-width: 34px; height: 30px; padding: 0; }';
        document.head.appendChild(style);
        try {
            host.remove();
            draw();
            // The cause, measured where it lies: the chooser's cell keeps its width in the table's fixed layout, so its
            // button must fit inside it, or it reaches past the table's (and the scroll area's) right edge.
            const fits = (): void => {
                const cell = host.querySelector<HTMLElement>('th.col-chooser-th')!.getBoundingClientRect();
                const button = host.querySelector<HTMLElement>('coolms-column-chooser button')!.getBoundingClientRect();
                expect(button.width, 'the themed button').toBe(34);
                expect(button.left).toBeGreaterThanOrEqual(cell.left - 0.5);
                expect(button.right, 'the chooser button stays inside its cell').toBeLessThanOrEqual(cell.right + 0.5);
            };
            fits();
            expect(scroller().scrollWidth).toBeLessThanOrEqual(scroller().clientWidth);
            drag('name', 120);
            fits();
            expect(scroller().scrollWidth).toBeLessThanOrEqual(scroller().clientWidth);
        } finally {
            style.remove();
        }
    });

    it('is never wider than its area by a part of a pixel: a scaled display gives the area a width that is not whole', async () => {
        for (const width of ['1440.3px', '1440.5px', '1440.7px', '1439.6px']) {
            host.style.width = width;
            for (let i = 0; i < 3; i++) {
                fixture.detectChanges();
                await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
            }
            const table = host.querySelector<HTMLElement>('table')!.getBoundingClientRect().width;
            const inner = scroller().querySelector<HTMLElement>('.datagrid-spacer')!.getBoundingClientRect().width;
            // Both unrounded: scrollWidth and clientWidth are rounded, and equal where the browser draws a scrollbar.
            expect(table, width).toBeLessThanOrEqual(inner);
            expect(table, width + ': and fills it').toBeGreaterThan(inner - 1);
        }
    });

    it('a cell that comes or goes after the first render (the actions column, on a device that turns to touch) takes its room from the columns', async () => {
        fixture.destroy();
        host.remove();
        fixture = TestBed.createComponent(DataGridComponent);
        host = fixture.nativeElement as HTMLElement;
        host.style.cssText = 'display: flex; flex-direction: column; width: 1440px; height: 600px';
        document.body.appendChild(host);
        const action = { id: 'edit', label: 'Edit', icon: 'pencil' };
        fixture.componentRef.setInput('externalConfig', { ...CONFIG, rowActions: [action], showActionColumn: false } as unknown as DataGridConfig);
        fixture.componentRef.setInput('externalData', { items: ROWS, totalItems: ROWS.length, page: 1, limit: 50, totalPages: 1 } as DataGridData);
        const settled = async (): Promise<void> => {
            for (let i = 0; i < 3; i++) {
                fixture.detectChanges();
                await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
            }
        };
        // The device is the spec's to say, not the test browser's: a headless one may have no hover itself.
        const device = document.createElement('style');
        const turnTo = (display: 'none' | 'table-cell'): void => {
            device.textContent = `table.table .action-col-hidden.action-col-hidden.action-col-hidden { display: ${display} !important; }`;
        };
        turnTo('none');
        document.head.appendChild(device);
        await settled();
        const actions = host.querySelector<HTMLElement>('thead tr:first-child th.action-col-hidden')!;
        expect(actions.getBoundingClientRect().width, 'hidden for a mouse').toBe(0);
        const before = total();

        turnTo('table-cell');
        await settled();
        expect(actions.getBoundingClientRect().width, 'shown for touch').toBeGreaterThan(100);
        expect(scroller().scrollWidth, 'touch: no sideways scroll').toBeLessThanOrEqual(scroller().clientWidth);

        turnTo('none');
        await settled();
        expect(total(), 'back to a mouse: the columns have their room again').toBe(before);
        expect(scroller().scrollWidth).toBeLessThanOrEqual(scroller().clientWidth);
        device.remove();
    });

    it('the last column has no border to drag: its right edge is the grid\'s', () => {
        expect(th('isSystem').querySelector('.col-resize-handle')).toBeNull();
        expect(th('label').querySelector('.col-resize-handle')).not.toBeNull();
    });

    it('the chooser cell stays at the header\'s right end (sticky)', () => {
        const chooser = host.querySelector<HTMLElement>('thead .col-chooser-th')!;
        expect(getComputedStyle(chooser).position).toBe('sticky');
    });

    it("a focused border is a separator: Right moves it a step, the table's width unchanged, Enter fits the column", () => {
        const handle = th('name').querySelector<HTMLElement>('.col-resize-handle')!;
        expect(handle.getAttribute('role')).toBe('separator');
        expect(handle.getAttribute('aria-orientation')).toBe('vertical');
        expect(handle.tabIndex).toBe(0);
        const before = { total: total(), name: width('name'), members: width('memberCount'), now: handle.getAttribute('aria-valuenow') };

        handle.focus();
        for (let i = 0; i < 3; i++) handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        fixture.detectChanges();

        // Three 16px steps; the shares are kept as fractions, so a pixel of rounding either way.
        expect(Math.abs(width('name') - (before.name + 48))).toBeLessThanOrEqual(1);
        expect(Math.abs(width('memberCount') - (before.members - 48))).toBeLessThanOrEqual(1);
        expect(Math.abs(total() - before.total)).toBeLessThanOrEqual(1);
        expect(handle.getAttribute('aria-valuenow')).not.toBe(before.now);

        handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        fixture.detectChanges();
        expect(Math.abs(total() - before.total)).toBeLessThanOrEqual(1);
    });

    it('keeps the proportions through a reload from what was sent to the server, not from this browser', async () => {
        vi.useFakeTimers();
        const prefs = TestBed.inject(UserPreferencesService);
        let sentToServer: Record<string, unknown> = {};
        vi.spyOn(prefs as unknown as { syncToServer: (e: Record<string, unknown>) => void }, 'syncToServer')
            .mockImplementation((entries: Record<string, unknown>) => { sentToServer = { ...sentToServer, ...entries }; });

        drag('name', 120);
        const share = width('name') / total();
        await vi.advanceTimersByTimeAsync(5000);
        host.remove();

        // The browser forgets; the account's preferences come back as the server stores them (as sent).
        localStorage.clear();
        expect(Object.keys(sentToServer)).toContain('datagrid:identity:groups');
        prefs.loadFromServer(sentToServer);
        draw();
        await vi.advanceTimersByTimeAsync(100);
        fixture.detectChanges();

        expect(Math.abs(width('name') / total() - share)).toBeLessThan(0.01);
    });
});
