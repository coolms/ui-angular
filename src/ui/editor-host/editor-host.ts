import { InjectionToken, type Signal } from '@angular/core';

/** What a hosted editor hands its host: how to save its text over a version, and the text as it stands. */
export interface HostedEditor {
    /** Saves over `version`; answers the version written, or throws a {@link HostedSaveRefused}. */
    save(version: string): Promise<string>;
    /** The text as it stands now (what Save as writes). */
    text(): string;
}

/** A command of a hosted editor that its host's bar draws. */
export interface HostedCommand {
    readonly id: string;
    readonly label: string;
    /** `download`: in the bar's Download menu. `more`: only in the one menu of a narrow bar, as the editor draws it itself elsewhere. */
    readonly place: 'download' | 'more';
    /** Why it cannot run now, or null when it can. */
    readonly disabledReason?: string | null;
    run(): void;
}

/**
 * The page an editor is drawn in, in place of its dialog: it draws the bar (the name, the mode, Save, Close) and runs
 * the editor shell; the editor draws only its body and tells the host what happens in it.
 */
export interface EditorHost {
    /** Read only, as the host's mode says; switched in place. */
    readonly readOnly: Signal<boolean>;
    /** Something in the editor changed. */
    changed(): void;
    /** The file cannot be edited here, and why. */
    refused(reason: string): void;
    /** The editor is ready to save. */
    register(editor: HostedEditor): void;
    /** The editor's own commands, for the bar to draw. A host without this leaves them to the editor. */
    offer?(commands: Signal<readonly HostedCommand[]>): void;
}

/** Present when an editor is drawn in a host page; absent, the editor is its own dialog. */
export const EDITOR_HOST = new InjectionToken<EditorHost>('EDITOR_HOST');

/** A save the server refused: its status (412 saved meanwhile, 404 deleted meanwhile) and its sentence, if any. */
export class HostedSaveRefused extends Error {
    constructor(readonly status: number, readonly sentence: string | null) {
        super(sentence ?? `The save was refused (${status}).`);
        this.name = 'HostedSaveRefused';
    }
}
