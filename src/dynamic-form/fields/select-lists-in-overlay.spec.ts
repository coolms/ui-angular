import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FormControl, FormGroup } from '@angular/forms';
import type { FieldItem } from '@coolms/core-angular';
import { SelectTreeComponent } from './select-tree.component';
import { SelectFieldComponent } from './select-field.component';

/**
 * A select in a dialog (the tree select, and the select field's searchable list): its list opens above the dialog, in the overlay layer, and is never clipped by the
 * dialog's scrolling body. The host below is such a body: short, and scrolling what it holds.
 */
describe('SelectTreeComponent -- the list opens above a dialog', () => {
    @Component({
        selector: 'spec-dialog-body',
        standalone: true,
        imports: [SelectTreeComponent],
        template: `<div class="body" style="height:120px; overflow:auto"><app-select-tree [item]="item()" [formGroup]="form" /></div>`,
    })
    class SpecDialogBody {
        readonly form = new FormGroup({ parentId: new FormControl<string | null>(null) });
        readonly item = signal({
            alias: 'parentId', label: 'Parent Node', type: 'relation',
            relation: { cardinality: 'one', dataSource: { url: '/api/v1/navi/nodes', bindValue: '@id', bindLabel: 'label', loading: 'eager' } },
        } as unknown as FieldItem);
    }

    it('draws its list in the overlay layer, outside the scrolling body, and closes it on a choice', () => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
        const fixture = TestBed.createComponent(SpecDialogBody);
        fixture.detectChanges();
        TestBed.inject(HttpTestingController).expectOne('/api/v1/navi/nodes').flush({
            member: [{ '@id': '/n/login', label: 'Login (/login)' }, { '@id': '/n/mail', label: 'Mail (/mail)' }],
        });
        fixture.detectChanges();

        const body = (fixture.nativeElement as HTMLElement).querySelector('.body')!;
        (body.querySelector('button.form-select') as HTMLButtonElement).click();
        fixture.detectChanges();

        const panel = document.querySelector('.cdk-overlay-container [data-part="select-tree-panel"]');
        expect(panel, 'the list is drawn in the overlay layer').not.toBeNull();
        expect(body.contains(panel), 'the list is not inside the scrolling body').toBe(false);
        expect(body.querySelector('input[type="text"]'), 'no search field left inside the body').toBeNull();

        const choice = Array.from(panel!.querySelectorAll('button')).find(b => (b.textContent ?? '').includes('Mail'))!;
        choice.click();
        fixture.detectChanges();
        expect(fixture.componentInstance.form.value.parentId).toBe('/n/mail');
        expect(document.querySelector('.cdk-overlay-container [data-part="select-tree-panel"]')).toBeNull();
    });
});

describe('SelectFieldComponent -- its searchable list opens above a dialog', () => {
    @Component({
        selector: 'spec-dialog-body-select',
        standalone: true,
        imports: [SelectFieldComponent],
        template: `<div class="body" style="height:120px; overflow:auto"><app-select-field [item]="item()" [formGroup]="form" /></div>`,
    })
    class SpecDialogBodySelect {
        readonly form = new FormGroup({ kind: new FormControl<string | null>(null) });
        // More than eight options: the field draws its own searchable list, not the native one.
        readonly item = signal({
            alias: 'kind', label: 'Kind', type: 'select',
            dataSource: { type: 'static', options: Array.from({ length: 9 }, (_, i) => ({ value: `k${i}`, label: `Kind ${i}` })) },
        } as unknown as FieldItem);
    }

    it('draws its list in the overlay layer, outside the scrolling body', () => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
        const fixture = TestBed.createComponent(SpecDialogBodySelect);
        fixture.detectChanges();

        const body = (fixture.nativeElement as HTMLElement).querySelector('.body')!;
        (body.querySelector('button.form-select') as HTMLButtonElement).click();
        fixture.detectChanges();

        const panel = document.querySelector('.cdk-overlay-container [data-part="select-field-panel"]');
        expect(panel, 'the list is drawn in the overlay layer').not.toBeNull();
        expect(body.contains(panel), 'the list is not inside the scrolling body').toBe(false);
        expect(panel!.querySelectorAll('[data-opt-index]').length).toBe(9);
    });
});
