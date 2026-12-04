import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CmsLoaderComponent } from '@coolms/core-angular';
import { LazySelectComponent, type LazySelectOption } from '../lazy-select/lazy-select.component';

/** One group a `memberships` field may offer, as the server's choosable groups list gives it. */
export interface MembershipChoice {
    readonly id: string;
    /** The name people read; "Unnamed group" when the group has none. */
    readonly label: string;
    /** The group's key, shown only as the tooltip of a group without a label. */
    readonly name: string | null;
    /** The group has no label of its own. */
    readonly unnamed: boolean;
    readonly description: string | null;
    /** The administrator group: drawn apart from the others. */
    readonly admin: boolean;
    /** Granting or removing it asks for an elevated session: drawn with the lock after its label. */
    readonly elevation: boolean;
}

/** The value of a `memberships` field: the groups a person belongs to, and which of them is the primary one. */
export interface MembershipsValue {
    readonly groupIds: readonly string[];
    readonly primaryGroupId: string | null;
}

/** A membership the choices cannot resolve (a group gone): never its id. */
export const UNKNOWN_GROUP = 'Unknown group';
/** A group that exists but has no label: its key only in a tooltip, never as its name. */
export const UNNAMED_GROUP = 'Unnamed group';

const EMPTY: MembershipsValue = { groupIds: [], primaryGroupId: null };

function asValue(v: unknown): MembershipsValue {
    if (v === null || typeof v !== 'object') return EMPTY;
    const o = v as { groupIds?: unknown; primaryGroupId?: unknown };
    const ids = Array.isArray(o.groupIds) ? o.groupIds.filter((x): x is string => typeof x === 'string') : [];
    const primary = typeof o.primaryGroupId === 'string' ? o.primaryGroupId : null;
    return { groupIds: ids, primaryGroupId: primary };
}

function asChoices(body: unknown): MembershipChoice[] {
    const list = Array.isArray(body) ? body
        : Array.isArray((body as { member?: unknown })?.member) ? (body as { member: unknown[] }).member
        : Array.isArray((body as { 'hydra:member'?: unknown })?.['hydra:member']) ? (body as { 'hydra:member': unknown[] })['hydra:member']
        : [];
    return list
        .filter((g): g is Record<string, unknown> => g !== null && typeof g === 'object' && typeof (g as { id?: unknown }).id === 'string')
        .map(g => {
            const labelled = typeof g['label'] === 'string' && (g['label'] as string).trim() !== '';
            return {
            id: g['id'] as string,
            label: labelled ? g['label'] as string : UNNAMED_GROUP,
            name: typeof g['name'] === 'string' && g['name'] !== '' ? g['name'] as string : null,
            unnamed: !labelled,
            description: typeof g['description'] === 'string' ? g['description'] as string : null,
            admin: g['admin'] === true,
            elevation: g['elevation'] === true,
            };
        });
}

/**
 * A person's group memberships (field type `memberships`). The choices are every group an administrator may assign,
 * read once and unpaged from the field's `dataSource.url`, each by its label; the value is {@link MembershipsValue}.
 *
 * - The memberships are grey chips by label, sorted, each removable; a membership the choices do not name is
 *   "Unknown group", never an id.
 * - The administrator group stands apart, in its own row, with the lock after its label when granting it asks for an
 *   elevated session (the server asks; this only says so).
 * - "Add a group" offers the choices the person is not a member of, by label.
 * - The primary group is a membership (as in Unix): it is shown among them with a "Primary" mark, in words, never by
 *   colour alone, and chosen explicitly among them. Removing it leaves none chosen and says so; adding
 *   the first membership does not choose it.
 */
@Component({
    selector: 'app-memberships-field-widget',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CmsLoaderComponent, LazySelectComponent],
    template: `
        @if (loading()) {
            <div class="mfw__state" data-test="memberships-loading"><cms-loader [inline]="true" /></div>
        } @else if (failed()) {
            <div class="mfw__state" data-test="memberships-failed">
                The groups could not be read.
                <button type="button" class="cms-btn cms-btn-sm" (click)="load()">Retry</button>
            </div>
        } @else {
            @if (adminChoice(); as a) {
                <div class="mfw__admin" data-test="memberships-admin">
                    <label class="mfw__admin-row">
                        <input type="checkbox" [checked]="isMember(a.id)" [disabled]="disabled()"
                               (change)="toggle(a.id, $any($event.target).checked)" />
                        <span class="mfw__admin-label" [attr.title]="a.unnamed ? a.name : null">{{ a.label }}</span>
                        @if (current().primaryGroupId === a.id) {
                            <span class="mfw__primary-mark" data-test="memberships-primary-mark">Primary</span>
                        }
                        @if (a.elevation) {
                            <i class="bi bi-lock-fill mfw__lock" data-test="memberships-admin-lock"
                               title="Needs an elevated session" aria-label="needs an elevated session"></i>
                        }
                    </label>
                    @if (a.description) { <div class="mfw__hint">{{ a.description }}</div> }
                </div>
            }

            <div class="mfw__chips" data-test="memberships-chips">
                @for (m of memberships(); track m.id) {
                    <span class="mfw__chip" [class.mfw__chip--unknown]="m.unknown || !!m.tooltip" [attr.title]="m.tooltip"
                          data-test="memberships-chip">
                        {{ m.label }}
                        @if (current().primaryGroupId === m.id) {
                            <span class="mfw__primary-mark" data-test="memberships-primary-mark">Primary</span>
                        }
                        @if (!disabled()) {
                            <button type="button" class="mfw__chip-remove" [attr.aria-label]="'Remove ' + m.label"
                                    (click)="toggle(m.id, false)"><i class="bi bi-x"></i></button>
                        }
                    </span>
                } @empty {
                    <span class="mfw__hint" data-test="memberships-none">No other groups.</span>
                }
            </div>

            @if (!disabled() && addable().length > 0) {
                @for (k of [addKey()]; track k) {
                    <app-lazy-select class="mfw__add" data-test="memberships-add" [options]="addable()"
                                     placeholder="Add a group" entityLabel="group"
                                     (valueChange)="add($event)" />
                }
            }

            <fieldset class="mfw__primary" data-test="memberships-primary">
                <legend class="mfw__legend">Primary group</legend>
                @for (m of everyMembership(); track m.id) {
                    <label class="mfw__primary-row">
                        <input type="radio" name="mfw-primary-{{ uid }}" [value]="m.id" [disabled]="disabled()"
                               [checked]="current().primaryGroupId === m.id" (change)="choosePrimary(m.id)" />
                        <span [attr.title]="m.tooltip">{{ m.label }}</span>
                        @if (m.elevation) {
                            <!-- The admin group as primary is the admin membership: the same lock, the same elevation. -->
                            <i class="bi bi-lock-fill mfw__lock" data-test="memberships-primary-lock"
                               title="Needs an elevated session" aria-label="needs an elevated session"></i>
                        }
                    </label>
                } @empty {
                    <div class="mfw__hint">Add a group to choose the primary one.</div>
                }
                @if (everyMembership().length > 0 && current().primaryGroupId === null) {
                    <div class="mfw__hint mfw__hint--ask" data-test="memberships-primary-ask">Choose the primary group.</div>
                }
            </fieldset>
        }
    `,
    styles: [`
        :host { display: block; }
        .mfw__state { display: flex; align-items: center; gap: 8px; color: var(--cms-text-muted); padding: 4px 0; }
        .mfw__admin { padding: 8px 0 10px; margin-bottom: 10px; border-bottom: 1px solid var(--cms-border); }
        .mfw__admin-row { display: inline-flex; align-items: center; gap: 8px; margin: 0; cursor: pointer; }
        .mfw__admin-label { font-weight: 600; color: var(--cms-text); }
        .mfw__lock { color: var(--cms-text-muted); font-size: .85em; }
        .mfw__chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
        .mfw__chip {
            display: inline-flex; align-items: center; gap: 2px; max-width: 100%;
            padding: 2px 4px 2px 10px; border-radius: 999px; font-size: .8125rem;
            background: var(--cms-surface-muted); border: 1px solid var(--cms-border); color: var(--cms-text);
        }
        .mfw__primary-mark {
            margin-left: 4px; padding: 0 6px; border-radius: 999px; font-size: .6875rem; font-weight: 600;
            background: var(--cms-surface); border: 1px solid var(--cms-border-strong); color: var(--cms-text);
        }
        .mfw__chip--unknown { font-style: italic; color: var(--cms-text-muted); }
        .mfw__chip-remove {
            display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px;
            border: 0; border-radius: 50%; background: transparent; color: var(--cms-text-muted); cursor: pointer;
        }
        .mfw__chip-remove:hover { background: var(--cms-border); color: var(--cms-text); }
        .mfw__add { display: block; max-width: 320px; margin-bottom: 12px; }
        .mfw__primary { border: 0; padding: 0; margin: 0; }
        .mfw__legend { font-size: .875rem; font-weight: 600; margin-bottom: 4px; color: var(--cms-text); }
        .mfw__primary-row { display: flex; align-items: center; gap: 8px; margin: 2px 0; font-size: .875rem; }
        .mfw__hint { color: var(--cms-text-muted); font-size: .8125rem; }
        .mfw__hint--ask { color: var(--cms-warning-text); }
    `],
})
export class MembershipsFieldWidgetComponent {
    readonly value = input<unknown>();
    readonly config = input<Record<string, unknown>>({});
    readonly disabled = input(false);
    readonly valueChange = input<(value: unknown) => void>(() => {});

    private static next = 0;
    readonly uid = ++MembershipsFieldWidgetComponent.next;

    private readonly http = inject(HttpClient);
    private readonly destroyRef = inject(DestroyRef);

    readonly choices = signal<MembershipChoice[]>([]);
    readonly loading = signal(true);
    readonly failed = signal(false);
    readonly addKey = signal(0);

    /** The value as last emitted here or received from the form. */
    private readonly local = signal<MembershipsValue | null>(null);
    readonly current = computed<MembershipsValue>(() => this.local() ?? asValue(this.value()));

    private readonly url = computed<string | null>(() => {
        const ds = this.config()['dataSource'] as { url?: unknown } | undefined;
        return typeof ds?.url === 'string' ? ds.url : null;
    });

    readonly adminChoice = computed<MembershipChoice | null>(() => this.choices().find(c => c.admin) ?? null);

    private labelOf(id: string): { label: string; unknown: boolean; tooltip: string | null; elevation: boolean } {
        const c = this.choices().find(x => x.id === id);
        return c
            ? { label: c.label, unknown: false, tooltip: c.unnamed ? c.name : null, elevation: c.elevation }
            : { label: UNKNOWN_GROUP, unknown: true, tooltip: null, elevation: false };
    }

    private sorted(ids: readonly string[]): Array<{ id: string; label: string; unknown: boolean; tooltip: string | null; elevation: boolean }> {
        return ids.map(id => ({ id, ...this.labelOf(id) }))
            .sort((a, b) => Number(a.unknown) - Number(b.unknown) || a.label.localeCompare(b.label));
    }

    /** The memberships drawn as chips: every one but the administrator group, which stands apart. */
    readonly memberships = computed(() => {
        const admin = this.adminChoice()?.id;
        return this.sorted(this.current().groupIds.filter(id => id !== admin));
    });

    /** Every membership, the administrator group included: the primary is chosen among these. */
    readonly everyMembership = computed(() => this.sorted(this.current().groupIds));

    readonly addable = computed<LazySelectOption[]>(() => {
        const have = new Set(this.current().groupIds);
        return this.choices().filter(c => !c.admin && !have.has(c.id)).map(c => ({ id: c.id, label: c.label }));
        // An unnamed group is offered as "Unnamed group"; its key shows once it is a chip, in the chip's tooltip.
    });

    constructor() {
        effect(() => {
            // A new value from the form (a reset, the loaded account) replaces what was chosen here.
            this.value();
            this.local.set(null);
        });
        effect(() => {
            if (this.url() !== null) this.load();
        });
    }

    load(): void {
        const url = this.url();
        if (url === null) { this.loading.set(false); this.failed.set(true); return; }
        this.loading.set(true);
        this.failed.set(false);
        this.http.get<unknown>(url).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: body => { this.choices.set(asChoices(body)); this.loading.set(false); },
            error: () => { this.loading.set(false); this.failed.set(true); },
        });
    }

    isMember(id: string): boolean {
        return this.current().groupIds.includes(id);
    }

    private emit(next: MembershipsValue): void {
        this.local.set(next);
        this.valueChange()(next);
    }

    toggle(id: string, on: boolean): void {
        const v = this.current();
        const ids = on ? (v.groupIds.includes(id) ? v.groupIds : [...v.groupIds, id]) : v.groupIds.filter(x => x !== id);
        const primary = v.primaryGroupId !== null && ids.includes(v.primaryGroupId) ? v.primaryGroupId : null;
        this.emit({ groupIds: ids, primaryGroupId: primary });
    }

    add(id: string): void {
        if (id === '') return;
        this.toggle(id, true);
        this.addKey.update(k => k + 1);
    }

    choosePrimary(id: string): void {
        const v = this.current();
        if (!v.groupIds.includes(id)) return;
        this.emit({ groupIds: v.groupIds, primaryGroupId: id });
    }
}
