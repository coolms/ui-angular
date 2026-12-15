import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { ListboxItem } from '@coolms/ui-client';
import { FieldItem, DataSourceOption } from '@coolms/core-angular';
import { CmsDualListboxComponent } from '../../ui/dual-listbox/cms-dual-listbox.component';
import { trackControl } from './track-control';

/**
 * A form's Dual Listbox field (`dualListbox`): chooses many values from its data source, in two lists with their own
 * search. The value is the list of chosen values, in the order the person chose them; the server checks each against
 * what it offers. Options come from the data source as a select's do: inline (static, enum) or read from its route;
 * a lazy source shows its first page.
 */
@Component({
    selector: 'app-dual-listbox-field',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CmsDualListboxComponent],
    template: `
        <div class="mb-3" [attr.data-field]="item().alias">
            <div class="form-label" [id]="labelId()">
                {{ item().label }}
                @if (item().required) { <span class="text-danger">*</span> }
            </div>
            @if (loading()) {
                <div class="form-control-plaintext text-muted" style="font-size:.85rem">Loading the options...</div>
            } @else {
                <cms-dual-listbox [items]="rows()"
                                  [chosen]="chosenIds()"
                                  [orderable]="orderable()"
                                  [labels]="{ chosen: item().label }"
                                  (chosenChange)="choose($event)" />
            }
            @if (help(); as text) {
                <div class="form-text">{{ text }}</div>
            }
            @if (isInvalid()) {
                <div class="invalid-feedback d-block">{{ errorMessage() }}</div>
            }
        </div>
    `,
})
export class DualListboxFieldComponent implements OnInit {
    readonly item = input.required<FieldItem>();
    readonly formGroup = input.required<FormGroup>();

    private readonly http = inject(HttpClient);
    private readonly destroyRef = inject(DestroyRef);

    protected readonly options = signal<DataSourceOption[]>([]);
    protected readonly loading = signal(false);
    /** The chosen values, kept in step with the control (a FormControl's value is not reactive). */
    private readonly value = signal<ReadonlyArray<string | number>>([]);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    protected readonly control = trackControl(computed(() => this.formGroup().get(this.item().alias) as any));

    protected readonly labelId = computed(() => `dlb-${this.item().alias}`);
    /** The field declares an order (`orderable` in its widget options, said by the server): the value keeps it. */
    protected readonly orderable = computed(() => this.item().dataSource?.widgetOptions?.['orderable'] === true);
    protected readonly help = computed(() => {
        const h = (this.item() as { help?: unknown }).help;
        return typeof h === 'string' && h.trim() !== '' ? h : null;
    });

    /** Each option as a row, keyed by its value as text (the listbox keys rows by string). */
    protected readonly rows = computed((): ListboxItem[] =>
        this.options().map((o) => ({ id: String(o.value), label: o.label })),
    );
    protected readonly chosenIds = computed((): string[] => this.value().map((v) => String(v)));

    protected readonly isInvalid = computed(() => {
        const c = this.control();
        return !!c && c.invalid && c.touched;
    });
    protected readonly errorMessage = computed(() => {
        const errors = this.control()?.errors;
        if (!errors) return '';
        if (errors['server']) return errors['server'] as string;
        if (errors['required']) return 'Choose at least one.';
        return 'Invalid value';
    });

    ngOnInit(): void {
        const c = this.control();
        if (c) {
            this.value.set(DualListboxFieldComponent.asList(c.value));
            c.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
                .subscribe((v: unknown) => this.value.set(DualListboxFieldComponent.asList(v)));
        }
        const ds = this.item().dataSource;
        if (!ds) return;
        if (ds.type === 'static' || ds.type === 'enum') {
            this.options.set([...(ds.options ?? [])]);
            return;
        }
        if (ds.type === 'api' && ds.url) {
            this.loading.set(true);
            this.http.get<Record<string, unknown>>(ds.url, { headers: { Accept: 'application/ld+json' } })
                .pipe(takeUntilDestroyed(this.destroyRef))
                .subscribe({
                    next: (r) => {
                        const members = (r['member'] ?? r['hydra:member'] ?? []) as Record<string, unknown>[];
                        this.options.set(members.map((m) => ({
                            value: m[ds.bindValue] as string | number,
                            label: String(m[ds.bindLabel] ?? m[ds.bindValue]),
                        })));
                        this.loading.set(false);
                    },
                    error: () => this.loading.set(false),
                });
        }
    }

    /** The listbox's chosen ids back to the options' own values (a number stays a number), into the control. */
    protected choose(ids: ReadonlyArray<string>): void {
        const byId = new Map(this.options().map((o) => [String(o.value), o.value] as const));
        const values = ids.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
        const c = this.control();
        if (!c) return;
        c.setValue(values);
        c.markAsDirty();
        c.markAsTouched();
    }

    private static asList(v: unknown): ReadonlyArray<string | number> {
        return Array.isArray(v) ? v.filter((x): x is string | number => typeof x === 'string' || typeof x === 'number') : [];
    }
}
