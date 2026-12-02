import { TestBed } from '@angular/core/testing';
import { UserPreferencesService } from '@coolms/core-angular';

import { EDITOR_DIALOGS_STATE, EditorDialogSize, type EditorDialogKind } from './editor-dialog-size';

/** The person's remembered UI state, as UserPreferencesService keeps it: page entries by key. */
function prefsOf(initial: Record<string, Record<string, unknown>> = {}) {
    const pages: Record<string, Record<string, unknown>> = JSON.parse(JSON.stringify(initial));
    const writes: Array<[string, Record<string, unknown>]> = [];
    return {
        writes,
        pages,
        getPageState: <T>(key: string): T | null => (pages[key] as T) ?? null,
        setPageState: (key: string, state: Record<string, unknown>): void => {
            pages[key] = { ...(pages[key] ?? {}), ...state };
            writes.push([key, state]);
        },
    };
}

describe('EditorDialogSize', () => {
    function sizeWith(prefs: ReturnType<typeof prefsOf>): EditorDialogSize {
        TestBed.configureTestingModule({ providers: [{ provide: UserPreferencesService, useValue: prefs }] });
        return TestBed.inject(EditorDialogSize);
    }

    it('the first time, an editor opens in the large dialog, not maximized', () => {
        const size = sizeWith(prefsOf());
        for (const kind of ['workflow-designer', 'decision-table', 'requirements-diagram', 'documents', 'image-editor'] as const) {
            expect(size.maximized(kind)).withContext(kind).toBeFalse();
        }
    });

    it('opens as the person last left it, each kind on its own', () => {
        const size = sizeWith(prefsOf({ [EDITOR_DIALOGS_STATE]: { 'workflow-designer': true } }));
        expect(size.maximized('workflow-designer')).toBeTrue();
        expect(size.maximized('decision-table')).toBeFalse();
    });

    it('a choice is kept in the person\'s remembered UI state, beside the panels\' widths, and holds at once', () => {
        const prefs = prefsOf();
        const size = sizeWith(prefs);
        size.set('documents', true);
        expect(size.maximized('documents')).toBeTrue();
        expect(prefs.writes).toEqual([[EDITOR_DIALOGS_STATE, { documents: true }]]);
        size.set('documents', false);
        expect(size.maximized('documents')).toBeFalse();
        expect(prefs.pages[EDITOR_DIALOGS_STATE]).toEqual({ documents: false });
        expect(size.maximized('image-editor' as EditorDialogKind)).withContext('another kind untouched').toBeFalse();
    });

    it('a value that is not true reads as the large dialog', () => {
        const size = sizeWith(prefsOf({ [EDITOR_DIALOGS_STATE]: { 'image-editor': 'yes', documents: 1 } }));
        expect(size.maximized('image-editor')).toBeFalse();
        expect(size.maximized('documents')).toBeFalse();
    });
});
