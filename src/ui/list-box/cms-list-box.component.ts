import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

/**
 * A list in a dialog that can grow: up to eight rows it is drawn as it is; over eight it gets a box of its own, about
 * eight rows high, that scrolls, and a search above it. The list's owner filters its rows by `query`; `count` is how
 * many there are before filtering, so the search stays while a person types.
 *
 * Usage:
 *   <cms-list-box [count]="folders().length" [(query)]="find" label="Find a folder">
 *       @for (f of shown(); track f.path) { <button class="cms-list-box__row" ...>{{ f.name }}</button> }
 *   </cms-list-box>
 */
@Component({
    selector: 'cms-list-box',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { '[attr.title]': 'null' },
    template: `
        @if (long()) {
            <input type="search" class="form-control form-control-sm cms-list-box__search" data-part="list-search"
                   [attr.aria-label]="label()" [placeholder]="label()"
                   [value]="query()" (input)="query.set($any($event.target).value)" />
        }
        <div class="cms-list-box__rows" data-part="list-rows" [class.cms-list-box__rows--bounded]="long()">
            <ng-content />
        </div>
    `,
    styles: [`
        :host { display: block; }
        .cms-list-box__search { margin-bottom: var(--cms-space-2, 8px); }
        .cms-list-box__rows--bounded {
            /* Eight and a half rows: the half row shows there is more below. */
            max-height: calc(8.5 * var(--cms-list-row-height, 40px));
            overflow-y: auto;
            border: 1px solid var(--cms-border);
            border-radius: var(--cms-radius, 6px);
        }
    `],
})
export class CmsListBoxComponent {
    /** How many rows the list has before it is filtered. */
    readonly count = input.required<number>();
    /** What the search says, for a screen reader and as its placeholder: "Find a folder". */
    readonly label = input<string>('Find');
    /** More rows than this, and the list gets its box and its search. */
    readonly rows = input<number>(8);
    /** What the person typed; the owner filters by it. */
    readonly query = model<string>('');

    protected readonly long = computed(() => this.count() > this.rows());
}

/** Whether a row's text holds what was typed, case and accents aside; an empty query holds every row. */
export function listMatches(text: string, query: string): boolean {
    const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
    const q = fold(query.trim());
    return q === '' || fold(text).includes(q);
}
