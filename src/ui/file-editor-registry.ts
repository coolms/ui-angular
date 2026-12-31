import { inject, Injectable, Type } from '@angular/core';
import { Dialog } from '@angular/cdk/dialog';
import { BottomDrawerService } from '../layout/bottom-drawer.service';
import { ToastService } from './toast.service';
import { VfsNodeDto } from '../vfs/vfs.types';

/** The editor itself, or how to load it: one that is loaded costs nothing until its first file is opened. */
export type FileEditorSource =
    | { component: Type<unknown>; load?: undefined }
    | { component?: undefined; load: () => Promise<Type<unknown>> };

export type FileEditorDescriptor = FileEditorSource & {
    /**
     * 'dialog'  -- opened as a CDK full-screen dialog (DIALOG_DATA injection).
     *             Use this for existing editors built around @angular/cdk/dialog.
     * 'drawer'  -- opened in the resizable bottom panel (NgComponentOutlet inputs).
     *             Use this for new editors that accept @Input() properties.
     */
    mode?: 'dialog' | 'drawer';
};

/**
 * Registry that maps VFS node types and MIME patterns to editor components.
 *
 * Registration (typically in a feature's routes file):
 *   FileEditorRegistry.register('package', { component: PageEditorComponent, mode: 'dialog' });
 *   FileEditorRegistry.register('text/*', { component: CodeEditorComponent, mode: 'drawer' });
 *   FileEditorRegistry.register(XLSX_MIME, { load: () => import('./sheet').then(m => m.SheetComponent) });
 *
 * An editor registered with `load` is known at once, so menus and pages offer it, and fetched when it is opened.
 *
 * Resolution order: exact MIME -> wildcard MIME (text/*) -> NodeType -> null.
 */
@Injectable({ providedIn: 'root' })
export class FileEditorRegistry {
    private static readonly map = new Map<string, FileEditorDescriptor>();

    private readonly dialog       = inject(Dialog);
    private readonly bottomDrawer = inject(BottomDrawerService);
    private readonly toast        = inject(ToastService);
    /** The files whose editor is being fetched. */
    private readonly fetching     = new Set<string>();

    static register(key: string, descriptor: FileEditorDescriptor): void {
        FileEditorRegistry.map.set(key, descriptor);
    }

    static resolve(node: VfsNodeDto): FileEditorDescriptor | null {
        const mime = node.mimeType ?? '';

        if (mime && FileEditorRegistry.map.has(mime)) {
            return FileEditorRegistry.map.get(mime)!;
        }

        const wildcardKey = mime.includes('/') ? mime.split('/')[0] + '/*' : '';
        if (wildcardKey && FileEditorRegistry.map.has(wildcardKey)) {
            return FileEditorRegistry.map.get(wildcardKey)!;
        }

        if (FileEditorRegistry.map.has(node.type)) {
            return FileEditorRegistry.map.get(node.type)!;
        }

        return null;
    }

    resolve(node: VfsNodeDto): FileEditorDescriptor | null {
        return FileEditorRegistry.resolve(node);
    }

    /**
     * Whether an EDITOR is installed for `mime`, without needing a node.
     *
     * Callers that hold a MIME but no `VfsNodeDto` -- the Documents library
     * decides between labelling its action "View" or "Edit" -- would
     * otherwise have to fabricate a node just to ask. Same resolution order
     * as `resolve()` minus the NodeType fallback, which needs a node.
     */
    static hasEditorForMime(mime: string | null): boolean {
        if (null === mime || '' === mime) return false;
        if (FileEditorRegistry.map.has(mime)) return true;

        const wildcardKey = mime.includes('/') ? mime.split('/')[0] + '/*' : '';
        return wildcardKey !== '' && FileEditorRegistry.map.has(wildcardKey);
    }

    hasEditorForMime(mime: string | null): boolean {
        return FileEditorRegistry.hasEditorForMime(mime);
    }

    /**
     * Open the registered editor for `node`, routed by the descriptor's mode.
     *
     * Returns true when a registered editor was found and opened, false when
     * no editor is registered for this node (caller decides the fallback).
     */
    openFor(node: VfsNodeDto): boolean {
        const descriptor = FileEditorRegistry.resolve(node);
        if (!descriptor) return false;

        if (descriptor.load === undefined) this.show(descriptor.component, descriptor, node);
        else void this.fetchAndShow(descriptor.load, descriptor, node);
        return true;
    }

    /** One press opens one editor: a second one while it is fetched is the same press. */
    private async fetchAndShow(load: () => Promise<Type<unknown>>, descriptor: FileEditorDescriptor, node: VfsNodeDto): Promise<void> {
        if (this.fetching.has(node.path)) return;
        this.fetching.add(node.path);
        try {
            this.show(await load(), descriptor, node);
        } catch {
            this.toast.error('Reload the page and try again.', 'The editor could not be opened');
        } finally {
            this.fetching.delete(node.path);
        }
    }

    private show(component: Type<unknown>, descriptor: FileEditorDescriptor, node: VfsNodeDto): void {
        if ((descriptor.mode ?? 'dialog') === 'drawer') {
            this.bottomDrawer.open(component, { node });
        } else {
            this.dialog.open(component, {
                data:       { node },
                panelClass: 'cms-editor-dialog',
            });
        }
    }
}
