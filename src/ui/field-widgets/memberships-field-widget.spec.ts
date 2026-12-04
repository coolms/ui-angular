import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { NgxsModule } from '@ngxs/store';
import { AuthState } from '@coolms/core-angular';

import {
    MembershipsFieldWidgetComponent,
    UNKNOWN_GROUP,
    UNNAMED_GROUP,
    type MembershipChoice,
    type MembershipsValue,
} from './memberships-field-widget.component';

const URL = '/api/v1/auth/group-choices';
const ADMIN = '0190a000-0000-7000-8000-00000000a0a0';
const EDITORS = '0190a000-0000-7000-8000-000000000e0e';
const MARKETING = '0190a000-0000-7000-8000-0000000000f0';
const GONE = '0190a000-0000-7000-8000-00000000dead';
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** 120 assignable groups besides these: more than any list page, all offered. */
function choices(): MembershipChoice[] {
    const many = Array.from({ length: 120 }, (_, i) => ({
        id: `0190a000-0000-7000-8000-${String(i).padStart(12, '0')}`,
        label: `Team ${String(i).padStart(3, '0')}`, name: `team-${i}`, unnamed: false, description: null, admin: false, elevation: false,
    }));
    return [
        { id: ADMIN, label: 'Administrators', name: 'admin', unnamed: false, description: 'Every right in the console.', admin: true, elevation: true },
        { id: MARKETING, label: 'Marketing', name: 'marketing', unnamed: false, description: null, admin: false, elevation: false },
        { id: EDITORS, label: 'Editors', name: 'editors', unnamed: false, description: null, admin: false, elevation: false },
        ...many,
    ];
}

@Component({
    standalone: true,
    imports: [MembershipsFieldWidgetComponent],
    template: `<app-memberships-field-widget [value]="value()" [config]="config" [disabled]="false" [valueChange]="onChange" />`,
})
class Host {
    readonly value = signal<unknown>({ groupIds: [MARKETING, GONE, EDITORS], primaryGroupId: EDITORS });
    readonly config = { dataSource: { url: URL } };
    readonly emitted: MembershipsValue[] = [];
    readonly onChange = (v: unknown): void => { this.emitted.push(v as MembershipsValue); this.value.set(v); };
}

describe('MembershipsFieldWidgetComponent: a person\'s groups by label, the admin group apart, one primary', () => {
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule, NgxsModule.forRoot([AuthState]), Host],
        });
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    function open(body: object = choices()): { f: ReturnType<typeof TestBed.createComponent<Host>>; el: HTMLElement } {
        const f = TestBed.createComponent(Host);
        f.detectChanges();
        const req = http.expectOne(URL);
        expect(req.request.method).toBe('GET');
        req.flush(body);
        f.detectChanges();
        return { f, el: f.nativeElement as HTMLElement };
    }

    /** Each chip's label, without the primary mark. */
    const chips = (el: HTMLElement): string[] =>
        [...el.querySelectorAll('[data-test="memberships-chip"]')].map(c => {
            const copy = c.cloneNode(true) as HTMLElement;
            copy.querySelector('[data-test="memberships-primary-mark"]')?.remove();
            return (copy.textContent ?? '').trim();
        });

    it('reads every choosable group once, unpaged, and offers each one the person is not in', () => {
        const { f } = open();
        const w = f.debugElement.children[0].componentInstance as MembershipsFieldWidgetComponent;
        expect(w.addable().length).withContext('120 teams, none cut by a page').toBe(120);
        expect(w.addable().some(o => o.id === ADMIN)).withContext('the admin group is not offered among the others').toBeFalse();
    });

    it('draws the memberships by label, sorted, never an id; one the choices do not name is "Unknown group", last', () => {
        const { el } = open();
        expect(chips(el)).toEqual(['Editors', 'Marketing', UNKNOWN_GROUP]);
        expect(el.textContent ?? '').not.toMatch(UUID);
    });

    it('draws the admin group apart, with the lock after its label, and not among the chips', () => {
        const { f, el } = open();
        const admin = el.querySelector('[data-test="memberships-admin"]')!;
        expect(admin).not.toBeNull();
        const label = admin.querySelector('.mfw__admin-label')!;
        const lock = admin.querySelector('[data-test="memberships-admin-lock"]')!;
        expect(label.textContent?.trim()).toBe('Administrators');
        expect(label.compareDocumentPosition(lock) & Node.DOCUMENT_POSITION_FOLLOWING).withContext('the lock comes after the label').toBeTruthy();
        (admin.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
        f.detectChanges();
        expect(f.componentInstance.emitted.at(-1)!.groupIds).toContain(ADMIN);
        expect(chips(el)).not.toContain('Administrators');
    });

    it('the primary is chosen explicitly among the memberships, and removing it leaves none chosen and asks', () => {
        const { f, el } = open();
        const radios = (): HTMLInputElement[] => [...el.querySelectorAll<HTMLInputElement>('[data-test="memberships-primary"] input[type="radio"]')];
        expect(radios().length).toBe(3);
        expect(radios().find(r => r.checked)?.value).toBe(EDITORS);
        radios().find(r => r.value === MARKETING)!.click();
        f.detectChanges();
        expect(f.componentInstance.emitted.at(-1)).toEqual({ groupIds: [MARKETING, GONE, EDITORS], primaryGroupId: MARKETING });

        const remove = [...el.querySelectorAll<HTMLButtonElement>('.mfw__chip-remove')].find(b => b.getAttribute('aria-label') === 'Remove Marketing')!;
        remove.click();
        f.detectChanges();
        expect(f.componentInstance.emitted.at(-1)).toEqual({ groupIds: [GONE, EDITORS], primaryGroupId: null });
        expect(el.querySelector('[data-test="memberships-primary-ask"]')?.textContent?.trim()).toBe('Choose the primary group.');
    });

    it('the primary is shown among the memberships with a mark in words, on its chip only, and moves with the choice', () => {
        const { f, el } = open();
        const marked = (): string[] => [...el.querySelectorAll('[data-test="memberships-primary-mark"]')]
            .map(m => (m.closest('[data-test="memberships-chip"], [data-test="memberships-admin"]')?.textContent ?? '').replace('Primary', '').trim());
        expect(marked()).toEqual(['Editors']);
        [...el.querySelectorAll<HTMLInputElement>('[data-test="memberships-primary"] input[type="radio"]')].find(r => r.value === MARKETING)!.click();
        f.detectChanges();
        expect(marked()).toEqual(['Marketing']);
    });

    it('the admin group as primary is marked in its own row', () => {
        const f = TestBed.createComponent(Host);
        f.componentInstance.value.set({ groupIds: [ADMIN, EDITORS], primaryGroupId: ADMIN });
        f.detectChanges();
        http.expectOne(URL).flush(choices());
        f.detectChanges();
        const el = f.nativeElement as HTMLElement;
        expect(el.querySelector('[data-test="memberships-admin"] [data-test="memberships-primary-mark"]')).not.toBeNull();
        expect(el.querySelectorAll('[data-test="memberships-primary-mark"]').length).toBe(1);
    });

    it('adding the first group does not choose it as primary', () => {
        const f = TestBed.createComponent(Host);
        f.componentInstance.value.set({ groupIds: [], primaryGroupId: null });
        f.detectChanges();
        http.expectOne(URL).flush(choices());
        f.detectChanges();
        const w = f.debugElement.children[0].componentInstance as MembershipsFieldWidgetComponent;
        w.add(EDITORS);
        f.detectChanges();
        expect(f.componentInstance.emitted.at(-1)).toEqual({ groupIds: [EDITORS], primaryGroupId: null });
    });

    it('a group without a label is "Unnamed group", its key only in the tooltip; one the server cannot resolve is "Unknown group"', () => {
        const { el } = open([{ id: EDITORS, label: null, name: 'editors-key', admin: false, elevation: false }]);
        expect(el.textContent ?? '').not.toMatch(UUID);
        expect(el.textContent ?? '').withContext('the key is never text').not.toContain('editors-key');
        expect(chips(el)).toEqual([UNNAMED_GROUP, UNKNOWN_GROUP, UNKNOWN_GROUP]);
        const unnamed = [...el.querySelectorAll<HTMLElement>('[data-test="memberships-chip"]')][0];
        expect(unnamed.getAttribute('title')).toBe('editors-key');
        const unknown = [...el.querySelectorAll<HTMLElement>('[data-test="memberships-chip"]')][1];
        expect(unknown.getAttribute('title')).toBeNull();
    });

    it('the admin group offered as primary carries the same lock as the admin membership', () => {
        const f = TestBed.createComponent(Host);
        f.componentInstance.value.set({ groupIds: [ADMIN, EDITORS], primaryGroupId: EDITORS });
        f.detectChanges();
        http.expectOne(URL).flush(choices());
        f.detectChanges();
        const el = f.nativeElement as HTMLElement;
        const rows = [...el.querySelectorAll<HTMLElement>('[data-test="memberships-primary"] label')];
        const admin = rows.find(r => r.textContent?.includes('Administrators'))!;
        const editors = rows.find(r => r.textContent?.includes('Editors'))!;
        expect(admin.querySelector('[data-test="memberships-primary-lock"]')).not.toBeNull();
        expect(editors.querySelector('[data-test="memberships-primary-lock"]')).toBeNull();
    });

    it('the choices not read: the reason in place, with Retry that reads them again', () => {
        const f = TestBed.createComponent(Host);
        f.detectChanges();
        http.expectOne(URL).flush('no', { status: 500, statusText: 'Server Error' });
        f.detectChanges();
        const el = f.nativeElement as HTMLElement;
        expect(el.querySelector('[data-test="memberships-failed"]')).not.toBeNull();
        (el.querySelector('[data-test="memberships-failed"] button') as HTMLButtonElement).click();
        http.expectOne(URL).flush(choices());
        f.detectChanges();
        expect(chips(el)).toEqual(['Editors', 'Marketing', UNKNOWN_GROUP]);
    });

    it('the chips are the neutral grey set: the surface-muted fill, the border, the body text', () => {
        const root = document.documentElement.style;
        root.setProperty('--cms-surface-muted', 'rgb(1, 2, 3)');
        root.setProperty('--cms-border', 'rgb(4, 5, 6)');
        root.setProperty('--cms-text', 'rgb(7, 8, 9)');
        const { el } = open();
        const chip = getComputedStyle(el.querySelector('[data-test="memberships-chip"]')!);
        expect(chip.backgroundColor).toBe('rgb(1, 2, 3)');
        expect(chip.borderTopColor).toBe('rgb(4, 5, 6)');
        expect(chip.color).toBe('rgb(7, 8, 9)');
        root.removeProperty('--cms-surface-muted'); root.removeProperty('--cms-border'); root.removeProperty('--cms-text');
    });
});
