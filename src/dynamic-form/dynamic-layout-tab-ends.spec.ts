import { Component, TemplateRef, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import type { FieldItem, LayoutNode } from '@coolms/core-angular';
import { DynamicLayoutComponent } from './dynamic-layout.component';
import { FormRenderService } from './form-render.service';

@Component({
    standalone: true,
    imports: [DynamicLayoutComponent],
    template: `
        <ng-template #status><section data-test="account-status">Account status</section></ng-template>
        <app-dynamic-layout [nodes]="nodes" [itemsMap]="items" [formGroup]="group" [tabEnds]="ends()" />
    `,
})
class HostComponent {
    readonly status = viewChild.required<TemplateRef<unknown>>('status');
    readonly field = (alias: string): FieldItem => ({
        alias, type: 'text', label: alias, required: false, readonly: false, locked: false, private: false, validators: [],
    } as FieldItem);
    readonly nodes: LayoutNode[] = [{
        type: 'tabs',
        children: [
            { type: 'tab', name: 'Profile', children: [{ type: 'name' }] },
            { type: 'tab', name: 'Groups', children: [{ type: 'groups' }] },
        ],
    }];
    readonly items = { name: this.field('name'), groups: this.field('groups') };
    readonly group = new FormGroup({ name: new FormControl(''), groups: new FormControl('') });
    readonly ends = (): Record<string, TemplateRef<unknown>> => ({ Profile: this.status() });
}

/** A host draws a section at the end of one tab, by the tab's name: in that tab's panel, after its fields, and nowhere else. */
describe('DynamicLayoutComponent -- what a host draws at the end of a tab', () => {
    it('draws it at the end of the named tab only', () => {
        TestBed.configureTestingModule({ imports: [HostComponent], providers: [{ provide: FormRenderService, useValue: {} }] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const panels = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[role="tabpanel"]')];
        expect(panels.length).toBe(2);
        const inProfile = panels[0].querySelector('[data-test="account-status"]');
        expect(inProfile).not.toBeNull();
        expect(panels[0].lastElementChild?.contains(inProfile!) || panels[0].lastElementChild === inProfile).toBe(true);
        expect(panels[1].querySelector('[data-test="account-status"]')).toBeNull();
    });
});
