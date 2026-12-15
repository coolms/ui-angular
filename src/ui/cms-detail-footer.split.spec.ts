import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { NaviGraphService, type LayoutHeaderAction } from '@coolms/core-angular';
import { CmsDetailFooterComponent } from './cms-detail-footer.component';
import { LayoutActionsService } from './layout-actions.service';
import type { ToolbarAction } from './page-toolbar.component';

@Component({
    standalone: true,
    imports: [CmsDetailFooterComponent],
    template: `<cms-detail-footer [actions]="actions()" (actionClick)="got.push($event)" />`,
})
class HostComponent {
    readonly actions = signal<ToolbarAction[]>([]);
    readonly got: string[] = [];
}

/**
 * A layout action declared split (Save, with Save and close behind its arrow) is drawn by the detail footer as the
 * split button: its face acts, each entry acts with its own id and its own conditions. Entries come only with split,
 * so no bar meets a menu it was not asked for.
 */
describe('a split layout action', () => {
    const SAVE: LayoutHeaderAction = {
        id: 'save', label: 'Save', icon: 'check-lg', primary: true,
        disabledWhen: { field: '_canSave', op: 'eq', value: false },
        split: true,
        entries: [{ id: 'save_close', label: 'Save and close', disabledWhen: { field: '_canSave', op: 'eq', value: false } }],
    };
    let fixture: ComponentFixture<HostComponent>;
    let resolve: (actions: LayoutHeaderAction[], context: Record<string, unknown>) => ToolbarAction[];

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{
                provide: NaviGraphService,
                useValue: {
                    matchesShowWhen: (c: { field: string; op: string; value: unknown } | undefined, ctx: Record<string, unknown>) =>
                        c === undefined ? true : ctx[c.field] === c.value,
                },
            }],
        });
        const svc = TestBed.inject(LayoutActionsService);
        resolve = (actions, context) => svc.resolve(actions, context);
        fixture = TestBed.createComponent(HostComponent);
    });

    const draw = (actions: ToolbarAction[]): void => {
        fixture.componentInstance.actions.set(actions);
        fixture.detectChanges();
    };
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

    it('resolves its entries with their own conditions, and only when split', () => {
        const [save] = resolve([SAVE], { _canSave: true });
        expect(save!.split).toBe(true);
        expect(save!.entries).toEqual([expect.objectContaining({ id: 'save_close', label: 'Save and close', disabled: false })]);
        expect(resolve([SAVE], { _canSave: false })[0]!.entries![0]!.disabled).toBe(true);
        const [plain] = resolve([{ ...SAVE, split: false }], { _canSave: true });
        expect(plain!.split).toBeUndefined();
        expect(plain!.entries).toBeUndefined();
    });

    it('is drawn as the split button: the face saves, the entry saves and closes', async () => {
        draw(resolve([SAVE], { _canSave: true }));
        const split = root().querySelector('cms-split-button')!;
        expect(split).not.toBeNull();
        expect(root().querySelectorAll('button.cms-btn').length).toBe(0);
        (split.querySelector('[data-test="split-primary"]') as HTMLButtonElement).click();
        expect(fixture.componentInstance.got).toEqual(['save']);
        (split.querySelector('[data-test="split-arrow"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        await fixture.whenStable();
        await new Promise(r => setTimeout(r, 0));
        const item = document.querySelector('[data-test="split-item-save_close"]') as HTMLElement;
        expect(item.textContent).toContain('Save and close');
        item.click();
        expect(fixture.componentInstance.got).toEqual(['save', 'save_close']);
    });

    it('a plain action stays a plain button', () => {
        draw(resolve([{ id: 'back', label: 'Back', icon: 'arrow-left' }], {}));
        expect(root().querySelector('cms-split-button')).toBeNull();
        expect(root().querySelectorAll('button.cms-btn').length).toBe(1);
    });
});
