import {
    afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, linkedSignal, signal,
} from '@angular/core';
import { ElevationService } from '@coolms/core-angular';
import { ElevationRequiredComponent } from './elevation-required.component';
import { PAGE_CLOSURE } from './page-closure';

/**
 * What a window with a form shows when the elevation ends while it is open: the window stays with everything typed in
 * it, covered with "Elevate to continue"; once the session is elevated again the cover goes and the person saves.
 * Nothing is closed and nothing is sent. The server goes on refusing a save without elevation, whatever is drawn.
 *
 * One line inside any window that needs an elevated session, anywhere under its `.cms-dialog`:
 *   <cms-elevation-cover />
 * The window's header stays free, so it can still be closed by its own Close (which asks about unsaved changes where
 * the window does). All else in the window is out of reach, by keyboard too, while it is covered. A window opened
 * before the session was elevated is not covered: it shows its own state for that.
 */
@Component({
    selector: 'cms-elevation-cover',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ElevationRequiredComponent],
    // The state is drawn in a window: it says nothing about the page behind it.
    providers: [{ provide: PAGE_CLOSURE, useValue: null }],
    template: `
        @if (covered()) {
            <div class="cms-elevation-cover" data-test="elevation-cover" [style.top.px]="top()">
                <cms-elevation-required title="Elevate to continue"
                    hint="Your elevated session has ended. What you typed is kept, and you can save it after elevating." />
            </div>
        }
    `,
    styles: [`
        :host { display: contents; }
        .cms-elevation-cover {
            position: absolute; inset: 0; z-index: 5; overflow: auto;
            display: flex; flex-direction: column; justify-content: safe center;
            background: var(--cms-surface); border-radius: 0 0 var(--cms-radius-lg, 8px) var(--cms-radius-lg, 8px);
        }
    `],
})
export class ElevationCoverComponent {
    private readonly elevation = inject(ElevationService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly injector = inject(Injector);

    /** Whether the session was elevated at any time while the window was open. */
    private readonly wasElevated = linkedSignal<boolean, boolean>({
        source: () => this.elevation.elevated(),
        computation: (now, before) => now || before?.value === true,
    });
    readonly covered = computed(() => this.wasElevated() && !this.elevation.elevated());
    /** Where the cover begins: under the window's header. */
    protected readonly top = signal(0);

    private held: HTMLElement[] = [];
    private focused: HTMLElement | null = null;

    constructor() {
        effect(() => (this.covered() ? this.cover() : this.uncover()));
        inject(DestroyRef).onDestroy(() => this.uncover());
    }

    private cover(): void {
        const root = this.host.closest<HTMLElement>('.cms-dialog');
        if (root === null || this.held.length > 0) return;
        const active = document.activeElement;
        this.focused = active instanceof HTMLElement && root.contains(active) ? active : null;
        if (getComputedStyle(root).position === 'static') root.style.position = 'relative';
        this.top.set(root.querySelector<HTMLElement>('.cms-dialog-header')?.offsetHeight ?? 0);
        // Everything beside the way from the cover up to the window, but its header.
        for (let at: HTMLElement = this.host; at !== root; at = at.parentElement!) {
            for (const other of Array.from(at.parentElement!.children)) {
                if (other === at || !(other instanceof HTMLElement) || other.matches('.cms-dialog-header, [inert]')) continue;
                other.setAttribute('inert', '');
                this.held.push(other);
            }
        }
        afterNextRender(() => this.host.querySelector<HTMLElement>('button')?.focus(), { injector: this.injector });
    }

    private uncover(): void {
        for (const one of this.held) one.removeAttribute('inert');
        this.held = [];
        this.focused?.focus();
        this.focused = null;
    }
}
