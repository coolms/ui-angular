import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ModalComponent } from '../modal/modal.component';

/** What the person chose: save and go on, go on without saving, or stay where they are. */
export type UnsavedChangesChoice = 'save' | 'discard' | 'cancel';

/** What the question names, and whether the editor can save from it. */
export interface UnsavedChangesDialogData {
    /** The thing with unsaved changes, when there is a name for it. */
    readonly what?: string;
    /** False for an editor that cannot save from here: then only Don't save and Cancel are offered. */
    readonly canSave?: boolean;
}

/**
 * The one question asked before unsaved changes would be lost: Save, Don't save or Cancel (without Save for an
 * editor that cannot save from here). Cancel has the focus, so Enter, Space or a repeated key never throws work away;
 * the X, the backdrop and Esc are Cancel too.
 */
@Component({
    selector: 'app-unsaved-changes-dialog',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ModalComponent],
    template: `
        <app-modal [title]="canSave ? 'Save your changes?' : 'Discard unsaved changes?'">
            <p style="margin: 0;">{{ message }}</p>
            <div footer>
                <button type="button" class="cms-btn" cdkFocusInitial data-choice="cancel" (click)="close('cancel')">Cancel</button>
                <button type="button" class="cms-btn cms-btn-danger" data-choice="discard" (click)="close('discard')">Don't save</button>
                @if (canSave) {
                    <button type="button" class="cms-btn cms-btn-primary" data-choice="save" (click)="close('save')">Save</button>
                }
            </div>
        </app-modal>
    `,
})
export class UnsavedChangesDialogComponent {
    private readonly data = inject<UnsavedChangesDialogData | null>(DIALOG_DATA, { optional: true });
    private readonly dialogRef = inject<DialogRef<UnsavedChangesChoice>>(DialogRef);

    readonly canSave = this.data?.canSave !== false;
    readonly message = this.data?.what
        ? `"${this.data.what}" has changes that have not been saved. If you do not save them, they are lost.`
        : 'Your changes have not been saved. If you do not save them, they are lost.';

    close(choice: UnsavedChangesChoice): void {
        this.dialogRef.close(choice);
    }
}
