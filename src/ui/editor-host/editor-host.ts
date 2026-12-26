import { InjectionToken, type Signal } from '@angular/core';

/** What a hosted editor hands its host: how to save its text over a version, and the text as it stands. */
export interface HostedEditor {
    /** Saves over `version`; answers the version written, or throws a {@link HostedSaveRefused}. */
    save(version: string): Promise<string>;
    /** The text as it stands now (what Save as writes). */
    text(): string;
    /**
     * Saves the content as it stands as a new file called `name`, never over a file, and answers where it is; throws a
     * {@link HostedSaveRefused} when it cannot, with 404 only for the file opened: a folder that is gone is a sentence of
     * its own, with 0. The file lies beside the one opened, or in `folder`, a path as the server
     * names it: for a person who may write the file and not its folder (403). The way on after a file was saved or
     * deleted by someone else. Either way the editor stays at the file it opened with its edits unsaved: it takes no
     * typing from before the content is read, the host none while the copy is written, and then the host ends this
     * editor and opens the copy. An editor without this cannot make a copy, and its host offers none.
     */
    copy?(name: string, folder?: string): Promise<HostedCopy>;
    /**
     * The copy is composed from the file as it was opened: once that is deleted (404) or no longer kept (410) none can be
     * made, and none is offered. May depend on the kind of the file: the host asks when it needs to know.
     */
    readonly copyNeedsOriginal?: boolean;
    /**
     * The file as opened at `version` with the changes made since, to keep on the person's own computer; nothing is
     * written on the server. For a file of a host with an {@link EditorHost.address}, where no copy can be laid beside it:
     * the way on after a refused save. Throws a {@link HostedSaveRefused} when there is none.
     */
    withChanges?(version: string): Promise<Blob>;
}

/**
 * The addresses of a file that has no path among the person's own files: one somebody shared, which the server knows by
 * its id. Whole addresses, ready to be asked.
 */
export interface HostedFileAddress {
    /** Read with GET: what the editor's own address answers for a path. */
    readonly open: string;
    /** Saved to with PUT, `If-Match` naming the version opened. */
    readonly save: string;
    /** Asked with POST, `If-Match` and the body of a save: answers the file with the changes in it and writes nothing. */
    readonly withChanges: string;
}

/** Where a hosted editor saved its copy. */
export interface HostedCopy {
    /** As the server answered it: the name may have been given an ending, or another one. */
    readonly path: string;
    /** What the copy left out, in finished sentences, for the host to show: the editor that knows is gone by then. */
    readonly said?: readonly string[];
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
    /**
     * Where the file is read and saved, when it is not by its path. An editor that finds it here uses these and no other
     * address, takes the kind of the file from its name, and offers nothing that needs a place among the person's own files:
     * no copy, no preview, no download of its own. Absent, the editor goes by the path, as ever.
     */
    readonly address?: HostedFileAddress;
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
