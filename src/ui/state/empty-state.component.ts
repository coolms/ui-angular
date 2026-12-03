import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { StateComponent } from './state.component';

/**
 * Nothing to show, and why: the state component's empty state at page size ({@link StateComponent}), kept under its
 * old name so every `<app-empty-state title="..." hint="..." icon="...">` draws it, its hint the description, its icon
 * the empty kind's. What a page projects (a button to add the first one) follows it. Superseded by
 * `<cms-state kind="empty" placement="page">`; it goes once nothing names it.
 */
@Component({
    selector: 'app-empty-state',
    // The title input is drawn as the component's heading; a title attribute left on the host would be a tooltip
    // over everything the component draws.
    host: { '[attr.title]': 'null' },
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [StateComponent],
    template: `
        <cms-state kind="empty" placement="page" [title]="title()" [description]="hint()" [iconName]="icon()" />
        <ng-content />
    `,
    styles: [`
        :host { display: flex; flex-direction: column; align-items: stretch; flex: 1 1 auto; }
    `],
})
export class EmptyStateComponent {
    /** The empty state's icon, a Bootstrap Icons name without `bi-`. */
    readonly icon = input<string>('inbox');
    readonly title = input<string>('Nothing here yet');
    readonly hint = input<string>('');
}
