import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ToolbarAction } from './page-toolbar.component';
import { CmsSplitButtonComponent, type SplitButtonItem } from './split-button/cms-split-button.component';

/**
 * Fixed bottom action bar for detail pages.
 *
 * Renders a right-aligned row of {@link ToolbarAction} buttons (primary /
 * danger / disabled honoured, optional `divider`) pinned to the bottom of the
 * page. The host page keeps **navigation** in its header and moves its
 * **primary / steering / destructive** actions here, so a cramped header isn't
 * overloaded next to a long title.
 *
 * **Layout contract:** drop this as a sibling of the page's inner scroller
 * inside a flex-column `:host` (the scroller is `flex:1; min-height:0;
 * overflow-y:auto`). The footer is `flex-shrink:0`, so it stays pinned while
 * the content scrolls above it. Renders nothing when there are no visible
 * actions (so terminal/empty states show no bar).
 *
 * Stateless: the host owns the action lifecycle + binds `(actionClick)` (emits
 * the clicked action's `id`). Buttons use the global `cms-btn*` classes.
 */
@Component({
    selector: 'cms-detail-footer',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CmsSplitButtonComponent],
    template: `
        @if (visibleActions().length > 0) {
            <footer class="cms-detail-footer">
                @for (a of visibleActions(); track a.id) {
                    @if (a.divider) {
                        <div class="cms-detail-footer__sep"></div>
                    } @else if (a.split && a.entries?.length) {
                        <cms-split-button
                            [label]="a.label ?? a.id"
                            [variant]="a.primary ? 'primary' : 'secondary'"
                            [menuLabel]="'More ways to ' + (a.label ?? a.id).toLowerCase()"
                            [items]="splitItems().get(a.id) ?? []"
                            [primaryReason]="a.disabled ? (a.refusal ?? a.title ?? NOT_NOW) : null"
                            [attr.data-action-id]="a.id"
                            (primary)="actionClick.emit(a.id)"
                            (chosen)="actionClick.emit($event)"
                        />
                    } @else {
                        <button
                            type="button"
                            class="cms-btn cms-btn-sm"
                            [class.cms-btn-primary]="a.primary"
                            [class.cms-btn-danger]="a.danger"
                            [disabled]="a.disabled ?? false"
                            [title]="a.title ?? a.label ?? ''"
                            (click)="actionClick.emit(a.id)"
                        >
                            @if (a.icon) {
                                <i class="bi bi-{{ a.icon }}" aria-hidden="true"></i>
                            }
                            @if (a.label) {
                                <span>{{ a.label }}</span>
                            }
                        </button>
                    }
                }
            </footer>
        }
    `,
    styles: [`
        .cms-detail-footer {
            display: flex;
            /* More rows where they do not fit: held at the end, the first ones would leave the page. */
            flex-wrap: wrap;
            align-items: center;
            justify-content: flex-end;
            gap: 8px;
            padding: 10px 16px;
            border-top: 1px solid var(--cms-border, #e5e7eb);
            background: var(--cms-surface, #fff);
            flex-shrink: 0;
        }
        .cms-detail-footer .bi { font-size: .875rem; line-height: 1; }
        .cms-detail-footer__sep {
            width: 1px;
            height: 20px;
            background: var(--cms-border, #e5e7eb);
            margin: 0 2px;
        }
    `],
})
export class CmsDetailFooterComponent {
    /** Actions to render, right-aligned. Hidden entries are filtered out. */
    readonly actions = input<ToolbarAction[]>([]);
    /** Emits the clicked action's `id`. */
    readonly actionClick = output<string>();

    protected readonly visibleActions = computed(() =>
        this.actions().filter((a) => !a.hidden),
    );

    /** Said for a split action or entry that is off with no reason of its own. */
    protected readonly NOT_NOW = 'Not available now.';

    /**
     * Each split action's entries as the split button's items, each off with its reason: made once per change of the
     * actions, so the button keeps its menu open across renders.
     */
    protected readonly splitItems = computed(() => new Map<string, SplitButtonItem[]>(
        this.visibleActions().filter(a => a.split).map(a => [a.id, (a.entries ?? []).filter(e => !e.hidden).map(e => ({
            id: e.id,
            label: e.label ?? e.id,
            disabledReason: e.disabled ? (e.refusal ?? e.title ?? this.NOT_NOW) : null,
        }))]),
    ));
}
