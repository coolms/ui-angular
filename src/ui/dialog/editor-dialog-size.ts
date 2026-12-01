import { Injectable, inject, signal } from '@angular/core';
import { UserPreferencesService } from '@coolms/core-angular';

/** The editors that open in a dialog that can be maximized, each remembered on its own. */
export type EditorDialogKind = 'workflow-designer' | 'decision-table' | 'requirements-diagram' | 'documents' | 'image-editor';

/** The page-state entry, in the person's remembered UI state, that keeps each editor kind's dialog size. */
export const EDITOR_DIALOGS_STATE = 'editorDialogs';

/**
 * Whether an editor's dialog opens maximized: per person and per editor kind, as they last left it, kept where the
 * person's other remembered UI state is (UserPreferencesService, beside the panels' widths): on the server for every
 * device, never a setting of theirs. The first time an editor opens it is the large dialog, not maximized. Every editor
 * dialog reads its size here when it opens and tells it when the person maximizes or restores it.
 */
@Injectable({ providedIn: 'root' })
export class EditorDialogSize {
    private readonly prefs = inject(UserPreferencesService);
    /** Choices made in this page, read before the store answers again. */
    private readonly held = signal<Partial<Record<EditorDialogKind, boolean>>>({});

    /** How the editor's dialog opens: maximized as the person last left it, else the large dialog. */
    maximized(kind: EditorDialogKind): boolean {
        const here = this.held()[kind];
        if (undefined !== here) {
            return here;
        }
        const kept = this.prefs.getPageState<Partial<Record<EditorDialogKind, unknown>>>(EDITOR_DIALOGS_STATE);
        return true === kept?.[kind];
    }

    /** The person maximized or restored the editor's dialog: kept for the next time this kind of editor opens. */
    set(kind: EditorDialogKind, maximized: boolean): void {
        this.held.update(held => ({ ...held, [kind]: maximized }));
        this.prefs.setPageState(EDITOR_DIALOGS_STATE, { [kind]: maximized });
    }
}
