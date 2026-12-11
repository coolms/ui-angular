import { vi } from 'vitest';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Store } from '@ngxs/store';
import { of } from 'rxjs';
import { ElevationService, ErrorHandlerService } from '@coolms/core-angular';

import { DynamicRecordListComponent } from '../dynamic-record/dynamic-record-list.component';
import { DynamicRecordService } from '../dynamic-record/dynamic-record.service';
import { RUNTIME_TYPES_PORT } from '../schema/runtime-types.port';
import { CmsListPageComponent } from './cms-list-page.component';
import { CmsPageHeaderComponent } from './cms-page-header.component';
import { CmsSectionHeaderComponent } from './cms-section-header.component';
import { CmsContextFrameComponent } from './context-frame/cms-context-frame.component';
import { ModalComponent } from './modal/modal.component';
import { CmsSectionHeadComponent } from './section-head/cms-section-head.component';
import { CmsSettingsPaneComponent } from './settings-shell/cms-settings-pane.component';
import { CmsSettingsShellComponent } from './settings-shell/cms-settings-shell.component';
import { ElevationRequiredComponent } from './state/elevation-required.component';
import { EmptyStateComponent } from './state/empty-state.component';
import { StateComponent } from './state/state.component';

@Component({
    standalone: true,
    imports: [CmsListPageComponent, CmsPageHeaderComponent, ModalComponent, CmsSettingsShellComponent, CmsSettingsPaneComponent,
        EmptyStateComponent, StateComponent, ElevationRequiredComponent, CmsSectionHeaderComponent, CmsContextFrameComponent,
        CmsSectionHeadComponent],
    template: `
        <cms-list-page title="Definitions" icon="journal-bookmark"><div class="inside">rows</div></cms-list-page>
        <cms-page-header title="Header" />
        <app-modal title="A dialog"><p>body</p></app-modal>
        <cms-settings-shell title="Settings" [sections]="[]">
            <cms-settings-pane title="Page cache" settingKey="web.page_cache" />
        </cms-settings-shell>
        <app-empty-state title="Nothing here" />
        <cms-state kind="empty" title="Nothing yet" />
        <cms-elevation-required title="Needs an elevated session" />
        <cms-section-header title="A section" />
        <cms-context-frame title="Preview" />
        <cms-section-head title="A head" />
    `,
})
class HostComponent {}

const TITLED = ['cms-list-page', 'cms-page-header', 'app-modal', 'cms-settings-shell', 'cms-settings-pane', 'app-empty-state', 'cms-state',
    'cms-elevation-required', 'cms-section-header', 'cms-context-frame', 'cms-section-head'];

const PROVIDERS = [
    provideRouter([]),
    { provide: HttpClient, useValue: { get: () => of([]) } },
    { provide: ErrorHandlerService, useValue: {} },
    { provide: Store, useValue: { selectSnapshot: () => null, select: () => of(null) } },
    { provide: ElevationService, useValue: { offerFor: () => of(false), elevated: () => false, available: false } },
    { provide: DialogRef, useValue: { close: (): void => {} } },
];

/**
 * A kit component's `title` input is its heading. Written as a plain attribute (`title="Definitions"`) it is the
 * input AND a title attribute on the component's own element, which the browser shows as a tooltip over everything
 * the component draws: on a list page, a "Definitions" tooltip in the middle of its table. The host keeps none.
 */
describe('Kit components with a title input', () => {
    it('keep no title attribute on their own element, the heading still drawn', () => {
        TestBed.configureTestingModule({ imports: [HostComponent], providers: PROVIDERS });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;

        for (const selector of TITLED) {
            const element = host.querySelector(selector);
            expect(element, selector + ' drawn').not.toBeNull();
            expect(element?.hasAttribute('title'), selector + ' keeps no title attribute').toBe(false);
        }
        expect(host.querySelector('cms-list-page')?.textContent, 'the list page still draws its title').toContain('Definitions');
    });

    it('the dynamic record list keeps none either', () => {
        @Component({
            standalone: true,
            imports: [DynamicRecordListComponent],
            template: '<app-dynamic-record-list typeAlias="lead" title="Leads" />',
        })
        class ListHost {}
        // Only the host element is under test: the list's own template and its loading stay out of it.
        TestBed.overrideComponent(DynamicRecordListComponent, { set: { template: '' } });
        vi.spyOn(DynamicRecordListComponent.prototype, 'ngOnInit').mockImplementation(() => undefined);
        TestBed.configureTestingModule({
            imports: [ListHost],
            providers: [
                ...PROVIDERS,
                { provide: DynamicRecordService, useValue: {} },
                { provide: RUNTIME_TYPES_PORT, useValue: { listRuntimeTypes: () => of([]) } },
                { provide: Dialog, useValue: {} },
            ],
        });
        const fixture = TestBed.createComponent(ListHost);
        fixture.detectChanges();
        const element = (fixture.nativeElement as HTMLElement).querySelector('app-dynamic-record-list');
        expect(element).not.toBeNull();
        expect(element?.hasAttribute('title')).toBe(false);
    });
});
