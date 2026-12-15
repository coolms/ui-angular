import { CdkDrag, CdkDragPlaceholder, CdkDragPreview, CdkDropList, CdkDropListGroup, type CdkDragDrop, type CdkDragStart } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import {
    createDualListbox,
    chosenIds,
    dragged,
    drop,
    key,
    moveAll,
    moveOne,
    moveSelected,
    movable,
    pick,
    reorder,
    setSearch,
    sideOf,
    visible,
    type DualListboxState,
    type ListboxItem,
    type MoveEvent,
    type Side,
    type Step,
} from '@coolms/ui-client';

/** The words of a dual listbox; each has a default, a page gives its own where it says more. */
export interface DualListboxLabels {
    readonly available: string;
    readonly chosen: string;
    readonly searchAvailable: string;
    readonly searchChosen: string;
    readonly add: string;
    readonly addAll: string;
    readonly remove: string;
    readonly removeAll: string;
    readonly emptyAvailable: string;
    readonly emptyChosen: string;
    readonly noMatch: string;
    readonly moveUp: string;
    readonly moveDown: string;
}

export const DUAL_LISTBOX_LABELS: DualListboxLabels = {
    available: 'Available',
    chosen: 'Chosen',
    searchAvailable: 'Find in available',
    searchChosen: 'Find in chosen',
    add: 'Add selected',
    addAll: 'Add all',
    remove: 'Remove selected',
    removeAll: 'Remove all',
    emptyAvailable: 'Nothing left to add',
    emptyChosen: 'Nothing chosen yet',
    noMatch: 'Nothing matches',
    moveUp: 'Move up',
    moveDown: 'Move down',
};

let nextId = 0;

/**
 * Two lists, the items available and the items chosen, each with its own search, its own selection and its own
 * keyboard place, and the moves between them by click, button and key. The state and every rule are
 * @coolms/ui-client's dual listbox core; this draws it, passes the person's clicks and keys in, and says what moved to a
 * screen reader. Each list has a fixed height and scrolls on its own; each row may carry a description line.
 *
 *   <cms-dual-listbox [items]="groups()" [(chosen)]="memberOf" [labels]="{ available: 'Groups', chosen: 'Member of' }" />
 *
 * Keys on a list: arrows move the keyboard place (with Shift the selection grows), Home and End, Space selects,
 * Enter moves the selection to the other side, Delete and Backspace send it back from the chosen side, Ctrl+A selects
 * every item shown.
 */
@Component({
    selector: 'cms-dual-listbox',
    standalone: true,
    imports: [CdkDropListGroup, CdkDropList, CdkDrag, CdkDragPlaceholder, CdkDragPreview],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="cms-dual-listbox" role="group" [attr.aria-label]="words().available + ', ' + words().chosen" cdkDropListGroup>
            @for (side of sides; track side) {
                @let here = sideState(side);
                @let shown = shownOn(side);
                <section class="cms-dual-listbox__side" [attr.data-side]="side">
                    <div class="cms-dual-listbox__head">
                        <span class="cms-dual-listbox__title" [id]="uid + '-' + side + '-title'">{{ title(side) }}</span>
                        <span class="cms-dual-listbox__count">{{ countOn(side) }}</span>
                    </div>
                    <input type="search" class="form-control form-control-sm cms-dual-listbox__search"
                           [attr.aria-label]="searchLabel(side)" [placeholder]="searchLabel(side)"
                           [attr.aria-controls]="uid + '-' + side"
                           [value]="here.search" (input)="onSearch(side, $event)" />
                    <ul class="cms-dual-listbox__list" role="listbox" aria-multiselectable="true" tabindex="0"
                        [id]="uid + '-' + side" [attr.aria-labelledby]="uid + '-' + side + '-title'"
                        [attr.aria-activedescendant]="here.active ? optionId(side, here.active) : null"
                        (keydown)="onKey(side, $event)"
                        cdkDropList [cdkDropListData]="side" [cdkDropListSortingDisabled]="side === 'available' || !orderable()"
                        (cdkDropListDropped)="onDrop($event)">
                        @for (item of shown; track item.id) {
                            <li role="option" class="cms-dual-listbox__item" [id]="optionId(side, item.id)"
                                [attr.aria-selected]="here.selected.has(item.id)"
                                [attr.aria-disabled]="item.fixed ? true : null"
                                [class.is-selected]="here.selected.has(item.id)"
                                [class.is-active]="here.active === item.id"
                                [class.is-fixed]="item.fixed"
                                [class.is-carried]="carried().includes(item.id)"
                                cdkDrag [cdkDragData]="item.id" [cdkDragDisabled]="item.fixed === true"
                                [cdkDragStartDelay]="dragDelay" (cdkDragStarted)="onDragStart(side, $event)"
                                (cdkDragEnded)="carried.set([])"
                                (click)="onPick(side, item, $event)" (dblclick)="onMoveOne(side, item)">
                                <div *cdkDragPlaceholder class="cms-dual-listbox__drop-line" aria-hidden="true"></div>
                                <div *cdkDragPreview class="cms-dual-listbox__preview">
                                    {{ item.label }}
                                    @if (carried().length > 1) {
                                        <span class="cms-dual-listbox__preview-count">{{ carried().length }}</span>
                                    }
                                </div>
                                <span class="cms-dual-listbox__label">{{ item.label }}</span>
                                @if (item.description) {
                                    <span class="cms-dual-listbox__description">{{ item.description }}</span>
                                }
                            </li>
                        } @empty {
                            <li class="cms-dual-listbox__empty" role="presentation">{{ emptyOn(side) }}</li>
                        }
                    </ul>
                    @if (side === 'chosen' && orderable()) {
                        <div class="cms-dual-listbox__order">
                            <button type="button" class="btn btn-sm btn-outline-secondary" data-move="up"
                                    [disabled]="movableOn('chosen') === 0" (click)="onReorder('up')">
                                {{ words().moveUp }}
                            </button>
                            <button type="button" class="btn btn-sm btn-outline-secondary" data-move="down"
                                    [disabled]="movableOn('chosen') === 0" (click)="onReorder('down')">
                                {{ words().moveDown }}
                            </button>
                        </div>
                    }
                </section>
                @if (side === 'available') {
                    <div class="cms-dual-listbox__moves">
                        <button type="button" class="btn btn-sm btn-outline-secondary cms-dual-listbox__move" data-move="add"
                                [disabled]="sideState('available').selected.size === 0" (click)="onMoveSelected('available')"
                                [title]="words().add" [attr.aria-label]="words().add">
                            <i class="bi bi-chevron-right" aria-hidden="true"></i>
                        </button>
                        <button type="button" class="btn btn-sm btn-outline-secondary cms-dual-listbox__move" data-move="add-all"
                                [disabled]="movableOn('available') === 0" (click)="onMoveAll('available')"
                                [title]="words().addAll" [attr.aria-label]="words().addAll">
                            <i class="bi bi-chevron-double-right" aria-hidden="true"></i>
                        </button>
                        <button type="button" class="btn btn-sm btn-outline-secondary cms-dual-listbox__move" data-move="remove"
                                [disabled]="sideState('chosen').selected.size === 0" (click)="onMoveSelected('chosen')"
                                [title]="words().remove" [attr.aria-label]="words().remove">
                            <i class="bi bi-chevron-left" aria-hidden="true"></i>
                        </button>
                        <button type="button" class="btn btn-sm btn-outline-secondary cms-dual-listbox__move" data-move="remove-all"
                                [disabled]="movableOn('chosen') === 0" (click)="onMoveAll('chosen')"
                                [title]="words().removeAll" [attr.aria-label]="words().removeAll">
                            <i class="bi bi-chevron-double-left" aria-hidden="true"></i>
                        </button>
                    </div>
                }
            }
            <div class="cms-dual-listbox__said" aria-live="polite" role="status">{{ said() }}</div>
        </div>
    `,
    styles: [`
        :host { display: block; --cms-dual-listbox-height: 280px; container: dual-listbox / inline-size; }
        .cms-dual-listbox {
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
            gap: var(--cms-space-3, 12px);
            align-items: start;
        }
        .cms-dual-listbox__side { display: flex; flex-direction: column; gap: var(--cms-space-2, 8px); min-width: 0; }
        .cms-dual-listbox__head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--cms-space-2, 8px); }
        .cms-dual-listbox__title { font-weight: 600; color: var(--cms-text); }
        .cms-dual-listbox__count { color: var(--cms-text-secondary); font-size: var(--cms-font-size-meta, .8rem); }
        .cms-dual-listbox__list {
            list-style: none; margin: 0; padding: var(--cms-space-1, 4px) 0;
            height: var(--cms-dual-listbox-height); overflow-y: auto;
            border: 1px solid var(--cms-border); border-radius: var(--cms-radius, 6px);
            background: var(--cms-surface);
        }
        .cms-dual-listbox__list:focus-visible { outline: 2px solid var(--cms-focus-ring); outline-offset: 1px; }
        .cms-dual-listbox__item {
            display: flex; flex-direction: column; gap: 2px;
            padding: var(--cms-space-1, 4px) var(--cms-space-3, 12px); cursor: pointer; user-select: none;
        }
        .cms-dual-listbox__item:hover { background: var(--cms-hover); }
        .cms-dual-listbox__item.is-selected { background: var(--cms-selected-light); color: var(--cms-selected-text); }
        .cms-dual-listbox__item.is-active { box-shadow: inset 2px 0 0 var(--cms-focus-ring); }
        .cms-dual-listbox__item.is-fixed { cursor: default; color: var(--cms-text-secondary); }
        .cms-dual-listbox__description { font-size: var(--cms-font-size-meta, .8rem); color: var(--cms-text-secondary); }
        .cms-dual-listbox__item.is-selected .cms-dual-listbox__description { color: inherit; }
        .cms-dual-listbox__empty { padding: var(--cms-space-3, 12px); color: var(--cms-text-secondary); }
        .cms-dual-listbox__moves {
            display: flex; flex-direction: column; gap: var(--cms-space-2, 8px);
            align-self: center; padding-top: var(--cms-space-5, 24px);
        }
        .cms-dual-listbox__move { display: inline-flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; padding: 0; }
        .cms-dual-listbox__move .bi { transition: transform 150ms ease; }
        /* A narrow box: the lists stack, the moves sit between them in a row, and the chevrons turn down and up. */
        @container dual-listbox (max-width: 520px) {
            .cms-dual-listbox { grid-template-columns: minmax(0, 1fr); }
            .cms-dual-listbox__moves { flex-direction: row; justify-content: center; padding-top: 0; }
            .cms-dual-listbox__move .bi { transform: rotate(90deg); }
        }
        .cms-dual-listbox__item.is-carried { opacity: .4; }
        .cms-dual-listbox__order { display: flex; gap: var(--cms-space-2, 8px); margin-top: var(--cms-space-2, 8px); }
        .cms-dual-listbox__drop-line {
            height: 2px; margin: -1px 0; background: var(--cms-focus-ring); pointer-events: none;
        }
        .cms-dual-listbox__preview {
            padding: var(--cms-space-2, 8px) var(--cms-space-3, 12px); border-radius: var(--cms-radius-sm, 4px);
            background: var(--cms-surface); color: var(--cms-text); box-shadow: var(--cms-shadow-md);
            display: inline-flex; gap: var(--cms-space-2, 8px); align-items: center;
        }
        .cms-dual-listbox__preview-count {
            min-width: 1.5em; padding: 0 .4em; border-radius: 999px; text-align: center;
            background: var(--cms-primary); color: var(--cms-text-inverse); font-size: var(--cms-font-size-meta, .8rem);
        }
        .cdk-drop-list-dragging .cms-dual-listbox__item:not(.cdk-drag-placeholder) { transition: transform 150ms ease; }
        .cms-dual-listbox__said {
            position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden;
            clip: rect(0 0 0 0); white-space: nowrap; border: 0;
        }
    `],
})
export class CmsDualListboxComponent {
    /** Every item, in the order both lists show them. */
    readonly items = input.required<readonly ListboxItem[]>();
    /** The ids chosen; two-way through `chosenChange`. */
    readonly chosen = input<readonly string[]>([]);
    /** The page's own words, over the defaults. */
    readonly labels = input<Partial<DualListboxLabels>>({});
    /** The chosen list keeps the order the person sets by dragging (where order means priority); off by default. */
    readonly orderable = input(false);
    /** The chosen ids after a move, in the chosen list's order (the items' order unless orderable). */
    readonly chosenChange = output<string[]>();
    /** What a move did, for a page that acts on it. */
    readonly moved = output<MoveEvent>();

    protected readonly sides: readonly Side[] = ['available', 'chosen'];
    protected readonly uid = `cms-dual-listbox-${++nextId}`;
    protected readonly words = computed<DualListboxLabels>(() => ({ ...DUAL_LISTBOX_LABELS, ...this.labels() }));
    protected readonly state = signal<DualListboxState>(createDualListbox([], []));
    protected readonly said = signal('');
    /** The rows a drag carries, drawn faded in their lists while it lasts. */
    protected readonly carried = signal<readonly string[]>([]);
    /** A touch drag starts on a long press, so it never fights scrolling; a mouse drag at once. */
    protected readonly dragDelay = { touch: 400, mouse: 0 };

    /** The items or the chosen ids given anew start the lists again from them; the searches are kept. */
    private readonly fromInputs = effect(() => {
        const items = this.items();
        const chosen = this.chosen();
        const orderable = this.orderable();
        untracked(() => {
            const before = this.state();
            // Its own value given back through the two-way binding: the selection and the keyboard place are kept.
            const mine = chosenIds(before);
            if (before.items === items && before.orderable === orderable && mine.length === chosen.length && mine.every((id, i) => id === chosen[i])) {
                return;
            }
            let next = createDualListbox(items, chosen, { orderable });
            if (before.available.search !== '') {
                next = setSearch(next, 'available', before.available.search);
            }
            if (before.chosenSide.search !== '') {
                next = setSearch(next, 'chosen', before.chosenSide.search);
            }
            this.state.set(next);
        });
    });

    protected sideState(side: Side) {
        return sideOf(this.state(), side);
    }

    protected shownOn(side: Side): ListboxItem[] {
        return visible(this.state(), side);
    }

    protected movableOn(side: Side): number {
        return movable(this.state(), side).length;
    }

    protected countOn(side: Side): number {
        const s = this.state();
        return side === 'chosen' ? s.chosen.size : s.items.length - s.chosen.size;
    }

    protected title(side: Side): string {
        return side === 'chosen' ? this.words().chosen : this.words().available;
    }

    protected searchLabel(side: Side): string {
        return side === 'chosen' ? this.words().searchChosen : this.words().searchAvailable;
    }

    protected emptyOn(side: Side): string {
        if (this.sideState(side).search.trim() !== '') {
            return this.words().noMatch;
        }
        return side === 'chosen' ? this.words().emptyChosen : this.words().emptyAvailable;
    }

    protected optionId(side: Side, id: string): string {
        return `${this.uid}-${side}-${id}`;
    }

    protected onSearch(side: Side, event: Event): void {
        this.state.set(setSearch(this.state(), side, (event.target as HTMLInputElement).value));
    }

    protected onPick(side: Side, item: ListboxItem, event: MouseEvent): void {
        this.state.set(pick(this.state(), side, item.id, { range: event.shiftKey, toggle: event.ctrlKey || event.metaKey }));
    }

    protected onMoveOne(side: Side, item: ListboxItem): void {
        this.apply(moveOne(this.state(), side, item.id));
    }

    protected onMoveSelected(from: Side): void {
        this.apply(moveSelected(this.state(), from));
    }

    protected onMoveAll(from: Side): void {
        this.apply(moveAll(this.state(), from));
    }

    protected onKey(side: Side, event: KeyboardEvent): void {
        const step = key(this.state(), side, { key: event.key, shift: event.shiftKey, mod: event.ctrlKey || event.metaKey, alt: event.altKey });
        if (!step.handled) {
            return;
        }
        event.preventDefault();
        this.apply(step);
        const active = sideOf(this.state(), side).active;
        if (active !== null) {
            document.getElementById(this.optionId(side, active))?.scrollIntoView({ block: 'nearest' });
        }
    }

    protected onReorder(where: 'up' | 'down'): void {
        this.apply(reorder(this.state(), where));
    }

    protected onDragStart(side: Side, event: CdkDragStart<string>): void {
        this.carried.set(dragged(this.state(), side, event.source.data));
    }

    /**
     * A drop: the carried rows go to the list let go on, the drop line before the row now at the drop index of that
     * list (the dragged row itself left out when the list is its own).
     */
    protected onDrop(event: CdkDragDrop<Side, Side, string>): void {
        const from = event.previousContainer.data;
        const to = event.container.data;
        const ids = this.carried().length > 0 ? [...this.carried()] : dragged(this.state(), from, event.item.data);
        this.carried.set([]);
        const rows = visible(this.state(), to).filter(i => from !== to || i.id !== event.item.data);
        const before = rows[event.currentIndex]?.id ?? null;
        this.apply(drop(this.state(), from, ids, to, before));
    }

    private apply(step: Step): void {
        this.state.set(step.state);
        if (step.event === null || step.event.moved.length === 0) {
            return;
        }
        const event = step.event;
        const labels = new Map(this.state().items.map(i => [i.id, i.label] as const));
        const what = event.moved.length === 1 ? (labels.get(event.moved[0]) ?? '') : `${event.moved.length} items`;
        this.said.set(event.reordered === true
            ? `${what} moved in ${this.words().chosen}`
            : `${what} moved to ${event.to === 'chosen' ? this.words().chosen : this.words().available}`);
        this.moved.emit(event);
        this.chosenChange.emit(chosenIds(this.state()));
    }
}
