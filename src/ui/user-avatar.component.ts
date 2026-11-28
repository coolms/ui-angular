import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
    selector: 'app-user-avatar',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <span class="uav" role="img" [attr.aria-label]="accessibleName" [style.width.px]="px" [style.height.px]="px">
            @if (user?.avatarUrl) {
                <img [src]="user!.avatarUrl" alt=""
                     [style.width.px]="px" [style.height.px]="px"
                     style="border-radius:50%; object-fit:cover; display:block" />
            } @else {
                <div aria-hidden="true" [style.width.px]="px" [style.height.px]="px"
                     [style.background]="user?.avatarColor || 'var(--cms-text-muted)'"
                     [style.fontSize]="fontSize"
                     style="border-radius:50%; display:flex; align-items:center; justify-content:center;
                            color:var(--cms-text-inverse); font-weight:600">
                    {{ initial }}
                </div>
            }
            @if (dotColor) {
                <span class="uav__dot" aria-hidden="true"
                      [style.width.px]="dotPx" [style.height.px]="dotPx"
                      [style.background]="dotColor"
                      [title]="status"></span>
            }
        </span>
    `,
    styles: [`
        .uav { position: relative; display: inline-flex; flex-shrink: 0; }
        /* Presence dot — bottom-right, ringed in the surface color so it
           reads against both a photo and a colored-initials avatar. */
        .uav__dot { position: absolute; right: 0; bottom: 0; border-radius: 50%;
                    border: 2px solid var(--cms-surface, #fff); box-sizing: content-box; }
    `],
})
export class UserAvatarComponent {
    @Input() user?: {
        avatarUrl?:   string | null;
        avatarColor?: string | null;
        /** The name the initial is taken from. */
        firstName?:   string | null;
        /** Never shown; with no name the avatar shows "?". */
        identifier?:  string;
    } | null;

    @Input() size: 'sm' | 'md' | 'lg' = 'md';

    /**
     * The host's words for a person with no name to show (none given, or one the viewer may not read), the same
     * label its lists use: the accessible name when the name is blank. "?" when left out. The avatar still shows "?".
     */
    @Input() unnamedLabel?: string | null;

 /** Self-set presence status (online/away/busy/offline) -> colored dot,. */
    @Input() status?: string | null;

    private static readonly DOT: Record<string, string> = {
        online:  '#22c55e',
        away:    '#f59e0b',
        busy:    '#ef4444',
        offline: '#9ca3af',
    };

    get px(): number {
        return this.size === 'sm' ? 24 : this.size === 'md' ? 40 : 80;
    }

    get fontSize(): string {
        return this.size === 'sm' ? '0.65rem' : this.size === 'md' ? '1rem' : '2rem';
    }

    get initial(): string {
        const letter = (this.user?.firstName ?? '').match(/[\p{L}\p{N}]/u);
        return letter ? letter[0].toUpperCase() : '?';
    }

    /** What a screen reader says: the name, or the host's label for no name, then the presence when it shows. */
    get accessibleName(): string {
        const name = (this.user?.firstName ?? '').trim();
        const named = name !== '' ? name : ((this.unnamedLabel ?? '').trim() || '?');
        return this.dotColor !== null ? `${named}, ${this.status}` : named;
    }

    /** Dot color for the current status, or null when unset/unknown (no dot). */
    get dotColor(): string | null {
        return this.status ? (UserAvatarComponent.DOT[this.status] ?? null) : null;
    }

    get dotPx(): number {
        return this.size === 'sm' ? 7 : this.size === 'md' ? 11 : 18;
    }
}
