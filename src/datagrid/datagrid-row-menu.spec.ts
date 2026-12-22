import { vi } from 'vitest';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NgxsModule } from '@ngxs/store';
import { AppConfigState, type NaviGraphNode } from '@coolms/core-angular';
import { ContextMenuService, type ContextMenuItem } from '../context-menu/context-menu.service';
import type { BoundGrid, RowMenuSource } from '../ui/row-menu-source';
import { PageToolbarComponent } from '../ui/page-toolbar.component';
import { DataGridComponent } from './datagrid.component';
import type { DataGridConfig, DataGridData, DataGridRowAction } from './datagrid.types';

/** A node of the page's action-bar tree. */
function node(path: string, meta: Record<string, unknown>): NaviGraphNode {
    return { id: path, path, title: path.slice(1), parentId: null, sortOrder: 0, isActive: true, isVisible: true, meta, children: [] };
}

const SELECTED = { field: '_selected', op: 'eq', value: true };

/** The segments list's tree: New in the header, Reload always, then what a selection brings. */
function tree(withDefault: boolean): NaviGraphNode[] {
    return [
        node('/new', { action: 'create', position: 'header' }),
        node('/reload', { action: 'reload' }),
        node('/sep-row-actions', { type: 'separator', showWhen: SELECTED }),
        node('/edit', { action: 'edit', showWhen: SELECTED, ...(withDefault ? { defaultAction: true } : {}) }),
        node('/members', { action: 'members', showWhen: SELECTED }),
        node('/delete', { action: 'delete', danger: true, selection: 'multiple', bulk: { resource: 'DELETE /api/v1/segments/{id}' }, showWhen: SELECTED }),
    ];
}

/**
 * A page bound to its grid. Its context says whether something is selected, as a page's toolbarContext does, and it
 * follows the grid's selection only on the page's next render (it reaches the list page as an input): `rendered()`.
 */
class Page implements RowMenuSource {
    private selected = false;
    readonly acted: string[] = [];
    constructor(private readonly tree: NaviGraphNode[], private readonly grid: () => DataGridComponent) {}
    rendered(): void { this.selected = this.grid().selectedRowIds().size > 0; }
    nodes(): readonly NaviGraphNode[] { return this.tree; }
    private count = 0;
    context(): Record<string, unknown> { return { _selected: this.selected, _selectionCount: this.count }; }
    selectionChanged(count: number): void { this.count = count; }
    act(id: string): void { this.acted.push(id); }
}

describe('DataGridComponent: row actions from its page\'s action bar', () => {
    let fixture: ComponentFixture<DataGridComponent>;
    let grid: DataGridComponent;
    let menu: ContextMenuService;
    let opened: { items: ContextMenuItem[]; onAction: (id: string) => void }[];
    const A = { id: 'a', name: 'engaged' };
    const B = { id: 'b', name: 'known-users' };
    const OWN: DataGridRowAction = { id: 'own-edit', label: 'Own edit' } as DataGridRowAction;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule, DataGridComponent, NgxsModule.forRoot([AppConfigState])],
        });
        fixture = TestBed.createComponent(DataGridComponent);
        grid = fixture.componentInstance;
        // The grid gets its rows as a page gives them (config and data inputs), so a render keeps the selection: a
        // grid holding no rows would drop the selected ids on its next render.
        fixture.componentRef.setInput('externalConfig', {
            id: 'analytics_segments', label: 'Segments', draggable: false, perPage: 25, rowActions: [OWN], loadingMode: 'all',
            columns: [{ field: 'name', label: 'Name', type: 'text' }],
        } as unknown as DataGridConfig);
        fixture.componentRef.setInput('externalData', { items: [A, B], totalItems: 2, page: 1, limit: 25, totalPages: 1 } as DataGridData);
        fixture.detectChanges();
        menu = TestBed.inject(ContextMenuService);
        opened = [];
        const record = (items: ContextMenuItem[] | null, onAction: (id: string) => void): void => {
            if (items !== null) opened.push({ items, onAction });
        };
        vi.spyOn(menu, 'open').mockImplementation((_e: MouseEvent, items: ContextMenuItem[], onAction: (id: string) => void) => record(items, onAction));
        vi.spyOn(menu, 'openFromNodes');
        vi.spyOn(menu.menu, 'set').mockImplementation((m: { items: ContextMenuItem[]; onAction: (id: string) => void } | null) =>
            record(m === null ? null : m.items, m === null ? () => undefined : m.onAction));
    });

    afterEach(() => document.querySelectorAll('.cdk-overlay-container, .cdk-overlay-backdrop').forEach(n => n.remove()));

    function bound(withDefault = false): Page {
        const page = new Page(tree(withDefault), () => grid);
        fixture.componentRef.setInput('rowMenu', page);
        return page;
    }

    function rightClick(row: Record<string, unknown>): void {
        grid.onRowContextMenu(new MouseEvent('contextmenu', { cancelable: true, clientX: 40, clientY: 60 }), row);
    }

    /** The page renders (its context follows the selection), then the grid's next render runs. */
    function render(page: Page): void {
        page.rendered();
        TestBed.tick();
    }

    const shown = (items: readonly ContextMenuItem[]): string[] => items.map(i => (i.divider ? '|' : i.id));

    function press(key: string): KeyboardEvent {
        const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true });
        document.body.dispatchEvent(event);
        return event;
    }

    it('a page that binds its row menu gets no inline actions column, on any device; unbound, the column is drawn', () => {
        const cells = (): number => (fixture.nativeElement as HTMLElement).querySelectorAll('coolms-datagrid-row-actions').length;
        const cfg = grid.config()!;
        expect(grid.hasInlineRowActions(cfg), 'unbound: the grid\'s own row actions, inline').toBe(true);
        expect(cells(), 'one inline cell per row').toBe(2);
        bound();
        fixture.detectChanges();
        expect(grid.hasInlineRowActions(cfg), 'bound: the action bar and the row menu carry them').toBe(false);
        expect(cells(), 'not drawn at all (not only hidden by CSS)').toBe(0);
        expect(grid.colCount(cfg)).toBe(grid.visibleColumns().length + 1);
    });

    it('a first right-click on an unselected row selects it and opens the bar\'s row actions for it, never an empty menu', () => {
        const page = bound();
        rightClick(A);

        expect([...grid.selectedRowIds()]).toEqual(['a']);
        expect(opened.length).toBe(0);
        render(page);

        expect(opened.length).toBe(1);
        expect(shown(opened[0].items)).toEqual(['edit', 'members', '|', 'delete']);
        expect(opened[0].items.find(i => i.id === 'delete')?.danger).toBe(true);
    });

    it('a right-click inside a multi-selection keeps it, and the chosen action goes to the page once, for all of it', () => {
        const page = bound();
        grid.selectedRowIds.set(new Set(['a', 'b']));
        page.rendered();
        rightClick(B);
        render(page);

        expect([...grid.selectedRowIds()].sort()).toEqual(['a', 'b']);
        opened[0].onAction('delete');
        expect(page.acted).toEqual(['delete']);
    });

    it('a grid nobody binds (a dialog\'s) keeps its own row actions and never takes a page\'s', () => {
        rightClick(A);
        TestBed.tick();

        expect(menu.openFromNodes).not.toHaveBeenCalled();
        expect(opened.length).toBe(1);
        expect(shown(opened[0].items)).toEqual(['own-edit']);
    });

    it('the header draws its own column picker unless the page it is bound to draws it in its bar', () => {
        const inHeader = (): boolean => (grid as unknown as { pickerInHeader(): boolean }).pickerInHeader();
        expect(inHeader(), 'unbound').toBe(true);
        bound();
        expect(inHeader(), 'a page that draws none').toBe(true);
        const drawing = Object.assign(new Page(tree(false), () => grid), { drawsColumns: () => true });
        fixture.componentRef.setInput('rowMenu', drawing);
        expect(inHeader(), 'a list page draws it in its bar').toBe(false);
    });

    it('Enter runs the default action the tree marks, and with none marked does nothing', () => {
        const marked = bound(true);
        grid.selectedRowIds.set(new Set(['a']));
        grid.focusedRowId.set('a');
        marked.rendered();
        expect(press('Enter').defaultPrevented).toBe(true);
        expect(marked.acted).toEqual(['edit']);

        const unmarked = bound(false);
        unmarked.rendered();
        let own = 0;
        const sub = grid.rowActionTriggered.subscribe(() => own++);
        press('Enter');
        sub.unsubscribe();
        expect(unmarked.acted).toEqual([]);
        expect(own).toBe(0);
    });

    it('the Delete key runs the bar\'s Delete through the page (its confirmation), never the grid\'s own silent path', () => {
        const page = bound();
        grid.selectedRowIds.set(new Set(['a']));
        page.rendered();
        let own = 0;
        const sub = grid.rowActionTriggered.subscribe(() => own++);
        expect(press('Delete').defaultPrevented).toBe(true);
        sub.unsubscribe();

        expect(page.acted).toEqual(['delete']);
        expect(own).toBe(0);
    });

    it('Enter never runs a default action the bar shows off: a single-row Edit with two rows selected', () => {
        const page = new Page([node('/edit', { action: 'edit', selection: 'single', defaultAction: true, showWhen: SELECTED })], () => grid);
        fixture.componentRef.setInput('rowMenu', page);
        grid.selectedRowIds.set(new Set(['a', 'b']));
        grid.focusedRowId.set('a');
        TestBed.tick();
        page.rendered();

        expect(press('Enter').defaultPrevented, 'the key is still the bar\'s').toBe(true);
        expect(page.acted).toEqual([]);

        grid.selectedRowIds.set(new Set(['a']));
        TestBed.tick();
        page.rendered();
        press('Enter');
        expect(page.acted, 'the control: one row selected, it runs').toEqual(['edit']);
    });

    it('the Delete key never runs a Delete the bar shows off: by its disabledBy, static disabled, or busy', () => {
        const holds = { field: '_selected', op: 'eq', value: true };
        for (const off of [
            { disabledBy: [{ when: holds, reason: 'held', reasonText: 'Held.' }] },
            { disabled: true },
            { busyWhen: holds },
        ]) {
            const page = new Page([node('/delete', { action: 'delete', danger: true, showWhen: SELECTED, ...off })], () => grid);
            fixture.componentRef.setInput('rowMenu', page);
            grid.selectedRowIds.set(new Set(['a']));
            TestBed.tick();
            page.rendered();
            press('Delete');
            expect(page.acted, JSON.stringify(off)).toEqual([]);
        }
    });

    it('rows kept through a reload stay selected once a grid fed by its page has them back; unbound, the page lets go', () => {
        let held: BoundGrid | null = null;
        const counts: number[] = [];
        const page = Object.assign(new Page(tree(false), () => grid), {
            attachGrid: (g: BoundGrid | null) => { held = g; },
        });
        const told = page.selectionChanged.bind(page);
        page.selectionChanged = (n: number) => { counts.push(n); told(n); };
        fixture.componentRef.setInput('rowMenu', page);
        TestBed.tick();
        expect(held).not.toBeNull();

        held!.reloadKeeping(['b']);
        // The page clears its items at the reset, then delivers them again.
        fixture.componentRef.setInput('externalData', { items: [], totalItems: 0, page: 1, limit: 25, totalPages: 0 } as DataGridData);
        TestBed.tick();
        fixture.componentRef.setInput('externalData', { items: [A, B], totalItems: 2, page: 1, limit: 25, totalPages: 1 } as DataGridData);
        TestBed.tick();
        expect([...grid.selectedRowIds()]).toEqual(['b']);

        fixture.componentRef.setInput('rowMenu', null);
        TestBed.tick();
        expect(held, 'unbound: no grid for a run').toBeNull();
        expect(counts[counts.length - 1], 'and nothing selected').toBe(0);
    });

    it('rows kept through a reload are let go when the list comes back without a row', () => {
        let held: BoundGrid | null = null;
        const counts: number[] = [];
        const page = Object.assign(new Page(tree(false), () => grid), {
            attachGrid: (g: BoundGrid | null) => { held = g; },
        });
        page.selectionChanged = (n: number) => { counts.push(n); };
        fixture.componentRef.setInput('rowMenu', page);
        TestBed.tick();
        const answer = (items: Record<string, unknown>[], hasMore?: boolean): void => {
            fixture.componentRef.setInput('externalData',
                { items, totalItems: items.length, page: 1, limit: 25, totalPages: 1, hasMore } as DataGridData);
            TestBed.tick();
        };

        held!.reloadKeeping(['b']);
        answer([], true);
        expect([...grid.selectedRowIds()], 'the reset: they wait').toEqual(['b']);

        answer([], false);
        expect([...grid.selectedRowIds()], 'the answer: nothing is left to select').toEqual([]);
        expect(counts[counts.length - 1], 'and the page hears so').toBe(0);

        answer([A, B], false);
        expect([...grid.selectedRowIds()], 'nor is it selected later').toEqual([]);
    });

    it('a grid that reads its own rows lets them go when the answer has none', () => {
        let held: BoundGrid | null = null;
        const page = Object.assign(new Page(tree(false), () => grid), {
            attachGrid: (g: BoundGrid | null) => { held = g; },
        });
        fixture.componentRef.setInput('rowMenu', page);
        fixture.componentRef.setInput('gridId', 'segments');
        fixture.componentRef.setInput('configBaseUrl', '/grids');
        fixture.componentRef.setInput('externalData', null);
        TestBed.tick();

        held!.reloadKeeping(['b']);
        TestBed.tick();
        expect([...grid.selectedRowIds()], 'until the answer they wait').toEqual(['b']);

        TestBed.inject(HttpTestingController).expectOne(r => r.url === '/grids/segments/data')
            .flush({ items: [], totalItems: 0, page: 1, limit: 25, totalPages: 0 });
        TestBed.tick();
        expect([...grid.selectedRowIds()]).toEqual([]);
    });

    it('the row menu and the action bar show the same set of selection actions', () => {
        // One tree, as a list page serves it: a header action, an always-present one, a single-row action marked
        // default, a multiple one run per row, a locked one (elevation would grant it), and a separator.
        const TREE: NaviGraphNode[] = [
            node('/new', { action: 'create', label: 'New', position: 'header' }),
            node('/reload', { action: 'reload', label: 'Reload' }),
            node('/sep', { type: 'separator', showWhen: SELECTED }),
            node('/edit', { action: 'edit', label: 'Edit', selection: 'single', defaultAction: true, showWhen: SELECTED }),
            node('/archive', { action: 'archive', label: 'Archive', selection: 'multiple', showWhen: SELECTED,
                bulk: { resource: 'POST /api/v1/things/{id}/archive', noun: 'thing', nouns: 'things' } }),
            { ...node('/export', { action: 'export', label: 'Export', showWhen: SELECTED }), access: 'elevate' } as NaviGraphNode,
            node('/delete', { action: 'delete', label: 'Delete', danger: true, selection: 'multiple', showWhen: SELECTED,
                bulk: { resource: 'DELETE /api/v1/things/{id}', noun: 'thing', nouns: 'things' } }),
        ];
        // The real action bar, fed the same tree and drawn for a context: the ids of the row it draws.
        const bar = TestBed.createComponent(PageToolbarComponent);
        bar.componentRef.setInput('treeSlug', 'navi.toolbar.things');
        bar.detectChanges();
        (bar.componentInstance as unknown as { toolbarNodes: { set(n: NaviGraphNode[]): void } }).toolbarNodes.set(TREE);
        const barIds = (context: Record<string, unknown>): Set<string> => {
            bar.componentRef.setInput('context', context);
            bar.detectChanges();
            return new Set(bar.componentInstance.resolvedLeft().filter(a => a.divider !== true && a.hidden !== true).map(a => a.id));
        };
        const nothing = barIds({ _selected: false, _selectionCount: 0 });

        const page = new Page(TREE, () => grid);
        fixture.componentRef.setInput('rowMenu', page);
        for (const ids of [['a'], ['a', 'b']]) {
            grid.selectedRowIds.set(new Set(ids));
            TestBed.tick();
            page.rendered();
            rightClick(A);
            render(page);
            const menu = new Set(opened[opened.length - 1].items.filter(i => i.divider !== true).map(i => i.id));
            // What the selection brings to the bar: drawn with this selection, not with nothing selected.
            const brought = new Set([...barIds(page.context())].filter(id => !nothing.has(id)));

            const several = (id: string): boolean => TREE.some(n => String(n.meta['action']) === id && n.meta['selection'] === 'multiple');
            const expected = ids.length > 1 ? [...brought].filter(several) : [...brought];
            expect([...menu].sort(), `${ids.length} selected: the menu's set is the bar's (one-or-more only, with several)`).toEqual(expected.sort());
            expect(brought.size, 'the control: the selection brings actions at all').toBeGreaterThan(0);
        }
    });

    it('with 2+ rows selected, the menu offers what works on several and leaves a one-row action out', () => {
        const page = new Page([
            node('/edit', { action: 'edit', selection: 'single', selectionRefusalText: 'Select one group', showWhen: SELECTED }),
            node('/delete', { action: 'delete', danger: true, selection: 'multiple', bulk: { resource: 'DELETE /api/v1/auth/groups/{id}', noun: 'group', nouns: 'groups', labelField: 'label' }, showWhen: SELECTED }),
        ], () => grid);
        fixture.componentRef.setInput('rowMenu', page);
        grid.selectedRowIds.set(new Set(['a', 'b']));
        TestBed.tick();
        page.rendered();
        rightClick(B);
        render(page);

        const edit = opened[0].items.find(i => i.id === 'edit');
        const del = opened[0].items.find(i => i.id === 'delete');
        expect(edit, 'a one-row action is not offered for several').toBeUndefined();
        expect(del?.disabled).toBe(false);
    });

    it("an elevation-locked action is in the bar's set and the menu's alike, drawn locked, never hidden", () => {
        const page = new Page([
            node('/edit', { action: 'edit', selection: 'single', showWhen: SELECTED }),
            { ...node('/delete', { action: 'delete', danger: true, showWhen: SELECTED }), access: 'elevate', accessReason: 'Available after you elevate' } as NaviGraphNode,
        ], () => grid);
        fixture.componentRef.setInput('rowMenu', page);
        rightClick(A);
        render(page);

        const del = opened[0].items.find(i => i.id === 'delete');
        expect(del).toBeDefined();
        expect(del?.locked).toBe(true);
        expect(del?.lockReason, "the server's sentence beside the lock").toBe('Available after you elevate');
        // The bar's selection-brought set: the same two actions, the locked one included.
        expect(shown(opened[0].items).filter(id => id !== '|')).toEqual(['edit', 'delete']);
    });
});
