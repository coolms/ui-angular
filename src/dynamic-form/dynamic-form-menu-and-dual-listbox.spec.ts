import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { of } from 'rxjs';
import { FieldItem, FormAction, FormRenderDefinition } from '@coolms/core-angular';

import { DynamicFormComponent } from './dynamic-form.component';
import { FormRenderService } from './form-render.service';

/**
 * A form's declared action can carry a menu of further actions: drawn as a split button, the action one press and
 * the rest behind its arrow; a menu item sends the form with the action's name set to the item's id. A Dual Listbox
 * field chooses many values from its data source; its value is the list chosen, in each option's own type.
 */
describe('DynamicFormComponent: an action menu and a Dual Listbox', () => {
    let fixture: ComponentFixture<DynamicFormComponent>;
    let sent: Record<string, unknown>[];

    const groups: FieldItem = {
        alias: 'groups',
        type: 'dualListbox',
        label: 'Groups',
        required: true,
        readonly: false,
        locked: false,
        private: false,
        validators: [{ type: 'NotBlank' } as never],
        dataSource: {
            type: 'static',
            multiple: true,
            widget: 'dual-listbox',
            loading: 'eager',
            options: [{ value: 'sales', label: 'Sales' }, { value: 7, label: 'Office' }, { value: 'design', label: 'Design' }],
        } as never,
    } as FieldItem;

    const save: FormAction = {
        type: 'submit', label: 'Save', name: '_save', variant: 'primary',
        menu: [{ id: 'save_close', label: 'Save and close' }, { id: 'save_as', label: 'Save as' }],
    };
    const plain: FormAction = { type: 'button', label: 'Back', name: '_back', variant: 'secondary' };

    function mount(actions: FormAction[]): DynamicFormComponent {
        const def: FormRenderDefinition = {
            id: 'demo_split', context: 'create', layout: [{ type: 'groups' }], items: [groups], actions,
        };
        TestBed.configureTestingModule({
            imports: [DynamicFormComponent],
            providers: [{ provide: FormRenderService, useValue: { fetch: () => of(def) } }],
        });
        fixture = TestBed.createComponent(DynamicFormComponent);
        fixture.componentRef.setInput('formId', 'demo_split');
        fixture.componentRef.setInput('context', 'create');
        fixture.componentRef.setInput('declaredActions', true);
        sent = [];
        fixture.componentInstance.submitted.subscribe((v) => sent.push(v));
        fixture.detectChanges();
        return fixture.componentInstance;
    }

    const el = (): HTMLElement => fixture.nativeElement as HTMLElement;

    afterEach(() => fixture?.destroy());

    it('an action with a menu is a split button; one without stays a plain button', () => {
        mount([save, plain]);
        expect(el().querySelector('cms-split-button[data-action="_save"]')).not.toBeNull();
        expect(el().querySelector('[data-test="split-primary"]')!.textContent!.trim()).toBe('Save');
        const back = el().querySelector<HTMLButtonElement>('button[name="_back"]');
        expect(back).not.toBeNull();
        expect(back!.closest('cms-split-button')).toBeNull();
    });

    it('the Dual Listbox lists its options; its value is the list chosen, each in its own type', () => {
        const form = mount([save]);
        const listed = [...el().querySelectorAll('[data-field="groups"] [role="option"]')].map((n) => n.textContent!.trim());
        expect(listed.join(' ')).toContain('Sales');
        expect(listed.join(' ')).toContain('Office');

        form.getControl('groups')!.setValue(['sales', 7]);
        fixture.detectChanges();
        expect(form.getControl('groups')!.value).toEqual(['sales', 7]);
    });

    it('a Dual Listbox the server says is orderable offers Move up and Move down; one it does not, none', () => {
        mount([save]);
        expect(el().querySelector('[data-field="groups"] [data-move="up"]')).toBeNull();
        fixture.destroy();
        TestBed.resetTestingModule();
        const source = groups.dataSource as unknown as { widgetOptions?: Record<string, unknown> };
        source.widgetOptions = { orderable: true };
        try {
            mount([save]);
            expect(el().querySelector('[data-field="groups"] [data-move="up"]')).not.toBeNull();
        } finally {
            delete source.widgetOptions;
        }
    });

    it('nothing chosen in a required Dual Listbox: the form is not sent', () => {
        const form = mount([save]);
        form.runAction(save, null);
        expect(sent).toEqual([]);
        expect(form.getControl('groups')!.touched).toBe(true);
    });

    it('the primary sends the form; a menu item sends it with the action named by the item', () => {
        const form = mount([save]);
        form.getControl('groups')!.setValue(['design']);

        form.runAction(save, null);
        expect(sent.at(-1)).toEqual(expect.objectContaining({ groups: ['design'] }));
        expect(sent.at(-1)).not.toHaveProperty('_save');

        form.runAction(save, 'save_as');
        expect(sent.at(-1)).toEqual(expect.objectContaining({ groups: ['design'], _save: 'save_as' }));
    });
});
