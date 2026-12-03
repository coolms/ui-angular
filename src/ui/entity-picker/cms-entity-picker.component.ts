
import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    HostListener,
    computed,
    effect,
    inject,
    input,
    output,
    signal,
    untracked,
    viewChild,
    afterNextRender,
    Injector,
} from '@angular/core';
import { FloatingMenus } from '@coolms/core-angular';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { CdkConnectedOverlay, CdkOverlayOrigin, Overlay } from '@angular/cdk/overlay';
import { FLOATING_BELOW_THEN_ABOVE } from '../overlay/floating-positions';
import { StateComponent } from '../state/state.component';
import { catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { EntitySearchResult, EntitySearchService } from '@coolms/core-angular';
/**
 * Generic entity picker -- drop-in replacement for
 * a scalar text input when a template's contextSchema declares a
 * variable's `entityType`.
 *
 * Behaviour:
 *  - Single mode (`collection = false`): emits a chosen entity's id
 *    as a string via `valueChange`. Selecting closes the dropdown
 *    and shows the picked entity as a removable chip.
 *  - Collection mode (`collection = true`): emits a list of ids.
 *    Selection accumulates; each pick clears the search input but
 *    keeps the dropdown open. Removal of any chip emits the
 *    shortened list (or `null` when the list empties).
 *  - Search is debounced 250ms and case-insensitive at the backend.
 *    Picker doesn't auto-load on focus to keep the
 *    `/api/entity-search` hit count low.
 *  - The backend's `secondary` field, when present, renders as a
 *    second muted line per result.
 *
 * Known Phase 2b limitation: a pre-existing `value` (passed by the
 * form on edit / re-open) is acknowledged via the chip state, but
 * the *label* isn't fetched -- we don't have a "fetch by id" round
 * trip yet. The chip shows `"id: <uuid>"` placeholder; clicking the
 * x clears the value. Future work: add a bulk-by-id endpoint to
 * EntitySearchService and pre-fetch labels on first load.
 */
@Component({
    selector: 'cms-entity-picker',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, CdkConnectedOverlay, CdkOverlayOrigin, StateComponent],
    template: `
        <div class="cms-entity-picker"
             [class.cms-entity-picker--open]="isOpen()">

            @if (collection() && hasSelection()) {
                <div class="cms-entity-picker__chips">
                    @for (item of selectedItems(); track item.id) {
                        <span class="cms-entity-picker__chip">
                            {{ item.label }}
                            <button type="button"
                                    class="cms-entity-picker__chip-remove"
                                    (click)="onRemoveChip(item)"
                                    aria-label="Remove">×</button>
                        </span>
                    }
                </div>
            }

            <div class="cms-entity-picker__input-wrap" cdkOverlayOrigin #field="cdkOverlayOrigin">
                @if (!collection() && hasSelection()) {
                    <div class="cms-entity-picker__single">
                        <span class="cms-entity-picker__single-label">{{ displayLabel() }}</span>
                        <button type="button"
                                class="cms-entity-picker__single-remove"
                                (click)="onRemoveSingle()"
                                aria-label="Clear">×</button>
                    </div>
                } @else {
                    <input type="text"
                           class="cms-entity-picker__input"
                           [id]="inputId()"
                           [placeholder]="placeholder()"
                           [ngModel]="searchQuery()"
                           (ngModelChange)="onSearchInput($event)"
                           (focus)="onFocusInput()"
                           (blur)="onBlurInput()"
                           autocomplete="off"
                           spellcheck="false" />
                }
            </div>

            <!-- The results float in the overlay layer above the page, against the field: a dialog's body or a pane
                 that clips never cuts them off, and they open above the field where there is no room below. -->
            <ng-template cdkConnectedOverlay (detach)="isOpen.set(false)"
                         [cdkConnectedOverlayOrigin]="field"
                         [cdkConnectedOverlayOpen]="isOpen() && (results().length > 0 || searchQuery().length >= 2)"
                         [cdkConnectedOverlayPositions]="positions"
                         [cdkConnectedOverlayWidth]="fieldWidth()"
                         [cdkConnectedOverlayScrollStrategy]="reposition"
                         [cdkConnectedOverlayFlexibleDimensions]="false"
                         [cdkConnectedOverlayPush]="true">
            @if (results().length > 0) {
                <ul class="cms-entity-picker__results" data-test="picker-results">
                    @for (result of results(); track result.id) {
                        <li class="cms-entity-picker__result"
                            (mousedown)="onSelectResult(result)">
                            <div class="cms-entity-picker__result-label">{{ result.label }}</div>
                            @if (result.secondary) {
                                <div class="cms-entity-picker__result-secondary">
                                    {{ result.secondary }}
                                </div>
                            }
                        </li>
                    }
                </ul>
            } @else {
                <div class="cms-entity-picker__panel">
                    <cms-state kind="empty" placement="block" title="No results" />
                </div>
            }
            </ng-template>
        </div>
    `,
    styles: [`
        :host { display: block; }
        .cms-entity-picker {
            position: relative;
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .cms-entity-picker__chips {
            display: flex;
            flex-wrap: wrap;
            gap: 4px;
        }
        .cms-entity-picker__chip {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 2px 8px;
            background: var(--cms-bg-muted, #f3f4f6);
            border: 1px solid var(--cms-border, #e5e7eb);
            border-radius: var(--cms-radius-sm, 4px);
            font-size: 0.8125rem;
            color: var(--cms-text, #111827);
        }
        .cms-entity-picker__chip-remove,
        .cms-entity-picker__single-remove {
            border: none;
            background: transparent;
            cursor: pointer;
            color: var(--cms-text-muted, #4b5563);
            font-size: 1rem;
            line-height: 1;
            padding: 0 2px;
        }
        .cms-entity-picker__chip-remove:hover,
        .cms-entity-picker__single-remove:hover {
            color: var(--cms-text, #111827);
        }
        .cms-entity-picker__input-wrap {
            position: relative;
        }
        .cms-entity-picker__input {
            width: 100%;
            padding: 6px 10px;
            border: 1px solid var(--cms-border, #e5e7eb);
            border-radius: var(--cms-radius, 6px);
            font: inherit;
            font-size: 0.875rem;
            background: var(--cms-bg, #f8f9fa);
            color: var(--cms-text, #111827);
        }
        .cms-entity-picker__input:focus {
            outline: none;
            border-color: var(--cms-focus-ring, #7c4d00);
            box-shadow: 0 0 0 1px var(--cms-focus-ring, #7c4d00);
        }
        .cms-entity-picker__single {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 6px 10px;
            border: 1px solid var(--cms-border, #e5e7eb);
            border-radius: var(--cms-radius, 6px);
            background: var(--cms-bg, #f8f9fa);
            font-size: 0.875rem;
            color: var(--cms-text, #111827);
        }
        .cms-entity-picker__single-label {
            flex: 1;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .cms-entity-picker__results {
            flex: 1 1 auto;
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            list-style: none;
            background: var(--cms-bg, #f8f9fa);
            border: 1px solid var(--cms-border, #e5e7eb);
            border-radius: var(--cms-radius, 6px);
            box-shadow: var(--cms-shadow-md, 0 4px 12px rgba(0,0,0,.10));
            max-height: 300px;
            overflow-y: auto;
        }
        .cms-entity-picker__result {
            padding: 8px 10px;
            cursor: pointer;
            border-bottom: 1px solid var(--cms-border-light, #f0f2f5);
        }
        .cms-entity-picker__result:last-child {
            border-bottom: none;
        }
        .cms-entity-picker__result:hover {
            background: var(--cms-bg-muted, #f3f4f6);
        }
        .cms-entity-picker__result-label {
            font-size: 0.875rem;
            color: var(--cms-text, #111827);
        }
        .cms-entity-picker__result-secondary {
            font-size: 0.75rem;
            color: var(--cms-text-muted, #4b5563);
            margin-top: 2px;
        }
        .cms-entity-picker__panel {
            flex: 1 1 auto;
            display: flex;
            flex-direction: column;
            box-sizing: border-box;
            background: var(--cms-bg, #f8f9fa);
            border: 1px solid var(--cms-border, #e5e7eb);
            border-radius: var(--cms-radius, 6px);
        }
    `],
})
export class CmsEntityPickerComponent {
    /** Fully-qualified PHP class name of the entity being searched. */
    readonly entityType = input.required<string>();
    /** When true, multi-select with chips; when false, single replacement. */
    readonly collection = input<boolean>(false);
    /** Externally controlled selection. */
    readonly value = input<string | string[] | null>(null);
    /** Placeholder for the search input. */
    readonly placeholder = input<string>('Search…');
    /** Backend search limit (clamped to [1, 100] server-side). */
    readonly limit = input<number>(20);
    /** Optional DOM id for label `for=` binding. */
    readonly inputId = input<string | null>(null);

    /**
     * What the host knows of a chosen record by its id: its label, kept from an earlier choice (a saved draft). A chosen id
     * the picker has no label for reads `unknownLabel`, never the id: an id is not a name. The host passes the choice
     * back as `value` (from `valueChange`): a change of `labels` rebuilds the selection from `value` as it stands.
     */
    readonly labels = input<Readonly<Record<string, string>>>({});
    /** What a chosen record with no known label reads as, from the host's words. */
    readonly unknownLabel = input<string>('Chosen');

    /** Emits the current selection in id-form (string, list, or null). */
    readonly valueChange = output<string | string[] | null>();
    /** Emits the current selection with each record's label, so a host can say what was chosen in words. */
    readonly chosen = output<readonly EntitySearchResult[]>();

    private readonly searchService = inject(EntitySearchService);
    private readonly host = inject(ElementRef<HTMLElement>);
    /** Below the field, above it where there is no room below. */
    protected readonly positions = FLOATING_BELOW_THEN_ABOVE;
    /** The results follow the field when the page or a pane scrolls. */
    protected readonly reposition = inject(Overlay).scrollStrategies.reposition();
    /** One floating menu open in the whole app: opening another closes this one, the focus left where it is. */
    protected readonly releaseFloating = inject(FloatingMenus).track(() => this.isOpen(), () => this.isOpen.set(false));
    /** The results are as wide as the field, read on each check: a field that changes width while open is followed. */
    protected fieldWidth(): number {
        return (this.host.nativeElement.querySelector('.cms-entity-picker__input-wrap') as HTMLElement | null)?.offsetWidth ?? 0;
    }
    private readonly destroyRef = inject(DestroyRef);

    protected readonly searchQuery = signal<string>('');
    protected readonly isOpen = signal<boolean>(false);
    protected readonly selectedItems = signal<EntitySearchResult[]>([]);
    protected readonly results = signal<EntitySearchResult[]>([]);

    protected readonly displayLabel = computed<string | null>(() => {
        const items = this.selectedItems();
        if (items.length === 0) return null;
        if (this.collection()) return `${items.length} selected`;
        return items[0]?.label ?? null;
    });

    protected readonly hasSelection = computed<boolean>(() => this.selectedItems().length > 0);

    /** The floating results: placed again whenever what it holds changes, so it flips above when it no longer fits below. */
    private readonly floating = viewChild(CdkConnectedOverlay);
    private readonly injector = inject(Injector);

    constructor() {
        // The panel picks below or above as it opens; it can open on the one-line "No results" and fill with results a
        // moment later, which no longer fit below. Each change of what it shows places it again, after it is drawn.
        effect(() => {
            this.results();
            this.searchQuery();
            const overlay = this.floating();
            afterNextRender(() => overlay?.overlayRef?.updatePosition(), { injector: this.injector });
        });
        // Reflect external `value` resets (e.g. parent clears the
        // form). On the *first* assignment we synthesize a stub
        // chip per id so the user sees the prior selection is
        // present: its label is the host's (`labels`), else
        // `unknownLabel` -- never the id itself.
        // Subsequent valueChange emissions originate here and the
        // selectedItems we hold are authoritative.
        // `selectedItems` is BOTH written and read inside this effect:
        // direct signal reads would create a feedback loop that re-
        // fires the effect on every `set()`. `untracked()` reads the
        // current value without registering a dependency, so the
        // effect only re-runs when the *external* `value()` input
        // changes -- which is the intended trigger.
        effect(() => {
            const val = this.value();
            if (val === null || (Array.isArray(val) && val.length === 0)) {
                this.selectedItems.set([]);
                return;
            }
            const ids = Array.isArray(val) ? val : [val];
            // Tracked, so labels the host gives after the value still name a chosen id.
            const labels = this.labels();
            const known = untracked(() => this.selectedItems());
            const knownById = new Map(known.map((r) => [String(r.id), r]));
            const reconciled = ids.map<EntitySearchResult>((id) => {
                const k = knownById.get(String(id));
                const kept = labels[String(id)];
                // A chosen record keeps its label; one known only as unknownLabel takes a label given later.
                if (k !== undefined && (kept === undefined || k.label !== this.unknownLabel())) return k;
                return { id, label: kept ?? this.unknownLabel() };
            });
            this.selectedItems.set(reconciled);
        });

        // Debounced backend search piped through the destroy ref so
        // the subscription cleans up with the component.
        toObservable(this.searchQuery)
            .pipe(
                debounceTime(250),
                distinctUntilChanged(),
                switchMap((query) => {
                    if (query.trim().length < 2) {
                        return of([] as EntitySearchResult[]);
                    }
                    return this.searchService.search(this.entityType(), query, this.limit()).pipe(
                        catchError(() => of([] as EntitySearchResult[])),
                    );
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((rows) => this.results.set(rows));
    }

    /**
     * Close the dropdown when a click lands outside the picker. The
     * blur handler can't catch this reliably because of the
     * mousedown-on-result race; this host-level listener is the
     * stable close path.
     */
    @HostListener('document:mousedown', ['$event'])
    protected onDocumentMouseDown(event: MouseEvent): void {
        if (!this.isOpen()) return;
        const target = event.target as Node | null;
        const host = (event.currentTarget as Document).activeElement?.closest('cms-entity-picker');
        // If the event happened inside our host, the input/result
        // handlers will manage state -- leave them be.
        if (host !== null && host?.contains(target)) {
            return;
        }
        // The results float in the overlay layer, outside the host: a press on them (their scrollbar) is still inside.
        if (target instanceof Element && target.closest('.cms-entity-picker__results, .cms-entity-picker__panel') !== null) {
            return;
        }
        this.isOpen.set(false);
    }

    protected onSearchInput(value: string): void {
        this.searchQuery.set(value);
        if (!this.isOpen()) this.isOpen.set(true);
    }

    protected onFocusInput(): void {
        this.isOpen.set(true);
    }

    protected onBlurInput(): void {
        // Delay so a mousedown-on-result fires before the dropdown
        // collapses. Without the delay, the click misses.
        setTimeout(() => this.isOpen.set(false), 200);
    }

    protected onSelectResult(result: EntitySearchResult): void {
        if (this.collection()) {
            const current = this.selectedItems();
            if (current.some((r) => String(r.id) === String(result.id))) {
                return;
            }
            const next = [...current, result];
            this.selectedItems.set(next);
            this.valueChange.emit(next.map((r) => String(r.id)));
            this.chosen.emit(next);
            // Clear input but keep dropdown for further picks.
            this.searchQuery.set('');
        } else {
            this.selectedItems.set([result]);
            this.valueChange.emit(String(result.id));
            this.chosen.emit([result]);
            this.searchQuery.set('');
            this.isOpen.set(false);
        }
    }

    protected onRemoveChip(item: EntitySearchResult): void {
        const next = this.selectedItems().filter((r) => String(r.id) !== String(item.id));
        this.selectedItems.set(next);
        this.valueChange.emit(next.length === 0 ? null : next.map((r) => String(r.id)));
        this.chosen.emit(next);
    }

    protected onRemoveSingle(): void {
        this.selectedItems.set([]);
        this.valueChange.emit(null);
        this.chosen.emit([]);
    }
}
