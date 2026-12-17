import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { changed, openEditor, type EditorFacts, type EditorShellState } from '@coolms/ui-client';
import { CmsEditorBarComponent, type EditorBarCommand } from './cms-editor-bar.component';

const FACTS: EditorFacts = {
    path: '/home/u/Offer.docx', name: 'Offer.docx',
    rights: { read: true, write: true }, opensWith: { editor: 'document', viewer: null }, version: 'v1',
};

@Component({
    standalone: true,
    imports: [CmsEditorBarComponent],
    template: `<cms-editor-bar [state]="state()" (pressed)="got.push($event)" />`,
})
class HostComponent {
    readonly state = signal<EditorShellState>(openEditor(FACTS));
    readonly got: EditorBarCommand[] = [];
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

    it('a file nothing opens has no Save, only Close', () => {
        host.state.set(openEditor({ ...FACTS, rights: { read: false, write: false } }));
        fixture.detectChanges();
        expect(q('cms-editor-bar-save')).toBeNull();
        expect(q('cms-editor-bar-close')).not.toBeNull();
    });

    it('as wide as a phone: the name, Save and Close on one line inside it, and why it is read only on the next', () => {
        const root = fixture.nativeElement as HTMLElement;
        root.style.cssText = 'display:block;width:360px';
        document.body.appendChild(root);
        host.state.set(openEditor({ ...FACTS, name: 'A very long name of a document that nobody shortened.docx', rights: { read: true, write: false } }));
        fixture.detectChanges();
        const box = (t: string): DOMRect => q(t)!.getBoundingClientRect();
        const edge = root.getBoundingClientRect().right;
        expect(box('cms-editor-bar-close').right).toBeLessThanOrEqual(edge);
        expect(box('cms-editor-bar-close').width).toBeGreaterThanOrEqual(40);
        expect(box('cms-editor-bar-name').right).toBeLessThanOrEqual(box('cms-editor-bar-save').left);
        const reason = q('cms-editor-bar-reason')!;
        expect(reason.textContent!.trim()).toBe('View only: you can\'t edit this file.');
        expect(reason.getBoundingClientRect().top).toBeGreaterThanOrEqual(box('cms-editor-bar-close').bottom - 1);
        expect(reason.getBoundingClientRect().right).toBeLessThanOrEqual(edge);
    });
});
