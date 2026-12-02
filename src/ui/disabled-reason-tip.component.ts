import { ChangeDetectionStrategy, Component, ViewEncapsulation, signal } from '@angular/core';

/** The tip an action off for a reason draws: its reason, in the overlay layer. Read by sight only; the description is the host's. */
@Component({
    selector: 'cms-disabled-reason-tip',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: { class: 'cms-disabled-reason-tip', 'aria-hidden': 'true' },
    template: `{{ text() }}`,
    styles: [`
        .cms-disabled-reason-tip {
            display: block;
            max-width: 320px;
            padding: var(--cms-space-1, 4px) var(--cms-space-2, 8px);
            border-radius: var(--cms-radius-sm, 4px);
            background: var(--cms-sidebar-bg);
            color: var(--cms-on-chrome, #fff);
            font-size: var(--cms-font-size-label, 12px);
            font-weight: var(--cms-font-weight-regular, 400);
            line-height: 1.4;
            pointer-events: none;
        }
    `],
})
export class DisabledReasonTipComponent {
    readonly text = signal('');
}
