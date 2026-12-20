import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { changed, openEditor, type EditorFacts, type EditorShellState } from '@coolms/ui-client';
import type { HostedCommand } from '../editor-host/editor-host';
import { CmsEditorBarComponent, type EditorBarCommand, type EditorOpening } from './cms-editor-bar.component';

const FACTS: EditorFacts = {
    path: '/home/u/Offer.docx', name: 'Offer.docx',
    rights: { read: true, write: true }, opensWith: { editor: 'document', viewer: null }, version: 'v1',
};

@Component({
    standalone: true,
    imports: [CmsEditorBarComponent],
    template: `<cms-editor-bar [state]="state()" [commands]="commands()" [opening]="opening()" [trail]="trail()" (pressed)="got.push($event)" (trailChosen)="chosen.push($event)" />`,
})
class HostComponent {
    readonly state = signal<EditorShellState>(openEditor(FACTS));
    readonly opening = signal<EditorOpening | null>(null);
    readonly commands = signal<readonly HostedCommand[]>([]);
    readonly trail = signal<readonly { label: string; href: string }[]>([]);
    readonly got: EditorBarCommand[] = [];
    readonly chosen: string[] = [];
}

/**
 * An editor's bar draws the editor shell's state and hands each press to its host: the switch only where the
 * person may edit, Save refused with its reason until something changed, Close and Esc.
 */
describe('CmsEditorBarComponent', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;
    const q = (t: string): HTMLElement | null => (fixture.nativeElement as HTMLElement).querySelector(`[data-test="${t}"]`);

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        fixture = TestBed.createComponent(HostComponent);
        host = fixture.componentInstance;
        fixture.detectChanges();
    });
    afterEach(() => fixture.destroy());

    it('names the file; a file the person may edit has the switch, and Save is refused until something changed', () => {
        expect(q('cms-editor-bar-name')!.textContent!.trim()).toBe('Offer.docx');
        expect(q('cms-editor-bar-edit')!.getAttribute('aria-pressed')).toBe('true');
        const save = q('split-primary') as HTMLButtonElement;
        expect(save.getAttribute('aria-disabled')).toBe('true');
        expect(save.title).toBe('No changes to save.');
        host.state.set(changed(host.state()));
        fixture.detectChanges();
        expect(save.getAttribute('aria-disabled')).toBeNull();
        save.click();
        expect(host.got).toEqual(['save']);
    });

    it('a file read only says why and has no switch', () => {
        host.state.set(openEditor({ ...FACTS, rights: { read: true, write: false } }));
        fixture.detectChanges();
        expect(q('cms-editor-bar-reason')!.textContent!.trim()).toBe('View only: you can\'t edit this file.');
        expect(q('cms-editor-bar-edit')).toBeNull();
        expect(q('cms-editor-bar-save'), 'no Save at all in view only').toBeNull();
    });

    it('the switch, Close and Esc are handed to the host; Esc taken by something inside is not', () => {
        (q('cms-editor-bar-read') as HTMLButtonElement).click();
        (q('cms-editor-bar-close') as HTMLButtonElement).click();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        const taken = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        taken.preventDefault();
        document.dispatchEvent(taken);
        expect(host.got).toEqual([{ mode: 'view' }, 'close', 'close']);
    });

    it('moves the editor between a window and the page where the host says where it is, and draws nothing otherwise', () => {
        expect(q('cms-editor-bar-opening')).toBeNull();
        host.opening.set('content');
        fixture.detectChanges();
        const button = q('cms-editor-bar-opening') as HTMLButtonElement;
        expect([button.getAttribute('aria-pressed'), button.getAttribute('aria-label')]).toEqual(['false', 'Open in a window']);
        button.click();
        host.opening.set('window');
        fixture.detectChanges();
        expect([button.getAttribute('aria-pressed'), button.getAttribute('aria-label')]).toEqual(['true', 'Back into the page']);
        expect(host.got).toEqual(['toggle-opening']);
    });

    it('draws where the file lives before its name, where the host gives it, and hands a chosen link to the host', () => {
        expect(q('cms-editor-bar-trail'), 'no trail given, none drawn').toBeNull();
        host.trail.set([{ label: 'Home', href: '/workspace' }, { label: 'Documents', href: '/workspace/documents' }, { label: 'Plans', href: '/workspace/documents/Plans' }]);
        fixture.detectChanges();
        const trail = q('cms-editor-bar-trail')!;
        const links = Array.from(trail.querySelectorAll('a'));
        expect(links.map((a) => a.textContent!.trim())).toEqual(['Home', 'Documents', 'Plans']);
        expect(links.map((a) => a.getAttribute('href'))).toEqual(['/workspace', '/workspace/documents', '/workspace/documents/Plans']);
        expect(trail.compareDocumentPosition(q('cms-editor-bar-name')!) & Node.DOCUMENT_POSITION_FOLLOWING, 'before the name').toBeTruthy();

        const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
        links[1]!.dispatchEvent(click);
        expect(click.defaultPrevented, 'the host follows it').toBe(true);
        const newTab = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true });
        links[2]!.addEventListener('click', (e) => e.preventDefault());
        links[2]!.dispatchEvent(newTab);
        expect(host.chosen, 'a click for a new tab is left to the browser').toEqual(['/workspace/documents']);
    });

    it('as wide as a phone: no trail, the name stays', () => {
        const root = fixture.nativeElement as HTMLElement;
        root.style.cssText = 'display:block;width:360px';
        document.body.appendChild(root);
        host.trail.set([{ label: 'Home', href: '/workspace' }]);
        fixture.detectChanges();
        expect(getComputedStyle(q('cms-editor-bar-trail')!).display).toBe('none');
        expect(q('cms-editor-bar-name')!.getBoundingClientRect().width).toBeGreaterThan(0);
    });

    describe("the editor's own commands", () => {
        const ran: string[] = [];
        const COMMANDS: readonly HostedCommand[] = [
            { id: 'word', label: 'Download as Word', place: 'download', run: () => ran.push('word') },
            { id: 'pdf', label: 'Download as PDF', place: 'download', disabledReason: 'The file is being prepared.', run: () => ran.push('pdf') },
            { id: 'setup', label: 'Page setup', place: 'more', run: () => ran.push('setup') },
        ];
        const items = (): string[] => [...document.querySelectorAll('[data-test="split-menu"] .sb-item-label')].map(i => i.textContent!.trim());
        async function wide(px: number): Promise<void> {
            (fixture.nativeElement as HTMLElement).style.cssText = `display:block;width:${px}px`;
            for (let i = 0; i < 3; i++) {
                await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
                fixture.detectChanges();
            }
        }
        async function open(menu: string): Promise<void> {
            q(menu)!.querySelector<HTMLElement>('[data-test="split-arrow"]')!.click();
            fixture.detectChanges();
            await fixture.whenStable();
        }
        beforeEach(() => {
            ran.length = 0;
            document.body.appendChild(fixture.nativeElement as HTMLElement);
            host.commands.set(COMMANDS);
        });

        it('wide: the downloads in a menu of their own, nothing behind three dots', async () => {
            await wide(1000);
            expect(q('cms-editor-bar-more')).toBeNull();
            await open('cms-editor-bar-download');
            expect(items()).toEqual(['Download as Word', 'Download as PDF']);
            document.querySelector<HTMLElement>('[data-test="split-item-pdf"]')!.click();
            expect(ran, 'refused while it is being prepared').toEqual([]);
            document.querySelector<HTMLElement>('[data-test="split-item-word"]')!.click();
            expect(ran).toEqual(['word']);
            expect(host.got).toEqual([]);
        });

        it('narrow: one menu beside Close with everything, inside the width of a phone', async () => {
            await wide(360);
            expect(q('cms-editor-bar-download')).toBeNull();
            const root = fixture.nativeElement as HTMLElement;
            expect(q('cms-editor-bar-more')!.nextElementSibling).toBe(q('cms-editor-bar-close'));
            expect(root.querySelectorAll('.bi-three-dots, .bi-three-dots-vertical')).toHaveLength(1);
            expect(q('cms-editor-bar-close')!.getBoundingClientRect().right).toBeLessThanOrEqual(root.getBoundingClientRect().right);
            expect(q('cms-editor-bar-name')!.getBoundingClientRect().width, 'room for the name').toBeGreaterThan(40);
            expect(q('cms-editor-bar')!.getBoundingClientRect().height, 'one row').toBeLessThan(60);
            await open('cms-editor-bar-more');
            expect(items()).toEqual(['Download as Word', 'Download as PDF', 'Page setup', 'Save and close', 'Save as...']);
            document.querySelector<HTMLElement>('[data-test="split-item-setup"]')!.click();
            expect(ran).toEqual(['setup']);
        });

        it('an editor without commands has no Download menu', async () => {
            host.commands.set([]);
            await wide(1000);
            expect(q('cms-editor-bar-download')).toBeNull();
        });
    });

    it('a file nothing opens has no Save, only Close', () => {
        host.state.set(openEditor({ ...FACTS, rights: { read: false, write: false } }));
        fixture.detectChanges();
        expect(q('cms-editor-bar-save')).toBeNull();
        expect(q('cms-editor-bar-close')).not.toBeNull();
    });

    it('as wide as a phone: the name and Close on one line inside it (no Save in view only), and why it is read only on the next', () => {
        const root = fixture.nativeElement as HTMLElement;
        root.style.cssText = 'display:block;width:360px';
        document.body.appendChild(root);
        host.state.set(openEditor({ ...FACTS, name: 'A very long name of a document that nobody shortened.docx', rights: { read: true, write: false } }));
        fixture.detectChanges();
        const box = (t: string): DOMRect => q(t)!.getBoundingClientRect();
        const edge = root.getBoundingClientRect().right;
        expect(box('cms-editor-bar-close').right).toBeLessThanOrEqual(edge);
        expect(box('cms-editor-bar-close').width).toBeGreaterThanOrEqual(40);
        expect(box('cms-editor-bar-name').right).toBeLessThanOrEqual(box('cms-editor-bar-close').left);
        expect(q('cms-editor-bar-save')).toBeNull();
        const reason = q('cms-editor-bar-reason')!;
        expect(reason.textContent!.trim()).toBe('View only: you can\'t edit this file.');
        expect(reason.getBoundingClientRect().top).toBeGreaterThanOrEqual(box('cms-editor-bar-close').bottom - 1);
        expect(reason.getBoundingClientRect().right).toBeLessThanOrEqual(edge);
    });
});
