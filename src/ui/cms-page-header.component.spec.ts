import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { ErrorHandlerService } from '@coolms/core-angular';

import { ContextMenuComponent } from '../context-menu/context-menu.component';
import { ContextMenuService } from '../context-menu/context-menu.service';
import { CmsPageHeaderComponent } from './cms-page-header.component';
import type { ToolbarAction } from './page-toolbar.component';

@Component({
    standalone: true,
    imports: [CmsPageHeaderComponent, ContextMenuComponent],
    template: `
        <div style="width: 1200px">
            <cms-page-header title="Chat" icon="chat-dots" [subtitle]="subtitle()" [actions]="actions()"
                             [backLabel]="backLabel()" (back)="backs = backs + 1"
                             (actionClick)="chosen.push($event)">
                <span header-meta data-test="meta">draft</span>
                <span header-actions data-test="status">Online</span>
            </cms-page-header>
        </div>
        <p data-test="content">content</p>
        <coolms-context-menu />
    `,
})
class HostComponent {
    readonly subtitle = signal('');
    readonly backLabel = signal('');
    backs = 0;
    readonly actions = signal<ToolbarAction[]>([
        { id: 'import', icon: 'upload', label: 'Import', disabled: true, refusal: 'An import is running.' },
        { id: 'new-chat', icon: 'plus-lg', label: 'New chat', primary: true },
        { id: 'settings', icon: 'gear', label: 'Settings' },
    ]);
    readonly chosen: string[] = [];
}

describe('CmsPageHeaderComponent', () => {
    let f: ComponentFixture<HostComponent>;
    const el = (): HTMLElement => f.nativeElement as HTMLElement;
    const q = <T extends HTMLElement = HTMLElement>(s: string): T => el().querySelector<T>(s)!;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: Store, useValue: { selectSnapshot: () => null } },
            ],
        });
        f = TestBed.createComponent(HostComponent);
        document.body.appendChild(f.nativeElement);
        f.detectChanges();
    });
    afterEach(() => {
        TestBed.inject(ContextMenuService).close();
        el().remove();
    });

    it('is a full-width band: its surface, 52px at least, 20px in from each side, a rule under it', () => {
        const band = q('.page-header');
        const css = getComputedStyle(band);
        expect(band.getBoundingClientRect().width).toBe(1200);
        expect(css.minHeight).toBe('52px');
        expect(css.paddingLeft).toBe('20px');
        expect(css.paddingRight).toBe('20px');
        expect(css.borderBottomStyle).toBe('solid');
        expect(css.borderBottomWidth).toBe('1px');
        expect(css.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
        expect(q('[data-test="content"]').getBoundingClientRect().top).toBeGreaterThanOrEqual(band.getBoundingClientRect().bottom);
    });

    it('draws the icon and title on the left with the meta beside the title, the actions on the right', () => {
        const title = q('.page-header__title');
        expect(title.querySelector('.bi-chat-dots')).not.toBeNull();
        expect(title.querySelector('h1')!.textContent!.trim()).toBe('Chat');
        expect(title.querySelector('[data-test="meta"]')).not.toBeNull();
        const band = q('.page-header');
        const actions = q('.page-header__actions');
        expect(band.lastElementChild).withContext('the actions close the band').toBe(actions);
        expect(title.getBoundingClientRect().left - band.getBoundingClientRect().left).toBe(20);
        // On the title's line at any width, at the band's right edge.
        expect(getComputedStyle(band).flexWrap).toBe('nowrap');
        expect(band.getBoundingClientRect().right - actions.getBoundingClientRect().right).toBeCloseTo(20, 0);
    });

    it('the actions are the projected status, then the others as buttons, then the one primary filled; no More while they fit', () => {
        const actions = q('.page-header__actions');
        const drawn = (n: Element): boolean => n.getClientRects().length > 0;
        const order = [...actions.querySelectorAll('[data-test="status"], [data-action]')].filter(drawn)
            .map((n) => n.getAttribute('data-test') ?? n.getAttribute('data-action-id') ?? n.getAttribute('data-action'));
        expect(order).toEqual(['status', 'import', 'settings', 'new-chat']);
        const primary = q<HTMLButtonElement>('[data-action="primary"]');
        expect(primary.classList).toContain('cms-btn-primary');
        expect(primary.textContent!.trim()).toBe('New chat');
        expect(actions.querySelectorAll('.cms-btn-primary').length).withContext('one filled button').toBe(1);
    });

    it('each action emits its id; a disabled one stays, its reason its tooltip, and emits nothing', () => {
        q('[data-action="primary"]').click();
        q('[data-action-id="settings"]').click();
        const imp = q<HTMLButtonElement>('[data-action-id="import"]');
        expect(imp.getAttribute('aria-disabled')).toBe('true');
        expect(imp.title).toBe('An import is running.');
        imp.click();
        expect(f.componentInstance.chosen).toEqual(['new-chat', 'settings']);
    });

    it('a way back is drawn before the title, never in the row of actions, named by its label, and says it was chosen', () => {
        expect(el().querySelector('[data-part="back"]')).withContext('none without a label').toBeNull();
        f.componentInstance.backLabel.set('Back to chats');
        f.detectChanges();
        const back = q<HTMLButtonElement>('[data-part="back"]');
        expect(back.getAttribute('aria-label')).toBe('Back to chats');
        expect(back.title).toBe('Back to chats');
        expect(q('.page-header__actions').contains(back)).withContext('not one of the actions').toBeFalse();
        expect(back.compareDocumentPosition(q('[data-section-title]')) & Node.DOCUMENT_POSITION_FOLLOWING).withContext('before the title').toBeTruthy();
        back.click();
        expect(f.componentInstance.backs).toBe(1);
        expect(f.componentInstance.chosen).withContext('no action emitted').toEqual([]);
    });

    it('no primary and no More without actions; the band stays', () => {
        f.componentInstance.actions.set([]);
        f.detectChanges();
        expect(el().querySelector('[data-action]')).toBeNull();
        expect(getComputedStyle(q('.page-header')).borderBottomStyle).toBe('solid');
    });

    it('a subtitle sits beside the title on a wide header, after a dot', () => {
        f.componentInstance.subtitle.set('Talk to your team');
        f.detectChanges();
        const band = q('.page-header');
        expect(band.classList).toContain('page-header--with-subtitle');
        const sub = q('.page-header__subtitle');
        expect(sub.textContent!.trim()).toBe('Talk to your team');
        const title = q('.page-header__title');
        expect(sub.getBoundingClientRect().left).toBeGreaterThan(title.getBoundingClientRect().right);
        expect(getComputedStyle(sub, '::before').content).toContain('·');
    });
});
