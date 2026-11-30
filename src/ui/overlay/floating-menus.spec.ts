import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { ErrorHandlerService } from '@coolms/core-angular';

import { ContextMenuComponent } from '../../context-menu/context-menu.component';
import { ContextMenuService } from '../../context-menu/context-menu.service';
import { LazySelectComponent } from '../lazy-select/lazy-select.component';
import { FloatingMenus } from '@coolms/core-angular';

@Component({
    standalone: true,
    imports: [LazySelectComponent, ContextMenuComponent],
    template: `<app-lazy-select [options]="rows" />
               <button type="button" data-test="opener">Open</button>
               <coolms-context-menu />`,
})
class Page {
    readonly rows = [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }];
}

/** One floating menu open in the whole app at a time, whichever kinds the two are. */
describe('FloatingMenus: one floating menu open at a time', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [Page],
            providers: [
                { provide: HttpClient, useValue: {} },
                { provide: Router, useValue: {} },
                { provide: ErrorHandlerService, useValue: {} },
                { provide: Store, useValue: { selectSnapshot: () => null } },
            ],
        });
    });

    it('opening one closes the other, both ways, and the focus stays where the person put it', async () => {
        const f = TestBed.createComponent(Page);
        document.body.appendChild(f.nativeElement);
        f.detectChanges();
        const host = f.nativeElement as HTMLElement;
        const svc = TestBed.inject(ContextMenuService);
        const settle = async (): Promise<void> => {
            f.detectChanges();
            await new Promise((r) => setTimeout(r, 20));
            f.detectChanges();
        };
        const dropdown = (): Element | null => document.querySelector('.lzs-dropdown');
        const menu = (): Element | null => host.querySelector('.ctx-menu');

        host.querySelector<HTMLElement>('.lzs-trigger')!.click();
        await settle();
        expect(dropdown()).withContext('the select is open').not.toBeNull();

        const opener = host.querySelector<HTMLButtonElement>('[data-test="opener"]')!;
        svc.openFrom(opener, [{ id: 'one', label: 'One' }], () => undefined);
        await settle();
        expect(menu()).withContext('the menu opened').not.toBeNull();
        expect(dropdown()).withContext('and the select closed').toBeNull();

        host.querySelector<HTMLElement>('.lzs-trigger')!.click();
        await settle();
        expect(dropdown()).withContext('the select opened again').not.toBeNull();
        expect(menu()).withContext('and the menu closed').toBeNull();
        expect(document.activeElement).withContext('the select\'s search keeps the focus, not the menu\'s button').not.toBe(opener);
        host.remove();
    });

    it('a menu that closes on its own gives the place up', () => {
        const menus = TestBed.inject(FloatingMenus);
        const closed: string[] = [];
        const a = (): void => { closed.push('a'); };
        const b = (): void => { closed.push('b'); };
        menus.claim(a);
        menus.release(a);
        menus.claim(b);
        expect(closed).withContext('a, released, is not closed again').toEqual([]);
        menus.claim(a);
        expect(closed).toEqual(['b']);
    });
});
