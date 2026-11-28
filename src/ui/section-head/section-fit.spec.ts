import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { ErrorHandlerService } from '@coolms/core-angular';

import { ContextMenuComponent } from '../../context-menu/context-menu.component';
import { ContextMenuService } from '../../context-menu/context-menu.service';
import { CmsPageHeaderComponent } from '../cms-page-header.component';
import type { ToolbarAction } from '../page-toolbar.component';
import { CmsSectionHeadComponent, type SectionHeadAction, type SectionHeadPrimary } from './cms-section-head.component';
import { givingWayUnits } from './cms-section-actions.component';
import { firstFit, sectionPlans, titleKeepsFloor, type SectionPlan, type SectionShape } from './section-fit';

const TITLE = 'Mail of the design team';
const WIDE = 900;
/** Wide enough for all of either header. */
const START = 800;
const STEP = 14;

@Component({
    standalone: true,
    imports: [CmsSectionHeadComponent, CmsPageHeaderComponent, ContextMenuComponent],
    template: `
        <div data-test="box" [style.width.px]="width()" style="position: absolute; left: 0; top: 0">
            @if (page()) {
                <cms-page-header [title]="title()" icon="envelope" [subtitle]="description()" [actions]="actions()"
                                 (actionClick)="chosen.push($event)">
                    <span header-meta data-test="meta" style="display: flex; flex-wrap: wrap; gap: 4px">
                        <span data-test="elsewhere" data-said-elsewhere style="padding: 0 4px">mail-design</span>
                        <span data-test="only-here" style="padding: 0 4px">Draft</span>
                        @if (extra()) {
                            <span data-test="only-here-2" title="Pinned since May" style="padding: 0 4px">Pinned</span>
                        }
                    </span>
                    <span header-actions data-test="status" style="padding: 0 6px">Online</span>
                </cms-page-header>
            } @else {
                <cms-section-head [title]="title()" icon="envelope" [description]="description()" [primary]="primary()" [more]="more()"
                                  (action)="chosen.push($event)">
                    <span section-meta data-test="elsewhere" data-said-elsewhere style="padding: 0 4px">mail-design</span>
                    <span section-meta data-test="only-here" style="padding: 0 4px">Draft</span>
                    @if (extra()) {
                        <span section-meta data-test="only-here-2" title="Pinned since May" style="padding: 0 4px">Pinned</span>
                    }
                </cms-section-head>
            }
        </div>
        <coolms-context-menu />
    `,
})
class HostComponent {
    readonly page = signal(false);
    /** A second chip said only on the header, after the first. */
    readonly extra = signal(false);
    readonly width = signal(WIDE);
    readonly title = signal(TITLE);
    readonly description = signal('Write, read and sort mail');
    readonly primary = signal<SectionHeadPrimary | null>({ id: 'compose', label: 'Compose', icon: 'pencil-square' });
    readonly more = signal<SectionHeadAction[]>([{ id: 'add-mailbox', label: 'Add mailbox', icon: 'plus-lg' }]);
    readonly actions = signal<ToolbarAction[]>([
        { id: 'compose', icon: 'pencil-square', label: 'Compose', primary: true },
        { id: 'add-mailbox', icon: 'plus-lg', label: 'Add mailbox' },
    ]);
    readonly chosen: string[] = [];
}

/** A plan as one word: fit/bare (then "p" with the primary bare)/moved, then "pm" with the primary in More. */
const said = (p: SectionPlan): string => `${p.fit}/${p.loneBare ? 'l' : ''}${p.bare}${p.primaryBare ? 'p' : ''}/${p.moved}${p.primaryMoved ? '/pm' : ''}`;
const plansOf = (shape: Partial<SectionShape>): string[] => {
    const units = shape.units ?? [];
    return sectionPlans({ primary: 'icon', menuOnly: 0, ...shape, units, unitIcons: shape.unitIcons ?? units.map(() => true) }).map(said);
};

describe('what a header draws on its one line', () => {
    it('gives way in one order: the description, the chips said elsewhere, the other actions\' labels a unit at a time, the primary\'s label, then into More, the primary, and only then the title', () => {
        expect(plansOf({ units: [1, 1, 1] })).toEqual(['0/0/0', '1/0/0', '2/0/0', '2/1/0', '2/2/0', '2/3/0', '2/3p/0', '2/3p/2', '2/3p/3', '2/3p/3/pm', '3/3p/3/pm', '5/3p/3/pm']);
    });

    it('never leaves one action alone in More: the first move takes two, and a lone primary keeps its icon', () => {
        expect(plansOf({ units: [1] })).withContext('one other action: it and the primary go together').toEqual(['0/0/0', '1/0/0', '2/0/0', '2/1/0', '2/1p/0', '2/1p/1/pm', '3/1p/1/pm', '5/1p/1/pm']);
        expect(plansOf({ units: [] })).withContext('the primary alone').toEqual(['0/0/0', '1/0/0', '2/0/0', '2/0p/0', '3/0p/0', '5/0p/0']);
        expect(plansOf({ units: [2, 1] })).withContext('a unit of two may go first').toEqual(['0/0/0', '1/0/0', '2/0/0', '2/1/0', '2/2/0', '2/2p/0', '2/2p/1', '2/2p/2', '2/2p/2/pm', '3/2p/2/pm', '5/2p/2/pm']);
        expect(plansOf({ units: [1], menuOnly: 1, loneIcon: true })).withContext('a single menu-only button gives up its label first').toEqual(['0/0/0', '1/0/0', '2/0/0', '2/l0/0', '2/l1/0', '2/l1p/0', '2/l1p/1', '2/l1p/1/pm', '3/l1p/1/pm', '5/l1p/1/pm']);
        expect(plansOf({ units: [1], menuOnly: 1 })).withContext('a menu-only action is in More already').toEqual(['0/0/0', '1/0/0', '2/0/0', '2/1/0', '2/1p/0', '2/1p/1', '2/1p/1/pm', '3/1p/1/pm', '5/1p/1/pm']);
    });

    it('skips the label steps of actions with no icon, and with no primary moves only the others', () => {
        expect(plansOf({ primary: 'label', units: [1, 1], unitIcons: [false, false] })).toEqual(['0/0/0', '1/0/0', '2/0/0', '2/0/2', '2/0/2/pm', '3/0/2/pm', '5/0/2/pm']);
        expect(plansOf({ units: [1, 1], unitIcons: [false, true] })).withContext('a unit with no icon keeps its label').toEqual(['0/0/0', '1/0/0', '2/0/0', '2/2/0', '2/2p/0', '2/2p/2', '2/2p/2/pm', '3/2p/2/pm', '5/2p/2/pm']);
        expect(plansOf({ primary: 'none', units: [1, 1] })).toEqual(['0/0/0', '1/0/0', '2/0/0', '2/1/0', '2/2/0', '2/2/2', '3/2/2', '5/2/2']);
        expect(plansOf({ primary: 'none', units: [] })).toEqual(['0/0/0', '1/0/0', '2/0/0', '3/0/0', '5/0/0']);
        // The title is cut only after every action has given way: no plan before the last two cuts it.
        for (const shape of [{ units: [1, 1, 1] }, { units: [1] }, { primary: 'none' as const, units: [1, 1] }]) {
            const all = plansOf(shape);
            expect(all.slice(0, -2).every((plan) => +plan.split('/')[0] <= 2)).withContext(JSON.stringify(shape)).toBeTrue();
            expect(all.slice(-2).map((plan) => plan.split('/')[0])).toEqual(['3', '5']);
        }
    });

    it('takes the first plan that fits, else the last', () => {
        expect(firstFit([0, 1, 2, 3], (s) => s >= 2)).toBe(2);
        expect(firstFit([0, 1], () => false)).withContext('the last step, when none fits').toBe(1);
    });

    it('gives way by the server\'s priority, lower first and one number together; then the rest, the last declared first; 0 never', () => {
        const units = givingWayUnits([
            { id: 'a', label: 'A' }, { id: 'b', label: 'B', overflow: 2 }, { id: 'c', label: 'C', overflow: 1 },
            { id: 'd', label: 'D', overflow: 2 }, { id: 'e', label: 'E' }, { id: 'x', label: 'X', overflow: 0 },
        ]);
        expect(Object.fromEntries(units)).toEqual({ c: 1, b: 2, d: 2, e: 3, a: 4 });
    });

    it('keeps 64px of a title, or all of a shorter one', () => {
        expect(titleKeepsFloor(64, 300)).toBeTrue();
        expect(titleKeepsFloor(60, 300)).toBeFalse();
        expect(titleKeepsFloor(40, 40)).toBeTrue();
        expect(titleKeepsFloor(30, 40)).toBeFalse();
    });
});

for (const page of [false, true]) {
    describe(page ? 'cms-page-header on one line' : 'cms-section-head on one line', () => {
        let f: ComponentFixture<HostComponent>;
        const el = (): HTMLElement => f.nativeElement as HTMLElement;
        const q = <T extends HTMLElement = HTMLElement>(s: string): T => el().querySelector<T>(s)!;
        const row = (): HTMLElement => q('[data-section-row]');
        const title = (): HTMLElement => q('[data-section-title]');
        const description = (): HTMLElement => q('[data-section-description]');
        const primary = (): HTMLElement => q('[data-action="primary"]');
        const more = (): HTMLElement | null => el().querySelector('[data-action="more"]');
        const label = (): HTMLElement => q('[data-action="primary"] .cms-section-head__label');
        const other = (): HTMLElement => q('[data-action="other"]');
        const otherLabel = (): HTMLElement => q('[data-action="other"] .cms-section-head__label');
        const fit = (): number => Number(row().getAttribute('data-fit'));
        const bare = (): number => Number(row().getAttribute('data-bare'));
        const primaryBare = (): boolean => row().hasAttribute('data-primary-bare');
        const inMore = (): boolean => row().hasAttribute('data-primary-moved');
        /** The row's plan as one word: fit/bare ("p" with the primary bare), then "pm" with the primary in More. */
        const stage = (): string => `${fit()}/${bare()}${primaryBare() ? 'p' : ''}${inMore() ? '/pm' : ''}`;
        const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
        const draws = (e: HTMLElement | null): boolean => e !== null && e.getBoundingClientRect().width > 2;

        async function settle(): Promise<void> {
            f.detectChanges();
            await frame();
            await frame();
            f.detectChanges();
        }
        async function wide(px: number): Promise<void> {
            f.componentInstance.width.set(px);
            await settle();
        }
        /**
         * The first width, from wide to narrow, that draws the plan. A step may be narrower than STEP (the primary and
         * the last action into More free little more than More takes): where a STEP passes from one stage to another,
         * the widths between are read one by one.
         */
        async function narrowTo(plan: string): Promise<number> {
            let was = '';
            for (let w = START; w > 20; w -= STEP) {
                await wide(w);
                if (stage() === plan) return w;
                if (was !== '' && stage() !== was) {
                    for (let x = w + STEP - 1; x > w; x--) {
                        await wide(x);
                        if (stage() === plan) return x;
                    }
                    await wide(w);
                }
                was = stage();
            }
            throw new Error(`no width draws ${plan}`);
        }
        /** Nothing the row draws reaches over another part of it, or past it. */
        function oneLine(): void {
            const parts = [title(), ...Array.from(row().querySelectorAll<HTMLElement>('[data-test="elsewhere"], [data-test="only-here"], [data-test="only-here-2"], [data-section-description], [data-test="status"], [data-action]'))]
                .filter((e) => draws(e)).map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left);
            for (let i = 1; i < parts.length; i++) {
                expect(parts[i].left).withContext(`parts ${i - 1} and ${i} at ${f.componentInstance.width()}`).toBeGreaterThanOrEqual(parts[i - 1].right - 1);
            }
            const r = row().getBoundingClientRect();
            expect(parts[parts.length - 1].right).withContext(`inside the row at ${f.componentInstance.width()}`).toBeLessThanOrEqual(r.right + 1);
            const middle = r.top + r.height / 2;
            for (const p of parts) {
                expect(p.top).toBeLessThan(middle);
                expect(p.bottom).toBeGreaterThan(middle);
            }
        }
        const elsewhere = (): HTMLElement => q('[data-test="elsewhere"]');
        const onlyHere = (): HTMLElement => q('[data-test="only-here"]');
        const cut = (): boolean => title().scrollWidth - title().clientWidth > 1;
        /**
         * The least width that draws all of the line, read off what is drawn at a width with room to spare: the row's
         * padding, each part's own width and the gaps between them; a box that grows (the page header's main) counted by
         * its own parts.
         */
        function needed(): number {
            const natural = (box: HTMLElement): number => {
                const css = getComputedStyle(box);
                const parts = Array.from(box.children).filter((c): c is HTMLElement => c instanceof HTMLElement
                    && c.getBoundingClientRect().width > 0 && getComputedStyle(c).position !== 'absolute');
                const gap = parseFloat(css.columnGap) || 0;
                const own = parts.reduce((sum, c) => sum + (parseFloat(getComputedStyle(c).flexGrow) > 0 ? natural(c) : c.getBoundingClientRect().width), 0);

                return own + gap * Math.max(0, parts.length - 1) + parseFloat(css.paddingLeft) + parseFloat(css.paddingRight);
            };

            return Math.ceil(natural(row()));
        }
        /** Narrower and narrower from `from`, until the primary is in More. */
        async function sweep(from: number, each: (w: number) => void): Promise<number> {
            let w = from;
            for (; w > 100; w -= STEP) {
                await wide(w);
                each(w);
                if (inMore()) break;
            }
            return w;
        }
        const state = (): string => [stage(), draws(description()), draws(elsewhere()), title().clientWidth, draws(label()), draws(otherLabel()), draws(primary())].join(' ');

        beforeEach(async () => {
            TestBed.configureTestingModule({
                imports: [HostComponent],
                providers: [
                    { provide: HttpClient, useValue: {} },
                    { provide: Router, useValue: {} },
                    { provide: ErrorHandlerService, useValue: {} },
                    { provide: Store, useValue: { selectSnapshot: () => null } },
                ],
            });
            f = TestBed.createComponent(HostComponent);
            f.componentInstance.page.set(page);
            document.body.appendChild(f.nativeElement);
            await document.fonts.ready;
            await settle();
        });
        afterEach(() => {
            TestBed.inject(ContextMenuService).close();
            el().remove();
        });

        it('draws all of it from exactly the width its content needs, and gives way just under it', async () => {
            await wide(2000);
            expect(fit()).toBe(0);
            const need = needed();
            await wide(need + 1);
            expect(fit()).withContext(`all of it at ${need + 1}, its content needing ${need}`).toBe(0);
            await wide(need - 4);
            expect(fit()).withContext(`given way at ${need - 4}`).toBeGreaterThan(0);
        });

        it('gives way in order as it narrows, never wraps, and one width has one answer', async () => {
            const height = row().getBoundingClientRect().height;
            const chip = onlyHere().getBoundingClientRect().width;
            const whole = title().scrollWidth;
            await wide(2000);
            const from = needed() + 1;
            const seen: Record<number, string> = {};
            const steps: string[] = [];
            const last = await sweep(from, (w) => {
                seen[w] = state();
                if (steps[steps.length - 1] !== stage()) steps.push(stage());
                expect(row().getBoundingClientRect().height).withContext(`one line at ${w}`).toBe(height);
                oneLine();
                expect(draws(description())).withContext(`the description at ${w}`).toBe(fit() === 0);
                if (fit() <= 2) expect(cut()).withContext(`the title whole while an action can give way, at ${w}`).toBeFalse();
                if (fit() >= 2) expect(title().clientWidth).toBeGreaterThanOrEqual(63);
                expect(draws(elsewhere())).withContext(`the chip said elsewhere at ${w}`).toBe(fit() < 2);
                if (cut()) expect(draws(elsewhere())).withContext(`the chip gives way before the title is cut, at ${w}`).toBeFalse();
                expect(onlyHere().getBoundingClientRect().width).withContext(`the chip said only here, at ${w}`).toBe(chip);
                expect(draws(otherLabel())).withContext(`the other action's label at ${w}`).toBe(bare() < 1);
                expect(draws(other())).withContext(`the other action a button at ${w}`).toBe(!inMore());
                expect(draws(label())).withContext(`the primary's label at ${w}`).toBe(!primaryBare());
                expect(draws(more())).withContext(`More at ${w}`).toBe(inMore());
            });
            expect(steps).withContext(`every step, once and in order, from ${from} to ${last}`).toEqual(['0/0', '1/0', '2/0', '2/1', '2/1p', '2/1p/pm']);
            for (let w = last; w <= from; w += STEP) {
                await wide(w);
                expect(state()).withContext(`back at ${w}`).toBe(seen[w]);
            }
            expect(title().scrollWidth).toBe(whole);
        }, 30000);

        it('keeps the title whole until every action has given way, then cuts it down to 64px, and keeps a shorter title whole', async () => {
            const before = await narrowTo('2/1p/pm');
            expect(cut()).withContext('every action in More, the title still whole').toBeFalse();
            const at = await narrowTo('3/1p/pm');
            expect(at).withContext('the title is cut only narrower than that').toBeLessThan(before);
            expect(title().clientWidth).withContext('cut').toBeLessThan(title().scrollWidth);
            await wide(Math.max(40, at - 400));
            expect(title().clientWidth).withContext('down to about its least').toBeLessThan(64 + 2 * STEP);
            expect(getComputedStyle(title()).textOverflow).toBe('ellipsis');
            expect(getComputedStyle(title()).display).withContext('an ellipsis needs a block, whatever the page styles say').toBe('block');
            expect(title().title).toBe(TITLE);

            f.componentInstance.title.set('Hi');
            f.componentInstance.width.set(WIDE);
            await settle();
            await narrowTo('2/1p/pm');
            expect(title().scrollWidth - title().clientWidth).withContext('the short title is whole').toBeLessThanOrEqual(1);
        }, 30000);

        it('leaves the description where assistive technology reads it', async () => {
            await narrowTo('1/0');
            const css = getComputedStyle(description());
            expect(css.display).not.toBe('none');
            expect(css.visibility).toBe('visible');
            expect(description().getAttribute('aria-hidden')).toBeNull();
            expect(description().textContent!.trim()).toBe('Write, read and sort mail');
            expect(draws(description())).toBeFalse();
        }, 30000);

        it('an action as its icon: its label is its tooltip and its name; the primary keeps its accent; disabled, the label then the reason', async () => {
            await narrowTo('2/1');
            expect(draws(other().querySelector('.bi-plus-lg'))).toBeTrue();
            expect(draws(otherLabel())).toBeFalse();
            expect(other().title).toBe('Add mailbox');
            expect(other().textContent!.trim()).withContext('its name').toBe('Add mailbox');
            expect(draws(label())).withContext('the primary still with its label').toBeTrue();
            await narrowTo('2/1p');
            expect(primary().classList).withContext('its accent kept').toContain('cms-btn-primary');
            expect(draws(primary())).toBeTrue();
            expect(draws(primary().querySelector('.bi-pencil-square'))).toBeTrue();
            expect(draws(label())).toBeFalse();
            expect(primary().title).toBe('Compose');
            expect(primary().textContent!.trim()).withContext('its name').toBe('Compose');
            expect(primary().getAttribute('aria-label')).toBeNull();

            const reason = 'No mailbox can send.';
            f.componentInstance.primary.set({ id: 'compose', label: 'Compose', icon: 'pencil-square', disabled: true, reason });
            f.componentInstance.actions.set([{ id: 'compose', icon: 'pencil-square', label: 'Compose', primary: true, disabled: true, refusal: reason }, { id: 'add-mailbox', icon: 'plus-lg', label: 'Add mailbox' }]);
            await settle();
            expect(stage()).toBe('2/1p');
            expect(primary().title).toBe(`Compose: ${reason}`);
            expect(el().querySelector('#' + primary().getAttribute('aria-describedby')!)!.textContent).toBe(reason);
            expect(primary().querySelector('.cms-section-head__label')!.textContent).toBe('Compose');

            await wide(WIDE);
            expect(primary().title).withContext('with its label, the reason alone').toBe(reason);
        }, 30000);

        it('in More, the primary goes last and is first in its menu, with the other action; it emits as ever; More leaves with them', async () => {
            await wide(WIDE);
            expect(draws(more())).withContext('no More while the actions fit').toBeFalse();
            await narrowTo('2/1p/pm');
            expect(draws(primary())).toBeFalse();
            expect(draws(other())).toBeFalse();
            more()!.click();
            f.detectChanges();
            const menu = TestBed.inject(ContextMenuService).menu()!;
            expect(menu.items.map((i) => i.id)).toEqual(['compose', 'add-mailbox']);
            menu.onAction('compose');
            await Promise.resolve();
            expect(f.componentInstance.chosen).toEqual(['compose']);
            TestBed.inject(ContextMenuService).close();

            f.componentInstance.more.set([]);
            f.componentInstance.actions.set([{ id: 'compose', icon: 'pencil-square', label: 'Compose', primary: true }]);
            await settle();
            for (const w of [WIDE, 300, 160, 90]) {
                await wide(w);
                expect(draws(more())).withContext(`never a More for one action, at ${w}`).toBeFalse();
                expect(draws(primary())).withContext(`the primary stays, at ${w}`).toBeTrue();
            }
        }, 30000);

        it('a menu-only action is in More at every width; alone there, it is a button', async () => {
            f.componentInstance.more.set([{ id: 'add-mailbox', label: 'Add mailbox', icon: 'plus-lg' }, { id: 'remove', label: 'Remove', icon: 'trash', danger: true, overflow: 0 }]);
            f.componentInstance.actions.set([
                { id: 'compose', icon: 'pencil-square', label: 'Compose', primary: true },
                { id: 'add-mailbox', icon: 'plus-lg', label: 'Add mailbox' },
                { id: 'remove', icon: 'trash', label: 'Remove', danger: true, overflow: 0 },
            ]);
            await settle();
            await wide(WIDE);
            const lone = (): HTMLElement => q('[data-action="menu-only"]');
            expect(draws(lone())).withContext('alone, a button').toBeTrue();
            expect(draws(more())).toBeFalse();
            // Narrower: the other action goes into More alone, as the menu-only one makes it two there.
            let w = WIDE;
            for (; w > 20 && !row().hasAttribute('data-menu'); w -= STEP) await wide(w);
            expect(inMore()).withContext('the primary still out').toBeFalse();
            expect(draws(other())).withContext('gone into More with the menu-only one').toBeFalse();
            expect(draws(lone())).toBeFalse();
            expect(draws(more())).toBeTrue();
            more()!.click();
            f.detectChanges();
            expect(TestBed.inject(ContextMenuService).menu()!.items.map((i) => i.id)).toEqual(['add-mailbox', 'remove']);
        }, 30000);

        it('the focus goes with the primary into More, and back', async () => {
            await narrowTo('2/1p/pm');
            await wide(WIDE);
            primary().focus();
            expect(document.activeElement).toBe(primary());
            await narrowTo('2/1p/pm');
            expect(document.activeElement).withContext('on More').toBe(more());
            await wide(WIDE);
            expect(document.activeElement).withContext('back on the primary').toBe(primary());

            more()!.focus();
            await narrowTo('2/1p/pm');
            await wide(WIDE);
            // More leaves with nothing in it; the focus it had goes to an action the row still draws, never to the page.
            expect(draws(more())).toBeFalse();
            expect(row().contains(document.activeElement)).withContext('the focus stays in the row').toBeTrue();
            expect(draws(document.activeElement as HTMLElement)).withContext('on an action drawn').toBeTrue();
        }, 30000);

        it('without a primary the other action goes to its icon, never alone into More; a primary with no icon keeps its label', async () => {
            f.componentInstance.primary.set(null);
            f.componentInstance.actions.set([{ id: 'add-mailbox', icon: 'plus-lg', label: 'Add mailbox' }]);
            await settle();
            for (const w of [300, 160, 90]) {
                await wide(w);
                expect(['0/0', '1/0', '2/0', '2/1', '3/1', '5/1']).withContext(`at ${w}`).toContain(stage());
                expect(draws(more())).withContext(`no More for one action, at ${w}`).toBeFalse();
            }
            f.componentInstance.primary.set({ id: 'compose', label: 'Compose' });
            f.componentInstance.more.set([]);
            f.componentInstance.actions.set([{ id: 'compose', icon: '', label: 'Compose', primary: true }]);
            for (const w of [2000, 300, 160, 90]) {
                await wide(w);
                expect(draws(label())).withContext(`its label at ${w}`).toBeTrue();
                expect(draws(more())).toBeFalse();
            }
        }, 30000);

        it('answers a change of its content, with no change of its width', async () => {
            await wide(2000);
            expect(fit()).toBe(0);
            f.componentInstance.description.set('A description far too long for this header to draw whole beside its title, whatever the size of its text: '.repeat(3));
            await settle();
            expect(fit()).toBe(1);
            f.componentInstance.description.set('Short');
            await settle();
            expect(fit()).toBe(0);
        });

        it('gives way with no title drawn too, as while a page is being read', async () => {
            f.componentInstance.title.set('');
            f.componentInstance.description.set('');
            await wide(START);
            expect(fit()).toBe(0);
            await wide(page ? 190 : 100);
            expect(bare() > 0 || primaryBare()).withContext('an action gave its label up').toBeTrue();
        });

        it('a chip said elsewhere hides before the title is cut; a chip said only here keeps its size', async () => {
            const at = await narrowTo('2/0');
            expect(draws(elsewhere())).toBeFalse();
            expect(getComputedStyle(elsewhere()).display).toBe('none');
            expect(draws(onlyHere())).toBeTrue();
            await wide(at + STEP);
            expect(fit()).toBe(1);
            expect(cut()).withContext('the title whole while the chip is there').toBeFalse();
            expect(draws(elsewhere())).toBeTrue();
        }, 30000);

        it('at last the chips said only here are cut, the last first, the title held at its least; and back', async () => {
            f.componentInstance.extra.set(true);
            f.componentInstance.primary.set(null);
            f.componentInstance.more.set([]);
            f.componentInstance.actions.set([]);
            await settle();
            await wide(START);
            const chipOf = (n: 1 | 2): HTMLElement => q(n === 1 ? '[data-test="only-here"]' : '[data-test="only-here-2"]');
            const natural = [chipOf(1).getBoundingClientRect().width, chipOf(2).getBoundingClientRect().width];
            const whole = title().scrollWidth;
            const height = row().getBoundingClientRect().height;
            let at = 0;
            for (let w = START; w > 60 && at === 0; w -= 4) {
                await wide(w);
                if (fit() === 5) at = w;
            }
            expect(at).withContext('the last step reached').toBeGreaterThan(0);
            let both = false;
            for (let w = at; w > 60 && !both; w -= 4) {
                await wide(w);
                expect(fit()).toBe(5);
                oneLine();
                expect(row().getBoundingClientRect().height).withContext(`one line at ${w}`).toBe(height);
                expect(Math.abs(title().getBoundingClientRect().width - Math.min(64, whole))).withContext(`the title held at ${w}`).toBeLessThanOrEqual(1);
                const [first, last] = [chipOf(1), chipOf(2)];
                for (const c of [first, last]) {
                    expect(draws(c)).withContext(`a chip said only here is drawn at ${w}`).toBeTrue();
                    expect(getComputedStyle(c).display).not.toBe('none');
                }
                const cutFirst = first.getBoundingClientRect().width < natural[0] - 1;
                const cutLast = last.getBoundingClientRect().width < natural[1] - 1;
                expect(cutLast || !cutFirst).withContext(`the last chip is cut before the first, at ${w}`).toBeTrue();
                if (cutLast) {
                    expect(last.scrollWidth).toBeGreaterThan(last.clientWidth);
                    expect(getComputedStyle(last).textOverflow).toBe('ellipsis');
                    expect(last.getAttribute('title')).withContext('its whole text its tooltip').toBe('Pinned');
                    expect(last.getAttribute('aria-label')).withContext('and its name').toBe('Pinned');
                }
                if (cutFirst) {
                    both = true;
                    expect(first.getAttribute('title')).toBe('Draft');
                    expect(first.getAttribute('aria-label')).toBe('Draft');
                    expect(last.getBoundingClientRect().width).withContext('the last at its least first').toBeLessThan(natural[1] / 2 + 12);
                }
            }
            expect(both).withContext('both chips cut before the row runs out').toBeTrue();
            expect(chipOf(2).getBoundingClientRect().width).withContext('cut at the narrowest').toBeLessThan(natural[1] - 1);

            await wide(START);
            expect(fit()).toBeLessThan(5);
            const last = chipOf(2);
            expect(last.getAttribute('title')).withContext('its own tooltip back').toBe('Pinned since May');
            expect(last.getAttribute('aria-label')).toBeNull();
            expect(last.style.maxWidth).toBe('');
            expect(Math.round(last.getBoundingClientRect().width)).toBe(Math.round(natural[1]));
            expect(title().style.width).toBe('');
        }, 30000);

        it('clips no focus ring: nothing from a button to the row cuts what overflows it', () => {
            for (let e: HTMLElement | null = primary().parentElement; e !== null && e !== el(); e = e.parentElement) {
                expect(getComputedStyle(e).overflowX).withContext(e.className).toBe('visible');
            }
        });

        if (page) {
            it('the meta and the controls keep their size, at 320 too', async () => {
                const sizes = (): number[] => ['[data-test="only-here"]', '[data-test="status"]'].map((s) => Math.round(q(s).getBoundingClientRect().width));
                const at = sizes();
                await wide(320);
                expect(sizes()).toEqual(at);
                oneLine();
                expect(row().getBoundingClientRect().height).toBeLessThan(60);
            });
        } else {
            it('a split primary is the icon and its chevron together; in More its entries follow it', async () => {
                f.componentInstance.primary.set({
                    id: 'upload', label: 'Upload', icon: 'upload', menuLabel: 'More ways to add', menu: [{ id: 'new-folder', label: 'New folder' }],
                });
                await settle();
                await narrowTo('2/1p');
                expect(draws(primary())).toBeTrue();
                expect(draws(q('[data-action="primary-menu"]'))).toBeTrue();
                expect(draws(label())).toBeFalse();
                oneLine();
                await narrowTo('2/1p/pm');
                expect(draws(q('[data-action="primary-menu"]'))).toBeFalse();
                more()!.click();
                f.detectChanges();
                expect(TestBed.inject(ContextMenuService).menu()!.items.map((i) => i.id)).toEqual(['upload', 'new-folder', 'add-mailbox']);
            }, 30000);
        }
    });
}
