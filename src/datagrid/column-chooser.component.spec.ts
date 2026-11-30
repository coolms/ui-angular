import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ColumnChooserComponent } from './column-chooser.component';
import type { DataGridColumnDef } from './datagrid.types';

const COLUMNS = [
    { field: 'name', label: 'Name', required: true },
    { field: 'email', label: 'Email', hideable: true },
    { field: 'phone', label: 'Phone', hideable: true },
] as unknown as ReadonlyArray<DataGridColumnDef>;

/** The grid's toolbar inside a box that clips, near the window's bottom edge. */
@Component({
    standalone: true,
    imports: [ColumnChooserComponent],
    template: `<div class="clip" style="position: fixed; right: 20px; bottom: 10px; width: 300px; height: 40px; overflow: hidden; text-align: right">
                   <coolms-column-chooser [columns]="columns" [visibleFields]="visible" /></div>`,
})
class InGrid {
    readonly columns = COLUMNS;
    readonly visible = ['name', 'email'];
}

describe('ColumnChooserComponent: where its panel floats', () => {
    beforeEach(() => TestBed.configureTestingModule({ imports: [InGrid] }));

    it('floats its panel above the page, never cut off by the grid, above the button with no room below, its end at the button\'s end', async () => {
        const f = TestBed.createComponent(InGrid);
        document.body.appendChild(f.nativeElement);
        f.detectChanges();
        const host = f.nativeElement as HTMLElement;
        const button = host.querySelector<HTMLButtonElement>('coolms-column-chooser button')!;
        button.click();
        f.detectChanges();
        await f.whenStable();
        f.detectChanges();
        const panel = document.querySelector<HTMLElement>('.column-chooser-panel');
        expect(panel).withContext('the panel is drawn').not.toBeNull();
        expect(host.querySelector('.clip')!.contains(panel)).withContext('not inside the grid\'s box').toBeFalse();
        expect(panel!.closest('.cdk-overlay-container')).withContext('in the overlay layer').not.toBeNull();
        const r = panel!.getBoundingClientRect();
        const b = button.getBoundingClientRect();
        expect(r.bottom).withContext('above the button: there is no room below it').toBeLessThanOrEqual(b.top + 1);
        expect(r.top).withContext('whole in the window').toBeGreaterThanOrEqual(0);
        expect(Math.abs(r.right - b.right)).withContext('its end at the button\'s end').toBeLessThanOrEqual(1);

        panel!.querySelector<HTMLElement>('.column-chooser-header')!.click();
        f.detectChanges();
        expect(document.querySelector('.column-chooser-panel')).withContext('a press inside the panel keeps it open').not.toBeNull();
        document.body.click();
        f.detectChanges();
        expect(document.querySelector('.column-chooser-panel')).withContext('a press outside closes it').toBeNull();
        host.remove();
    });
});
