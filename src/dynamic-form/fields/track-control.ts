import { computed, effect, signal, untracked, type Signal } from '@angular/core';
import type { AbstractControl } from '@angular/forms';

/**
 * A field's control as a signal that also changes whenever the control's state does: its status (a validator's
 * errors, an error the host sets from a server's answer) and whether it was touched.
 *
 * A control's `invalid`, `touched` and `errors` are read outside signal tracking, so a `computed` that reads them
 * through the control alone was worked out once, when the field drew, and never again: no error was ever drawn under
 * a field, neither a required one nor a server's sentence. Read through this, such a computed follows the control.
 *
 * Call it in an injection context (a field's initializer): it subscribes to the control's events while the field
 * lives.
 */
export function trackControl<C extends AbstractControl | null>(control: Signal<C>): Signal<C> {
    const seen = signal(0);
    effect((onCleanup) => {
        const current = control();
        if (current === null) return;
        const sub = current.events.subscribe(() => untracked(() => seen.update((n) => n + 1)));
        onCleanup(() => sub.unsubscribe());
    });

    return computed(() => {
        seen();
        return control();
    }, { equal: () => false });
}
