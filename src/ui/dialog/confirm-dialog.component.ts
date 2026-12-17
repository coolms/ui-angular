import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ModalComponent } from '../modal/modal.component';

/** What a confirmation asks beside its yes: one answer in the person's own words. */
export interface ConfirmQuestion {
    readonly label:     string;
    /** Said under the field; '' for nothing. */
    readonly hint:      string;
    readonly maxLength: number;
    /** Whether the action waits for an answer. */
    readonly required:  boolean;
}

/**
 * Data passed in by {@link NativeDialogService.confirm} via CDK
 * `Dialog.open(..., { data })`. All fields pre-resolved (no `?`) so the
 * template stays binding-only.
 */
export interface ConfirmDialogContentData {
    title:        string;
    message:      string;
    confirmLabel: string;
    /** Empty string hides the Cancel button (X + backdrop still cancel). */
    cancelLabel:  string;
    danger:       boolean;
    /** Asked under the message; the dialog then closes with the answer, trimmed, in place of true. */
    question?:    ConfirmQuestion;
}

/**
 * A2/A3 dialog convergence -- the confirm dialog now renders the platform
 * `<app-modal>` chrome (CDK overlay, `cms-dialog` shape) so it looks like a
 * sibling of every form dialog instead of the old bespoke native `<dialog>`.
 *
 * Opened by {@link NativeDialogService} through CDK `Dialog.open()`, which
 * provides `DialogRef` + `DIALOG_DATA`. The `<app-modal>` close (X) /
 * backdrop / Esc all resolve to `false` (CDK closes with `undefined`);
 * the explicit buttons resolve `true`/`false`. `ConfirmDialogService`'s
 * public API is unchanged -- callers are untouched.
 */
@Component({
    selector: 'app-confirm-dialog',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ModalComponent],
    template: `
        <app-modal [title]="data.title">
            <p style="margin: 0; white-space: pre-line;">{{ data.message }}</p>
            @if (data.question; as q) {
                <label class="confirm-question" for="confirm-question">{{ q.label }}</label>
                <textarea id="confirm-question" class="cms-input confirm-answer" rows="3" cdkFocusInitial data-test="confirm-question"
                          aria-describedby="confirm-question-hint" [attr.maxlength]="q.maxLength"
                          [value]="answer()" (input)="answer.set($any($event.target).value)"></textarea>
                <div class="confirm-hint" id="confirm-question-hint">{{ q.hint }} <span>{{ answer().length }} of {{ q.maxLength }}</span></div>
            }

            <div footer>
                <!-- A destructive confirm (danger) opens with Cancel focused (cdkFocusInitial, read by the dialog's focus
                     trap): Enter, Space or a repeated key never confirms what cannot be undone. -->
                @if (data.cancelLabel) {
                    <button type="button" class="cms-btn" [attr.cdkFocusInitial]="data.danger && !data.question ? '' : null" (click)="close(false)">
                        {{ data.cancelLabel }}
                    </button>
                }
                <button type="button"
                        class="cms-btn"
                        [class.cms-btn-danger]="data.danger"
                        [class.cms-btn-primary]="!data.danger"
                        [disabled]="!ready()"
                        (click)="confirm()">
                    {{ data.confirmLabel }}
                </button>
            </div>
        </app-modal>
    `,
    styles: [`
        .confirm-question { display: block; margin: 16px 0 5px; font-size: .8rem; font-weight: 600; color: var(--cms-text); }
        .confirm-answer { display: block; width: 100%; resize: vertical; }
        .confirm-hint { display: flex; justify-content: space-between; gap: 12px; margin-top: 4px; font-size: .75rem; color: var(--cms-text-muted); }
        .confirm-hint span { flex: none; }
    `],
})
export class ConfirmDialogComponent {
    readonly data = inject<ConfirmDialogContentData>(DIALOG_DATA);
    private readonly dialogRef = inject<DialogRef<boolean | string>>(DialogRef);
    protected readonly answer = signal('');
    protected readonly ready = computed(() => !this.data.question?.required || this.answer().trim() !== '');

    protected confirm(): void {
        this.dialogRef.close(this.data.question ? this.answer().trim() : true);
    }

    close(result: boolean): void {
        this.dialogRef.close(result);
    }
}
