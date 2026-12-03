import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, Injector, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs';
import { ElevationService, isElevationRefusal } from '@coolms/core-angular';
import { elevateOnce } from './elevate-once';
import { PAGE_CLOSURE } from './page-closure';
import { RELOAD_PAGE } from './reload-page';

/** What a page, a card or a line of text shows instead of its content. */
export type StateKind = 'loading' | 'empty' | 'error' | 'denied' | 'elevation-required';

/**
 * Where it stands, which sets its size: `page` (a pane or a page: the icon, the title, one line and at most one action,
 * centred both ways in the free area), `block` (a section inside a card: one muted line, no icon, aligned with the
 * card's text), or `inline` (small, beside text).
 */
export type StatePlacement = 'page' | 'block' | 'inline';

/** The one thing a state offers to do about itself: Retry for an error, or what an empty state suggests. */
export interface StateAction {
    readonly label: string;
    readonly run: () => void;
}

/** The kind's mark, for every kind but loading, which turns a spinner instead. */
const ICON: Readonly<Record<Exclude<StateKind, 'loading'>, string>> = {
    'empty': 'inbox',
    'error': 'exclamation-triangle',
    'denied': 'slash-circle',
    'elevation-required': 'shield-lock',
};

/**
 * The state component of the UI contract (`state` in design-tokens' components.json): one component, one API and one
 * look from the tokens for every state a page, a card or a line of text can be in instead of its content.
 *
 *   <cms-state kind="loading" title="Reading your mailboxes" placement="page" />
 *   <cms-state kind="error" [title]="message()" [error]="failure()" [action]="{ label: 'Retry', run: load }" />
 *
 * A loading state shows its spinner only after `--cms-state-delay`, so a read that answers sooner shows nothing; its
 * title is in the live region from the start. Every kind is a polite status. An error whose cause is a refusal for want
 * of elevation is shown as the elevation state, as the error banner shows it, and any other refusal (a 403) as
 * `denied`, with no action -- retrying a refusal is refused again. The Elevate flow is the banner's:
 * once the session is elevated the page is loaded again where the shell provides that, else `elevated` fires.
 */
@Component({
    selector: 'cms-state',
    standalone: true,
    // The title input is drawn as the component's heading; a title attribute left on the host would be a tooltip
    // over everything the component draws.
    host: {
        '[class.cms-state-host--inline]': "placement() === 'inline'",
        '[class.cms-state-host--page]': "placement() === 'page'",
        '[attr.title]': 'null',
    },
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="cms-state" [class]="'cms-state cms-state--' + placement()" [attr.data-kind]="shownKind()"
             role="status" aria-live="polite">
            @if (shownKind() === 'loading') {
                <span class="cms-state__spinner" data-test="state-spinner" aria-hidden="true"></span>
            } @else if (placement() !== 'block') {
                <i class="bi cms-state__icon" [class]="'bi cms-state__icon bi-' + icon()" aria-hidden="true"></i>
            }
            <span class="cms-state__text">
                <span class="cms-state__title">{{ title() }}</span>
                @if (description() && placement() !== 'block') {
                    <span class="cms-state__description">{{ description() }}</span>
                }
            </span>
            @if (shownKind() === 'elevation-required') {
                <button type="button" class="cms-btn cms-btn-primary cms-state__action" data-test="elevate"
                        [disabled]="asking()" (click)="elevate()">Elevate</button>
                @if (unavailable()) {
                    <span class="cms-state__description" data-test="elevation-unavailable">
                        Elevation isn't available here. Ask an administrator.
                    </span>
                }
            } @else if (shownKind() !== 'denied' && actionShown(); as label) {
                <button type="button" data-test="state-action"
                        [class]="placement() === 'block' ? 'cms-btn cms-btn-sm cms-btn-link cms-state__action' : 'cms-btn cms-state__action'"
                        (click)="act()">{{ label }}</button>
            }
        </div>
    `,
    styles: [`
        :host { display: block; }
        :host(.cms-state-host--inline) { display: inline-block; }
        /* A page state fills the free area it stands in, so it is centred both ways there. */
        :host(.cms-state-host--page) { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
        .cms-state {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: var(--cms-state-gap, var(--cms-space-3, 12px));
            text-align: center;
        }
        .cms-state--page {
            flex: 1 1 auto;
            min-height: 100%;
            padding: var(--cms-state-page-padding-block, var(--cms-space-8, 32px)) var(--cms-state-page-padding-inline, var(--cms-space-4, 16px));
            color: var(--cms-state-description-color, var(--cms-text-muted));
        }
        /* A section inside a card: one muted line, aligned with the card's text; no icon, no description. */
        .cms-state--block {
            flex-direction: row;
            flex-wrap: wrap;
            align-items: baseline;
            justify-content: flex-start;
            gap: var(--cms-space-2, 8px);
            text-align: start;
            padding: 0;
            color: var(--cms-state-block-color, var(--cms-text-muted));
            font-size: var(--cms-state-block-size, var(--cms-font-size-body, 14px));
        }
        .cms-state--inline {
            display: inline-flex;
            flex-direction: row;
            gap: var(--cms-space-2, 8px);
            text-align: start;
            font-size: var(--cms-font-size-meta, .8125rem);
            color: var(--cms-text-muted);
        }
        .cms-state__text { display: flex; flex-direction: column; gap: var(--cms-state-text-gap, var(--cms-space-1, 4px)); align-items: inherit; }
        .cms-state--inline .cms-state__text, .cms-state--block .cms-state__text { flex-direction: row; gap: var(--cms-space-2, 8px); }
        .cms-state--page .cms-state__title {
            color: var(--cms-state-title-color, var(--cms-text));
            font-weight: var(--cms-state-title-weight, var(--cms-font-weight-semibold, 600));
            font-size: var(--cms-state-title-size, var(--cms-font-size-body, 14px));
        }
        .cms-state--page .cms-state__description {
            color: var(--cms-state-description-color, var(--cms-text-muted));
            font-size: var(--cms-state-description-size, var(--cms-font-size-body, 14px));
            max-width: var(--cms-state-measure, 48ch);
        }
        .cms-state--inline .cms-state__title { color: inherit; }
        .cms-state--block .cms-state__title { color: inherit; font-weight: inherit; }
        .cms-state--block[data-kind='error'] { color: var(--cms-danger-text); }
        /* A narrow box wraps the action's label at its words rather than letting the button run out of it. */
        .cms-state__action { max-width: 100%; white-space: normal; }
        .cms-state--block .cms-state__action { padding: 0; }
        .cms-state__icon { color: var(--cms-state-icon-color, var(--cms-text-muted)); line-height: 1; }
        .cms-state--page .cms-state__icon { font-size: var(--cms-state-icon-size-page, 32px); }
        .cms-state--inline .cms-state__icon { font-size: 1em; }
        .cms-state[data-kind='error'] .cms-state__icon { color: var(--cms-danger); }
        .cms-state__spinner {
            --cms-state-size: var(--cms-spinner-size-block, 24px);
            box-sizing: border-box;
            flex: 0 0 auto;
            width: var(--cms-state-size);
            height: var(--cms-state-size);
            border: var(--cms-spinner-stroke, 2px) solid var(--cms-spinner-track, var(--cms-border));
            border-top-color: var(--cms-spinner-color, var(--cms-accent-text));
            border-radius: 50%;
            animation: cms-state-turn var(--cms-spinner-duration, 800ms) linear infinite;
        }
        .cms-state--page .cms-state__spinner { --cms-state-size: var(--cms-spinner-size-page, 32px); }
        .cms-state--inline .cms-state__spinner, .cms-state--block .cms-state__spinner { --cms-state-size: var(--cms-spinner-size-inline, 16px); align-self: center; }
        /* A loading state appears only after the delay: a read that answers sooner shows nothing. Its words are in the
           live region from the start; only what is seen waits. */
        .cms-state[data-kind='loading'] { animation: cms-state-appear 0s linear var(--cms-state-delay, 300ms) both; }
        @keyframes cms-state-turn { to { transform: rotate(360deg); } }
        @keyframes cms-state-appear { from { opacity: 0; } to { opacity: 1; } }
        @keyframes cms-state-pulse { 50% { opacity: .35; } }
        @media (prefers-reduced-motion: reduce) {
            .cms-state__spinner { animation: cms-state-pulse 1.6s ease-in-out infinite; }
        }
    `],
})
export class StateComponent {
    readonly kind = input.required<StateKind>();
    readonly title = input.required<string>();
    /** Why, or what to do: one line under the title on a page. A state inside a card (block) is its title alone. */
    readonly description = input<string>('');
    /** The empty kind's icon (a Bootstrap Icons name without `bi-`), drawn on a page; the other kinds have their own. */
    readonly iconName = input<string>('');
    /** Where it stands; page unless the caller says otherwise: a section inside a card asks for block. */
    readonly placement = input<StatePlacement>('page');
    /** Retry for an error, or what an empty state suggests; elevation-required offers Elevate of its own. */
    readonly action = input<StateAction | null>(null);
    /**
     * The same action bound the Angular way: its label here, its handler on `(acted)` --
     * `actionLabel="Retry" (acted)="load()"`. Either form, or both: a press runs `action` and emits `acted`.
     */
    readonly actionLabel = input<string>('');
    readonly acted = output<void>();
    /** The failure an error state describes: a refusal for want of elevation is shown as the elevation state. */
    readonly error = input<unknown>(null);
    /** The session is elevated and there is no page to load again: the host loads its content again. */
    readonly elevated = output<void>();

    protected readonly shownKind = computed<StateKind>(() => {
        if (this.kind() !== 'error') {
            return this.kind();
        }
        const error = this.error();
        if (isElevationRefusal(error)) {
            return 'elevation-required';
        }
        // A refusal is the server's last word: Retry would only be refused again, so it is shown as one, with no action.
        return error instanceof HttpErrorResponse && 403 === error.status ? 'denied' : 'error';
    });
    protected readonly icon = computed(() => {
        const kind = this.shownKind();
        if (kind === 'loading') return '';
        return kind === 'empty' && this.iconName() !== '' ? this.iconName() : ICON[kind];
    });
    /** The action's label, from either form; '' when there is no action. */
    protected readonly actionShown = computed(() => this.action()?.label ?? this.actionLabel());
    protected readonly asking = signal(false);
    /** The installation cannot elevate: the button opened nothing, and the person is told so. */
    protected readonly unavailable = signal(false);

    // Resolved when Elevate is pressed: a state that never offers it does not bring the session's elevation along.
    private readonly injector = inject(Injector);
    private readonly reloadPage = inject(RELOAD_PAGE, { optional: true });

    constructor() {
        // While this state asks for elevation in place of content -- as drawn, so an error holding an elevation
        // refusal counts -- the page is closed to the person. A state beside text (inline) closes nothing.
        const closure = inject(PAGE_CLOSURE, { optional: true });
        if (closure) {
            effect(() => (this.shownKind() === 'elevation-required' && this.placement() !== 'inline'
                ? closure.close(this) : closure.open(this)));
            inject(DestroyRef).onDestroy(() => closure.open(this));
        }
    }

    protected act(): void {
        this.action()?.run();
        this.acted.emit();
    }

    /**
     * Elevate, then what was refused runs again, once: the state's own action (its Retry) where it offers one, so a
     * screen in a dialog loads again in place; else the page, where the shell can load it again; else the host is told.
     * A cancelled or failed prompt runs nothing.
     */
    protected elevate(): void {
        this.asking.set(true);
        elevateOnce(this.injector.get(ElevationService)).pipe(
            finalize(() => this.asking.set(false)),
        ).subscribe(outcome => {
            if (outcome === 'elevated') {
                if (this.actionShown() !== '') {
                    this.act();
                } else if (this.reloadPage) {
                    this.reloadPage();
                } else {
                    this.elevated.emit();
                }
            } else if (outcome === 'unavailable') {
                this.unavailable.set(true);
            }
        });
    }
}
