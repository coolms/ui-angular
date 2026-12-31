import { Dialog } from '@angular/cdk/dialog';
import { type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BottomDrawerService } from '../layout/bottom-drawer.service';
import type { VfsNodeDto } from '../vfs/vfs.types';
import { FileEditorRegistry } from './file-editor-registry';
import { ToastService } from './toast.service';

class Here {}
class Fetched {}

const file = (mimeType: string, path = '/notes/one') => ({ path, mimeType, type: 'file' }) as VfsNodeDto;
const settled = () => new Promise(resolve => setTimeout(resolve, 0));

describe('the registry of file editors', () => {
    const dialog = { open: vi.fn() };
    const drawer = { open: vi.fn() };
    const toast = { error: vi.fn() };
    let registry: FileEditorRegistry;

    beforeEach(() => {
        vi.clearAllMocks();
        TestBed.configureTestingModule({
            providers: [
                { provide: Dialog, useValue: dialog },
                { provide: BottomDrawerService, useValue: drawer },
                { provide: ToastService, useValue: toast },
            ],
        });
        registry = TestBed.inject(FileEditorRegistry);
    });

    it('opens an editor that is here at once', () => {
        FileEditorRegistry.register('application/x-test-here', { component: Here });
        expect(registry.openFor(file('application/x-test-here'))).toBe(true);
        expect(dialog.open).toHaveBeenCalledWith(Here, expect.objectContaining({ data: { node: file('application/x-test-here') } }));
    });

    it('knows an editor that is fetched later from the start, and fetches nothing for the question', () => {
        const load = vi.fn(async (): Promise<Type<unknown>> => Fetched);
        FileEditorRegistry.register('application/x-test-later', { load });
        expect(registry.hasEditorForMime('application/x-test-later')).toBe(true);
        expect(registry.resolve(file('application/x-test-later'))?.load).toBe(load);
        expect(load).not.toHaveBeenCalled();
    });

    it('fetches an editor when its file is opened, as a dialog or in the drawer', async () => {
        FileEditorRegistry.register('application/x-test-later', { load: async () => Fetched });
        expect(registry.openFor(file('application/x-test-later'))).toBe(true);
        await settled();
        expect(dialog.open).toHaveBeenCalledWith(Fetched, expect.objectContaining({ panelClass: 'cms-editor-dialog' }));

        FileEditorRegistry.register('application/x-test-drawer', { load: async () => Fetched, mode: 'drawer' });
        registry.openFor(file('application/x-test-drawer'));
        await settled();
        expect(drawer.open).toHaveBeenCalledWith(Fetched, { node: file('application/x-test-drawer') });
        expect(dialog.open).toHaveBeenCalledTimes(1);
    });

    it('opens one editor for two presses while it is fetched, and another one for the next press', async () => {
        FileEditorRegistry.register('application/x-test-later', { load: async () => Fetched });
        registry.openFor(file('application/x-test-later'));
        registry.openFor(file('application/x-test-later'));
        await settled();
        expect(dialog.open).toHaveBeenCalledTimes(1);
        registry.openFor(file('application/x-test-later'));
        await settled();
        expect(dialog.open).toHaveBeenCalledTimes(2);
    });

    it('says so when an editor cannot be fetched, opens nothing, and tries again at the next press', async () => {
        const load = vi.fn<() => Promise<Type<unknown>>>().mockRejectedValueOnce(new TypeError('gone')).mockResolvedValue(Fetched);
        FileEditorRegistry.register('application/x-test-later', { load });
        registry.openFor(file('application/x-test-later'));
        await settled();
        expect(dialog.open).not.toHaveBeenCalled();
        expect(toast.error).toHaveBeenCalledWith('Reload the page and try again.', 'The editor could not be opened');
        registry.openFor(file('application/x-test-later'));
        await settled();
        expect(dialog.open).toHaveBeenCalledTimes(1);
    });
});
