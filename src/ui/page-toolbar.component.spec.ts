import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { of } from 'rxjs';
import { PageToolbarComponent, ToolbarAction } from './page-toolbar.component';
import { ElevationService, NaviGraphService, NaviGraphNode, ErrorHandlerService } from '@coolms/core-angular';
import { signal } from '@angular/core';
import { ContextMenuService } from '../context-menu/context-menu.service';
/**
 * Pins how a NaviGraph node becomes a ToolbarAction -- specifically the
 * conditions that decide an action's STATE rather than its existence.
 *
 * showWhen (does it exist at all) is covered by the evaluator specs in
 * navi-graph.service.spec.ts; these cover what the toolbar builds on top:
 * activeWhen, disabledWhen, busyWhen and the busyLabel swap. The evaluator runs
 * throughout -- a page that can say when an action applies must not need a
 * second grammar to say when it is busy, and stubbing it here would hide the
 * day the two diverge.
 */
function node(path: string, meta: Record<string, unknown>): NaviGraphNode {
    return {
        id:        path,
        path,
        title:     'Title for ' + path,
        parentId:  null,
        sortOrder: 0,
        isActive:  true,
        isVisible: true,
        meta:      { position: 'header', ...meta },
        children:  [],
    } as NaviGraphNode;
}

describe('PageToolbarComponent state conditions', () => {
    /**
     * Renders the given nodes through the component and returns the actions it
     * emitted to the page header.
     */
    function headerActionsFor(nodes: NaviGraphNode[], context: Record<string, unknown>): ToolbarAction[] {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [PageToolbarComponent],
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                {
                    provide: Store,
                    useValue: { selectSnapshot: () => ({ navi: { graphBySlug: '/api/v1/navi/graph/{slug}' } }) },
                },
            ],
        });
        // The tree loads through the real service, so the component's manifest
        // lookup and subscription are exercised; only the HTTP hop is replaced.
        vi.spyOn(TestBed.inject(NaviGraphService), 'loadTree').mockReturnValue(of(nodes));

        const fixture = TestBed.createComponent(PageToolbarComponent);
        let emitted: ToolbarAction[] = [];
        fixture.componentInstance.headerActionsChanged.subscribe(a => emitted = a);
        fixture.componentRef.setInput('treeSlug', 'navi.toolbar.test');
        fixture.componentRef.setInput('context', context);
        fixture.detectChanges();

        return emitted;
    }

    it('emits the title node of the tree as the section title, never as an action; null without one', () => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [PageToolbarComponent],
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: Store, useValue: { selectSnapshot: () => ({ navi: { graphBySlug: '/api/v1/navi/graph/{slug}' } }) } },
            ],
        });
        const title = { ...node('/title', { action: 'title', label: 'Mail' }), meta: { action: 'title', label: 'Mail' } } as NaviGraphNode;
        const load = vi.spyOn(TestBed.inject(NaviGraphService), 'loadTree').mockReturnValue(of([title, node('/compose', { action: 'compose', label: 'Compose' })]));
        const fixture = TestBed.createComponent(PageToolbarComponent);
        let said: string | null | undefined;
        let actions: ToolbarAction[] = [];
        fixture.componentInstance.titleChanged.subscribe(t => said = t);
        fixture.componentInstance.headerActionsChanged.subscribe(a => actions = a);
        fixture.componentRef.setInput('treeSlug', 'navi.toolbar.test');
        fixture.detectChanges();
        expect(said).toBe('Mail');
        expect(actions.map(a => a.id)).toEqual(['compose']);

        load.mockReturnValue(of([node('/compose', { action: 'compose', label: 'Compose' })]));
        fixture.componentRef.setInput('treeSlug', 'navi.toolbar.other');
        fixture.detectChanges();
        expect(said).toBeNull();
    });

    it('leaves disabled undefined when the node declares no condition', () => {
        const [action] = headerActionsFor([node('/plain', { action: 'plain', label: 'Plain' })], {});

        // Not false: the action keeps ToolbarAction's own default, so a
        // consumer setting disabled itself is not overridden by a node that
        // never spoke about it.
        expect(action.disabled).toBeUndefined();
        expect(action.label).toBe('Plain');
    });

    it('disables an action while its disabledWhen holds, and re-enables it after', () => {
        const nodes = [node('/import', {
            action:       'import',
            label:        'Import',
            disabledWhen: { field: '_importing', op: 'eq', value: true },
        })];

        expect(headerActionsFor(nodes, { _importing: true })[0].disabled).toBe(true);
        expect(headerActionsFor(nodes, { _importing: false })[0].disabled).toBe(false);
    });

    it('a disabled action carries the server\'s sentence for it, or the kit\'s words when it gives none', () => {
        const worded = [node('/compose', {
            action:             'compose',
            label:              'Compose',
            disabledWhen:       { field: '_mailboxNeedsReconnect', op: 'eq', value: true },
            disabledReasonText: 'This mailbox needs a new sign-in before it can send.',
        })];
        expect(headerActionsFor(worded, { _mailboxNeedsReconnect: true })[0].refusal)
            .toBe('This mailbox needs a new sign-in before it can send.');
        expect(headerActionsFor(worded, { _mailboxNeedsReconnect: false })[0].refusal).toBeUndefined();

        const unworded = [node('/compose', {
            action:       'compose',
            label:        'Compose',
            disabledWhen: { field: '_mailboxNeedsReconnect', op: 'eq', value: true },
        })];
        expect(headerActionsFor(unworded, { _mailboxNeedsReconnect: true })[0].refusal).toBe('Not available right now');
    });

    it('disabledBy first, then the triple: a mailbox shared read only, on Archive beside all-mail-hidden', () => {
        const archive = [node('/archive', {
            action:             'archive',
            label:              'Archive',
            disabledBy:         [{ when: { field: '_mailboxReadOnly', op: 'eq', value: true }, reason: 'mailbox-read-only',
                                   reasonText: 'This mailbox is shared with you to read only.' }],
            disabledWhen:       { field: '_archive', op: 'eq', value: 'blocked' },
            disabledReason:     'all-mail-hidden',
            disabledReasonText: 'Archive needs All Mail shown over IMAP.',
        })];
        const both = headerActionsFor(archive, { _mailboxReadOnly: true, _archive: 'blocked' })[0];
        expect(both.disabled).toBe(true);
        expect(both.refusal).toBe('This mailbox is shared with you to read only.');
        expect(headerActionsFor(archive, { _mailboxReadOnly: false, _archive: 'blocked' })[0].refusal).toBe('Archive needs All Mail shown over IMAP.');
        const neither = headerActionsFor(archive, { _mailboxReadOnly: false, _archive: 'can' })[0];
        expect(neither.disabled).toBe(false);
        expect(neither.refusal).toBeUndefined();
    });

    it('swaps in busyLabel only while busy, and disables with it', () => {
        const nodes = [node('/import', {
            action:    'import',
            label:     'Import',
            busyWhen:  { field: '_importing', op: 'eq', value: true },
            busyLabel: 'Importing...',
        })];

        const busy = headerActionsFor(nodes, { _importing: true })[0];
        expect(busy.label).toBe('Importing...');
        expect(busy.disabled).toBe(true);
        expect(headerActionsFor(nodes, { _importing: false })[0].label).toBe('Import');
    });

    it('keeps unavailable and busy apart, so the label speaks only for busy', () => {
        // The bug this split exists for: one condition carrying both reasons
        // had a form that cannot be saved YET announcing "Saving...".
        const nodes = [node('/save', {
            action:       'save',
            label:        'Save',
            disabledWhen: { field: '_canSave', op: 'eq', value: false },
            busyWhen:     { field: '_saving', op: 'eq', value: true },
            busyLabel:    'Saving...',
        })];

        const invalid = headerActionsFor(nodes, { _canSave: false, _saving: false })[0];
        expect(invalid.disabled).toBe(true);
        expect(invalid.label).toBe('Save');

        const saving = headerActionsFor(nodes, { _canSave: true, _saving: true })[0];
        expect(saving.disabled).toBe(true);
        expect(saving.label).toBe('Saving...');

        const ready = headerActionsFor(nodes, { _canSave: true, _saving: false })[0];
        expect(ready.disabled).toBe(false);
        expect(ready.label).toBe('Save');
    });

    it('keeps a disabled action visible, since disabledWhen is not showWhen', () => {
        // The distinction the two conditions exist for: an action in flight
        // stays where the pointer left it instead of the header reflowing.
        const actions = headerActionsFor(
            [node('/import', {
                action:       'import',
                label:        'Import',
                showWhen:     { field: '_hasMailbox', op: 'eq', value: true },
                disabledWhen: { field: '_importing', op: 'eq', value: true },
            })],
            { _hasMailbox: true, _importing: true },
        );

        expect(actions.length).toBe(1);
        expect(actions[0].disabled).toBe(true);
    });

    it('drops the action entirely when showWhen fails, whatever disabledWhen says', () => {
        const actions = headerActionsFor(
            [node('/import', {
                action:       'import',
                showWhen:     { field: '_hasMailbox', op: 'eq', value: true },
                disabledWhen: { field: '_importing', op: 'eq', value: true },
            })],
            { _hasMailbox: false, _importing: false },
        );

        expect(actions).toEqual([]);
    });

    it('evaluates disabledWhen through the shared and/or grammar', () => {
        const nodes = [node('/save', {
            action:       'save',
            label:        'Save',
            disabledWhen: {
                or: [
                    { field: '_saving', op: 'eq', value: true },
                    { field: '_dirty', op: 'eq', value: false },
                ],
            },
        })];

        expect(headerActionsFor(nodes, { _saving: true,  _dirty: true })[0].disabled).toBe(true);
        expect(headerActionsFor(nodes, { _saving: false, _dirty: false })[0].disabled).toBe(true);
        expect(headerActionsFor(nodes, { _saving: false, _dirty: true })[0].disabled).toBe(false);
    });

    it('still resolves activeWhen, which shares the same evaluation path', () => {
        const nodes = [node('/tiles', {
            action:     'tiles',
            label:      'Tiles',
            activeWhen: { field: '_viewMode', op: 'eq', value: 'large' },
        })];

        expect(headerActionsFor(nodes, { _viewMode: 'large' })[0].active).toBe(true);
        expect(headerActionsFor(nodes, { _viewMode: 'details' })[0].active).toBe(false);
        expect(headerActionsFor([node('/plain', { action: 'plain' })], {})[0].active).toBeUndefined();
    });

    it('treats a missing context field strictly, not as a match', () => {
        // A page that forgets to publish _importing does not get a button stuck
        // disabled: the leaf predicate is false, so the action stays enabled,
        // and the page's own context spec is what catches the omission.
        const actions = headerActionsFor(
            [node('/import', { action: 'import', disabledWhen: { field: '_importing', op: 'eq', value: true } })],
            {},
        );

        expect(actions[0].disabled).toBe(false);
    });
});

/** A bar node -- no `position`, so it lands in the bar rather than the header. */
function barNode(path: string, meta: Record<string, unknown>): NaviGraphNode {
    const built = node(path, meta);
    const { position: _dropped, ...barMeta } = built.meta as Record<string, unknown>;

    return { ...built, meta: barMeta } as NaviGraphNode;
}

/**
 * The bar's own contents, as opposed to the header slot: separator trimming and
 * the label-rendering rule live there.
 */
function barFor(
    nodes: NaviGraphNode[],
    context: Record<string, unknown> = {},
    iconsOnly = false,
): { actions: ToolbarAction[]; labels: string[] } {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        imports: [PageToolbarComponent],
        providers: [
            { provide: HttpClient, useValue: {} },
            { provide: Router, useValue: {} },
            { provide: ErrorHandlerService, useValue: {} },
            {
                provide: Store,
                useValue: { selectSnapshot: () => ({ navi: { graphBySlug: '/api/v1/navi/graph/{slug}' } }) },
            },
        ],
    });
    vi.spyOn(TestBed.inject(NaviGraphService), 'loadTree').mockReturnValue(of(nodes));

    const fixture = TestBed.createComponent(PageToolbarComponent);
    fixture.componentRef.setInput('treeSlug', 'navi.toolbar.test');
    fixture.componentRef.setInput('context', context);
    fixture.componentRef.setInput('iconsOnly', iconsOnly);
    fixture.detectChanges();

    const spans: HTMLElement[] = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.toolbar-btn .toolbar-btn__label'),
    );

    return {
        actions: fixture.componentInstance.resolvedLeft(),
        labels: spans.map(el => el.textContent?.trim() ?? ''),
    };
}

describe('PageToolbarComponent bar rendering', () => {
    it('drops a divider left leading, trailing or doubled by its conditions', () => {
        // A separator groups the actions AROUND it; once conditions have removed
        // those actions the line points at nothing. The VFS bar trimmed these by
        // hand, which is how the rule got lost on every other tree-driven bar.
        const nodes = [
            barNode('/sep-a', { type: 'separator', showWhen: { field: '_never', op: 'eq', value: true } }),
            barNode('/sep-b', { type: 'separator' }),
            barNode('/edit', { action: 'edit' }),
            barNode('/sep-c', { type: 'separator' }),
            barNode('/sep-d', { type: 'separator' }),
            barNode('/delete', { action: 'delete' }),
            barNode('/sep-e', { type: 'separator' }),
        ];

        const { actions } = barFor(nodes, { _never: false });

        expect(actions.map(a => (true === a.divider ? '|' : a.id))).toEqual(['edit', '|', 'delete']);
    });

    it('keeps a bar of only separators empty rather than drawing stray lines', () => {
        const { actions } = barFor([barNode('/sep', { type: 'separator' })]);

        expect(actions).toEqual([]);
    });

    it('draws every action\'s label: one rule for every row, icons only at rest no longer', () => {
        const nodes = [barNode('/rename', { action: 'rename', label: 'Rename' })];

        expect(barFor(nodes).labels).toEqual(['Rename']);
        expect(barFor(nodes, {}, true).labels, 'iconsOnly no longer hides a row action\'s label').toEqual(['Rename']);
    });

    it('shows a node\'s title where it declares no short label', () => {
        const { actions, labels } = barFor([barNode('/reload', { action: 'reload', icon: 'arrow-clockwise' })]);

        expect(actions[0].label).toBe('Title for /reload');
        expect(labels).toEqual(['Title for /reload']);
    });
});

/**
 * A node naming a `capability` (a declared action): its PRESENCE is the graph's, its STATE the
 * page's subjects', published as `_capabilities` -- `denied` disables, `elevate` locks, no answer leaves
 * the node as it was.
 */
describe('PageToolbarComponent capability state', () => {
    /** The bars drawn in the document, so styles and ids resolve: removed after each test. */
    const attached: HTMLElement[] = [];
    afterEach(() => attached.splice(0).forEach((e) => e.remove()));

    function rendered(context: Record<string, unknown>, iconsOnly = false): { action: ToolbarAction; host: HTMLElement } {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [PageToolbarComponent],
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                {
                    provide: Store,
                    useValue: { selectSnapshot: () => ({ navi: { graphBySlug: '/api/v1/navi/graph/{slug}' } }) },
                },
            ],
        });
        vi.spyOn(TestBed.inject(NaviGraphService), 'loadTree').mockReturnValue(of([
            // A label, so the bar draws one and the screen-reader phrase's place after it is measurable.
            barNode('/chmod', { action: 'VfsChmod', icon: 'shield-lock', label: 'Permissions', capability: 'vfs.node.chmod' }),
        ]));

        const fixture = TestBed.createComponent(PageToolbarComponent);
        fixture.componentRef.setInput('treeSlug', 'navi.toolbar.test');
        fixture.componentRef.setInput('context', context);
        fixture.componentRef.setInput('iconsOnly', iconsOnly);
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        attached.push(fixture.nativeElement as HTMLElement);
        fixture.detectChanges();

        return {
            action: fixture.componentInstance.resolvedLeft()[0],
            host:   fixture.nativeElement as HTMLElement,
        };
    }

    it('keeps an allowed action enabled, unlocked, its title as declared', () => {
        const { action, host } = rendered({ _capabilities: { 'vfs.node.chmod': 'allowed' } });

        expect(action.disabled).toBe(false);
        expect(action.locked).toBeUndefined();
        expect(action.title).toBe('Title for /chmod');
        expect((host.querySelector('.toolbar-btn') as HTMLButtonElement).title).toBe('Title for /chmod');
        expect(host.querySelector('.toolbar-btn__lock')).toBeNull();
        expect(host.querySelector('.toolbar-btn__sr')).toBeNull();
    });

    it('disables a denied action and keeps it in the bar: off with a reason, so focusable and aria-disabled', () => {
        const { action, host } = rendered({ _capabilities: { 'vfs.node.chmod': 'denied' } });

        expect(action.disabled).toBe(true);
        expect(action.locked).toBeUndefined();
        const button = host.querySelector('.toolbar-btn') as HTMLButtonElement;
        expect(button.disabled, 'focusable: the reason reaches the keyboard').toBe(false);
        expect(button.getAttribute('aria-disabled')).toBe('true');
    });

    /** The words a screen reader takes as the button's name: its text, the parts hidden from it left out. */
    const spokenText = (button: HTMLElement): string => {
        const copy = button.cloneNode(true) as HTMLElement;
        copy.querySelectorAll('[aria-hidden="true"]').forEach((e) => e.remove());
        return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
    };
    /** The words of the element the button names as its description. */
    const description = (button: HTMLElement): string | null => {
        const id = button.getAttribute('aria-describedby');
        return id === null ? null : (document.getElementById(id)?.textContent ?? '').trim();
    };

    it('locks an action allowed once elevated: enabled, the lock after its label, the reason its description and tooltip', () => {
        const { action, host } = rendered({ _capabilities: { 'vfs.node.chmod': 'elevate' } });

        expect(action.disabled).toBe(false);
        expect(action.locked).toBe(true);
        const button = host.querySelector('.toolbar-btn') as HTMLButtonElement;
        expect(button.title).toBe('Title for /chmod: needs an elevated session');
        expect(button.disabled).toBe(false);
        expect(button.classList).toContain('toolbar-btn--locked');
        const label = button.querySelector('.toolbar-btn__label')!;
        const lock = button.querySelector('.toolbar-btn__lock')!;
        expect(lock).not.toBeNull();
        expect(label.compareDocumentPosition(lock) & Node.DOCUMENT_POSITION_FOLLOWING, 'the lock after the label').toBeTruthy();
        expect(lock.getAttribute('aria-hidden')).toBe('true');
        const icon = button.querySelector('[data-part="icon"]')!;
        expect(parseFloat(getComputedStyle(lock).fontSize), 'the lock smaller than the icon')
            .toBeLessThan(parseFloat(getComputedStyle(icon).fontSize));
        // The name is the label alone; the reason is the description, never said twice.
        expect(button.getAttribute('aria-label')).toBeNull();
        expect(spokenText(button)).toBe('Permissions');
        expect(description(button)).toBe('needs an elevated session');
    });

    it('a locked action keeps its name and description whatever the host asked of its icons', () => {
        const { host } = rendered({ _capabilities: { 'vfs.node.chmod': 'elevate' } }, true);
        const button = host.querySelector('.toolbar-btn') as HTMLButtonElement;

        expect(spokenText(button)).toBe('Permissions');
        expect(description(button)).toBe('needs an elevated session');
        expect(button.title).toBe('Title for /chmod: needs an elevated session');
    });

    it('a locked action down to its icon shows the lock as a badge on the icon, not after the label', () => {
        const { host } = rendered({ _capabilities: { 'vfs.node.chmod': 'elevate' } });
        const button = host.querySelector('.toolbar-btn') as HTMLButtonElement;
        const badge = button.querySelector('.toolbar-btn__icon .toolbar-btn__badge') as HTMLElement;
        const lock = button.querySelector('.toolbar-btn__lock') as HTMLElement;
        expect(badge).not.toBeNull();
        expect(getComputedStyle(badge).display, 'no badge while the label shows').toBe('none');
        expect(getComputedStyle(lock).display).not.toBe('none');

        button.setAttribute('data-bare', '');
        expect(getComputedStyle(badge).display, 'the badge on the icon').toBe('block');
        expect(getComputedStyle(lock).display, 'no lock after a hidden label').toBe('none');
        expect(spokenText(button), 'the name is still the label').toBe('Permissions');
        expect(description(button)).toBe('needs an elevated session');
    });

    it('says on a denied action how many of the selection refuse it: in its title, and to a screen reader', () => {
        const { action, host } = rendered({
            _capabilities:       { 'vfs.node.chmod': 'denied' },
            _capabilityRefusals: { 'vfs.node.chmod': { refused: 2, of: 3 } },
        });
        const button = host.querySelector('.toolbar-btn') as HTMLButtonElement;

        expect(action.refusal).toBe('not allowed for 2 of 3 selected items');
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.title).toBe('Title for /chmod: not allowed for 2 of 3 selected items');
        expect(button.querySelector('.toolbar-btn__lock')).toBeNull();
        expect(spokenText(button)).toBe('Permissions');
        expect(description(button)).toBe('not allowed for 2 of 3 selected items');
    });

    it('reads an action the published answer lacks as denied', () => {
        expect(rendered({ _capabilities: { 'vfs.node.delete': 'allowed' } }).action.disabled).toBe(true);
    });

    it('leaves the node as it was when the page published no answer', () => {
        // No answer is not "denied": the refusal decides, as before the server answered at all.
        for (const context of [{}, { _capabilities: [] }]) {
            const { action, host } = rendered(context);

            expect(action.disabled).toBeUndefined();
            expect(action.locked).toBeUndefined();
            expect(host.querySelector('.toolbar-btn__lock')).toBeNull();
        }
    });

    it('keeps a disabledWhen in force on an allowed action', () => {
        const nodes = [barNode('/paste', {
            action:       'VfsPaste',
            capability:   'vfs.node.chmod',
            disabledWhen: { field: '_hasClipboard', op: 'eq', value: false },
        })];

        const { actions } = barFor(nodes, { _hasClipboard: false, _capabilities: { 'vfs.node.chmod': 'allowed' } });

        expect(actions[0].disabled).toBe(true);
    });
});

describe('PageToolbarComponent: a menu button (New)', () => {
    function setUp(nodes: NaviGraphNode[], context: Record<string, unknown>) {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [PageToolbarComponent],
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: Store, useValue: { selectSnapshot: () => ({ navi: { graphBySlug: '/api/v1/navi/graph/{slug}' } }) } },
            ],
        });
        vi.spyOn(TestBed.inject(NaviGraphService), 'loadTree').mockReturnValue(of(nodes));
        const fixture = TestBed.createComponent(PageToolbarComponent);
        const emitted: string[] = [];
        fixture.componentInstance.actionClick.subscribe(id => emitted.push(id));
        fixture.componentRef.setInput('treeSlug', 'navi.toolbar.test');
        fixture.componentRef.setInput('context', context);
        fixture.detectChanges();
        return { fixture, emitted, menus: TestBed.inject(ContextMenuService) };
    }
    const inBar = (path: string, meta: Record<string, unknown>, children: NaviGraphNode[] = []): NaviGraphNode =>
        ({ ...node(path, {}), meta, children } as NaviGraphNode);
    const refused = { disabledWhen: { field: '_canWrite', op: 'eq', value: false }, disabledReasonText: 'You do not have permission to do this here.' };
    const newMenu = (kinds: NaviGraphNode[]) => inBar('/new', { action: 'new', label: 'New', icon: 'plus-lg', ...refused }, kinds);
    const kind = (id: string, label: string, extra: Record<string, unknown> = {}) =>
        inBar('/new/' + id, { action: 'new-file', label, icon: 'file-earmark-plus', kind: id, ...refused, ...extra });

    it('a node with children is a menu button: pressing it opens its entries, choosing one emits its id', () => {
        const { fixture, emitted, menus } = setUp([newMenu([kind('docx', 'Document'), kind('xlsx', 'Spreadsheet')])], { _canWrite: true });
        const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.toolbar-btn')!;
        expect(button.getAttribute('aria-haspopup')).toBe('menu');
        expect(button.querySelector('.toolbar-btn__caret')).not.toBeNull();
        button.click();
        fixture.detectChanges();
        expect(menus.menu()?.items.map(i => i.label)).toEqual(['Document', 'Spreadsheet']);
        expect(button.getAttribute('aria-expanded')).toBe('true');
        expect(emitted).toEqual([]);
        // Each entry by its node's path: the kinds share the action new-file.
        expect(menus.menu()?.items.map(i => i.id)).toEqual(['/new/docx', '/new/xlsx']);
        menus.menu()!.onAction('/new/xlsx');
        expect(emitted).toEqual(['/new/xlsx']);
    });

    it('in a read-only folder the button and its entries stay, disabled, with the server\'s reason', () => {
        const { fixture, menus } = setUp([newMenu([kind('docx', 'Document')])], { _canWrite: false });
        const actions = fixture.componentInstance.resolvedLeft();
        expect(actions[0]).toEqual(expect.objectContaining({ disabled: true, refusal: 'You do not have permission to do this here.' }));
        expect(actions[0].entries?.[0]).toEqual(expect.objectContaining({ disabled: true, refusal: 'You do not have permission to do this here.' }));
        expect(menus.menu()).toBeNull();
    });

    it('an action off with a reason stays focusable: aria-disabled, the reason its tooltip and description; pressed, nothing', () => {
        const { fixture, emitted, menus } = setUp([newMenu([kind('docx', 'Document')])], { _canWrite: false });
        const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.toolbar-btn')!;
        expect(button.disabled, 'not disabled: the keyboard reaches it').toBe(false);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.title).toContain('You do not have permission to do this here.');
        const described = document.getElementById(button.getAttribute('aria-describedby')!)
            ?? (fixture.nativeElement as HTMLElement).querySelector(`#${button.getAttribute('aria-describedby')}`);
        expect(described?.textContent).toContain('You do not have permission to do this here.');
        button.focus();
        expect(document.activeElement === button || (fixture.nativeElement as HTMLElement).contains(document.activeElement)).toBe(true);
        button.click();
        expect(emitted).toEqual([]);
        expect(menus.menu(), 'its menu does not open either').toBeNull();
    });

    it('with no entry shown the menu button is absent, never an empty menu', () => {
        const hiddenKind = kind('docx', 'Document', { showWhen: { field: '_hasKinds', op: 'eq', value: true } });
        const { fixture } = setUp([newMenu([hiddenKind]), inBar('/upload', { action: 'upload', label: 'Upload' })], { _canWrite: true });
        expect(fixture.componentInstance.resolvedLeft().find(a => a.id === 'new')?.hidden).toBe(true);
        expect(Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.toolbar-btn')).length).toBe(1);
    });
});

/** One rule for every row of actions: the row gives way in the header's steps, and More never holds one action. */
describe('PageToolbarComponent giving way', () => {
    const nodes = [
        barNode('/upload', { action: 'upload', icon: 'upload', label: 'Upload', primary: true }),
        barNode('/new-folder', { action: 'new-folder', icon: 'folder-plus', label: 'New folder' }),
        barNode('/rename', { action: 'rename', icon: 'pencil', label: 'Rename' }),
        barNode('/delete', { action: 'delete', icon: 'trash', label: 'Delete', danger: true }),
    ];
    const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));

    async function bar(): Promise<{ host: HTMLElement; width: (px: number) => Promise<void> }> {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [PageToolbarComponent],
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: Store, useValue: { selectSnapshot: () => ({ navi: { graphBySlug: '/api/v1/navi/graph/{slug}' } }) } },
            ],
        });
        vi.spyOn(TestBed.inject(NaviGraphService), 'loadTree').mockReturnValue(of(nodes));
        const fixture = TestBed.createComponent(PageToolbarComponent);
        fixture.componentRef.setInput('treeSlug', 'navi.toolbar.test');
        const host = fixture.nativeElement as HTMLElement;
        host.style.display = 'block';
        document.body.appendChild(host);
        fixture.detectChanges();
        await document.fonts.ready;
        const width = async (px: number): Promise<void> => {
            host.style.width = px + 'px';
            await frame();
            fixture.detectChanges();
            await frame();
            fixture.detectChanges();
        };
        await width(1200);
        return { host, width };
    }
    const drawn = (e: Element | null): boolean => e !== null && e.getBoundingClientRect().width > 2;
    const labelOf = (host: HTMLElement, id: string): boolean => drawn(host.querySelector('[data-action-id="' + id + '"] .toolbar-btn__label'));
    const button = (host: HTMLElement, id: string): Element | null => host.querySelector('[data-action-id="' + id + '"]');

    afterEach(() => TestBed.inject(ContextMenuService).close());

    it("every label while they fit; then the labels one by one, the last declared first; then the primary's; then two into More", async () => {
        const { host, width } = await bar();
        expect(['upload', 'new-folder', 'rename', 'delete'].every((id) => labelOf(host, id)), 'all labels at 1200').toBe(true);
        expect(drawn(host.querySelector('[data-action="more"]'))).toBe(false);
        const seen: string[] = [];
        for (let w = 1200; w > 60; w -= 8) {
            await width(w);
            const state = ['new-folder', 'rename', 'delete'].map((id) => !drawn(button(host, id)) ? 'm' : labelOf(host, id) ? 'L' : 'i').join('')
                + (labelOf(host, 'upload') ? 'P' : drawn(button(host, 'upload')) ? 'p' : '-');
            if (seen[seen.length - 1] !== state) seen.push(state);
            const more = drawn(host.querySelector('[data-action="more"]'));
            const inMore = state.split('').filter((c) => c === 'm' || c === '-').length;
            expect(inMore === 0 || inMore >= 2, 'never one alone in More, at ' + w + ': ' + state).toBe(true);
            expect(more, 'More drawn only with two or more, at ' + w).toBe(inMore >= 2);
        }
        expect(seen.slice(0, 5)).toEqual(['LLLP', 'LLiP', 'LiiP', 'iiiP', 'iiip']);
        expect(seen).toContain('immp');
        host.remove();
    }, 30000);

    it('More lists the primary first, then the actions that went in their giving-way order', async () => {
        const { host, width } = await bar();
        for (let w = 1200; w > 40 && drawn(button(host, 'upload')); w -= 8) await width(w);
        (host.querySelector('[data-action="more"]') as HTMLElement).click();
        const items = TestBed.inject(ContextMenuService).menu()!.items.map((i) => i.id);
        expect(items).toEqual(['upload', 'delete', 'rename', 'new-folder']);
        host.remove();
    }, 30000);
});

describe('PageToolbarComponent right side', () => {
    /** Draws the bar over the given nodes and returns its element. */
    function draw(nodes: NaviGraphNode[]): HTMLElement {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [PageToolbarComponent],
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: Store, useValue: { selectSnapshot: () => ({ navi: { graphBySlug: '/api/v1/navi/graph/{slug}' } }) } },
            ],
        });
        vi.spyOn(TestBed.inject(NaviGraphService), 'loadTree').mockReturnValue(of(nodes));
        const fixture = TestBed.createComponent(PageToolbarComponent);
        fixture.componentRef.setInput('treeSlug', 'navi.toolbar.test');
        fixture.componentRef.setInput('context', {});
        fixture.detectChanges();
        return fixture.nativeElement as HTMLElement;
    }
    const separator = (path: string): NaviGraphNode => node(path, { type: 'separator', position: 'right' });
    const view = (path: string): NaviGraphNode => node(path, { action: path.slice(1), icon: 'grid-fill', position: 'right' });

    it('draws no divider when the buttons it stood between were not given (an account the view buttons are not for)', () => {
        const host = draw([separator('/sep-view-modes')]);

        expect(host.querySelector('.page-toolbar')).not.toBeNull();
        expect(host.querySelectorAll('.toolbar-right .toolbar-sep').length).toBe(0);
    });

    it('keeps a divider between two buttons, and drops one left at either end', () => {
        const host = draw([separator('/sep-first'), view('/show-hidden'), separator('/sep-view-modes'), view('/view-grid'), separator('/sep-last')]);
        const right = Array.from(host.querySelectorAll('.toolbar-right > *')).map(e => e.classList.contains('toolbar-sep') ? '|' : 'b');

        // The first divider sets the view buttons apart from the filters; it is drawn whenever there are any.
        expect(right.join('')).toBe('|b|b');
    });
});

/**
 * A list's bar (Dmitry 2026-12-20): always drawn and always the same height; the row actions on the left always, off
 * with why until the count fits; "N selected" and Clear beside them; the list actions and the list's own on the right.
 */
describe('PageToolbarComponent as the bar of a list', () => {
    const SELECTED = { field: '_selected', op: 'eq', value: true };
    const row = (path: string, meta: Record<string, unknown>): NaviGraphNode => ({ ...node(path, meta), meta: { ...meta } }) as NaviGraphNode;
    // The groups tree as served: New in the header, Edit and Members for one group, Delete for one or more.
    const TREE = [
        node('/new-group', { action: 'create', label: 'New group' }),
        row('/edit', { action: 'edit', label: 'Edit', selection: 'single', selectionRefusalText: 'Select one group', showWhen: SELECTED }),
        row('/members', { action: 'members', label: 'Members', selection: 'single', selectionRefusalText: 'Select one group', showWhen: SELECTED }),
        row('/delete', { action: 'delete', label: 'Delete', selection: 'multiple', bulk: { resource: 'DELETE /api/v1/auth/groups/{id}' },
            selectionRefusalText: 'Select one group', showWhen: SELECTED }),
        row('/export', { action: 'export', label: 'Export', selection: 'none' }),
    ];

    function bar(): ReturnType<typeof TestBed.createComponent<PageToolbarComponent>> {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [PageToolbarComponent],
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: Store, useValue: { selectSnapshot: () => ({ navi: { graphBySlug: '/api/v1/navi/graph/{slug}' } }) } },
            ],
        });
        vi.spyOn(TestBed.inject(NaviGraphService), 'loadTree').mockReturnValue(of(TREE));
        const fixture = TestBed.createComponent(PageToolbarComponent);
        fixture.componentRef.setInput('treeSlug', 'navi.toolbar.identity.groups');
        fixture.componentRef.setInput('list', true);
        fixture.componentRef.setInput('listActions', [{ id: 'list-reload', icon: 'arrow-clockwise', label: 'Reload' }]);
        return fixture;
    }
    const select = (fixture: ReturnType<typeof bar>, count: number): void => {
        fixture.componentRef.setInput('context', { _selected: count > 0, _selectionCount: count });
        fixture.detectChanges();
    };
    const left = (fixture: ReturnType<typeof bar>) => fixture.componentInstance.resolvedLeft().filter(a => a.divider !== true)
        .map(a => ({ id: a.id, off: a.disabled === true, why: a.refusal ?? null }));

    it('with nothing selected the row actions are there, off, with why; the bar is drawn', () => {
        const fixture = bar();
        select(fixture, 0);
        expect(fixture.componentInstance.hasToolbar()).toBe(true);
        expect(left(fixture)).toEqual([
            { id: 'edit', off: true, why: 'Select a group' },
            { id: 'members', off: true, why: 'Select a group' },
            { id: 'delete', off: true, why: 'Select a group' },
        ]);
        expect((fixture.nativeElement as HTMLElement).querySelector('[data-test="toolbar-selected"]')).toBeNull();
    });

    it('one selected: all on, and "1 selected" with Clear beside them', () => {
        const fixture = bar();
        select(fixture, 1);
        expect(left(fixture).every(a => !a.off)).toBe(true);
        const host = fixture.nativeElement as HTMLElement;
        expect(host.querySelector('[data-test="toolbar-selected"]')?.textContent?.trim()).toBe('1 selected');
        let cleared = 0;
        fixture.componentInstance.clearSelection.subscribe(() => cleared++);
        host.querySelector<HTMLButtonElement>('[data-action="clear-selection"]')!.click();
        expect(cleared).toBe(1);
    });

    it('several selected: a one-group action is off with "Select one group"; one for one or more stays on', () => {
        const fixture = bar();
        select(fixture, 3);
        expect(left(fixture)).toEqual([
            { id: 'edit', off: true, why: 'Select one group' },
            { id: 'members', off: true, why: 'Select one group' },
            { id: 'delete', off: false, why: null },
        ]);
        expect((fixture.nativeElement as HTMLElement).querySelector('[data-test="toolbar-selected"]')?.textContent?.trim()).toBe('3 selected');
    });

    it('the list actions and the built-in ones stand on the right, always on; New stays in the header', () => {
        const fixture = bar();
        select(fixture, 0);
        const right = fixture.componentInstance.resolvedRight().filter(a => a.divider !== true).map(a => a.id);
        expect(right).toEqual(['export', 'list-reload']);
        expect(fixture.componentInstance.resolvedHeader().map(a => a.id)).toEqual(['create']);
    });

    it('selecting a row and clearing it never moves the table: the bar keeps its height', () => {
        const fixture = bar();
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        select(fixture, 0);
        const height = (): number => (fixture.nativeElement as HTMLElement).getBoundingClientRect().height;
        const none = height();
        select(fixture, 1);
        expect(height()).toBe(none);
        select(fixture, 0);
        expect(height()).toBe(none);
        (fixture.nativeElement as HTMLElement).remove();
    });
});

/** A lock follows elevation (Dmitry 2026-12-20): asked again the moment it starts or ends, with no reload. */
describe('PageToolbarComponent locks and elevation', () => {
    it('Invite user loses its lock when elevation starts and gets it back when it ends, from the same signal', () => {
        const elevated = signal(false);
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [PageToolbarComponent],
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: ElevationService, useValue: { elevated: () => elevated() } },
                { provide: Store, useValue: { selectSnapshot: () => ({ navi: { graphBySlug: '/api/v1/navi/graph/{slug}' } }) } },
            ],
        });
        // The server answers the lock per elevation state.
        const invite = (access: 'elevate' | 'allowed'): NaviGraphNode => ({ ...node('/invite', { action: 'invite', label: 'Invite user' }), access }) as NaviGraphNode;
        const load = vi.spyOn(TestBed.inject(NaviGraphService), 'loadTree')
            .mockImplementation(() => of([invite(elevated() ? 'allowed' : 'elevate')]));
        const fixture = TestBed.createComponent(PageToolbarComponent);
        fixture.componentRef.setInput('treeSlug', 'navi.toolbar.identity.users');
        fixture.detectChanges();
        const locked = (): boolean | undefined => fixture.componentInstance.resolvedHeader().find(a => a.id === 'invite')?.locked;
        expect(locked(), 'not elevated').toBe(true);

        elevated.set(true);
        fixture.detectChanges();
        expect(load.mock.calls.at(-1)?.[1], 'asked again, not from the cache').toBe(true);
        expect(locked(), 'elevated: no lock').not.toBe(true);

        elevated.set(false);
        fixture.detectChanges();
        expect(locked(), 'the elevation ended').toBe(true);
    });
});
