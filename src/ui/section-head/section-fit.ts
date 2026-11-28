import { DestroyRef, ElementRef, Injectable, NgZone, afterNextRender, inject, signal } from '@angular/core';

/**
 * How much of a header's text is drawn (`data-fit`): 0 all of it; 1 without the description, the title whole; 2 also
 * without the chips said elsewhere on the page (`data-said-elsewhere`), the title still whole; 3 the title cut where it
 * must be, down to its least; 5 the title held at its least and the chips said only here cut with an ellipsis, the last
 * first, each down to about one character. At 2 the actions give way (SectionPlan), all of them before the title is cut.
 */
export type SectionFit = 0 | 1 | 2 | 3 | 5;

/**
 * One way of drawing a header's line. `loneBare`: a single menu-only action drawn as a button, as its icon alone, the
 * first label to go (overflow 0 is the lowest priority). `bare`: how many of the other actions' giving-way units are
 * drawn as their icons alone, the first units first (an action with no icon keeps its label); `primaryBare`: the
 * primary as its icon too, keeping its accent. `moved`: how many units are in More, the first first. `primaryMoved`:
 * the primary in More too, last of all.
 */
export interface SectionPlan {
    readonly fit: SectionFit;
    readonly loneBare?: boolean;
    readonly bare: number;
    readonly primaryBare: boolean;
    readonly moved: number;
    readonly primaryMoved: boolean;
}

/**
 * What a header's actions are, for its plans. `units`: how many of the other actions each giving-way unit holds, the
 * first to go first; `unitIcons`: whether a unit has an action with an icon to stay as. `menuOnly`: the actions the
 * server keeps in More at every width.
 */
export interface SectionShape {
    readonly primary: 'none' | 'icon' | 'label';
    readonly units: readonly number[];
    readonly unitIcons: readonly boolean[];
    readonly menuOnly: number;
    /** The single menu-only action has an icon to stay as. */
    readonly loneIcon?: boolean;
}

/** How many actions More holds in a plan: never one alone, which is drawn as a button instead. */
export function menuCount(shape: SectionShape, plan: SectionPlan): number {
    const moved = shape.units.slice(0, plan.moved).reduce((sum, n) => sum + n, 0);

    return shape.menuOnly + moved + (plan.primaryMoved ? 1 : 0);
}

/**
 * Every plan a header may take, in order: the description, then the chips said elsewhere; then the other actions'
 * labels, a giving-way unit at a time, each staying as its icon; then the primary's label, the primary keeping its icon
 * and accent; then the other actions into More, a unit at a time, the first move taking two (one when a menu-only
 * action is there already), never leaving one alone in it; then the primary; only then the title is cut, down to its
 * least; at last the chips said only here are cut. The title stays whole while any action can still give way. An action
 * with no icon keeps its label.
 */
export function sectionPlans(shape: SectionShape): readonly SectionPlan[] {
    const plans: SectionPlan[] = ([0, 1, 2] as const).map((fit): SectionPlan => ({ fit, bare: 0, primaryBare: false, moved: 0, primaryMoved: false }));
    // A single menu-only action, drawn as a button, gives up its label first: overflow 0 is the lowest priority.
    const loneBare = shape.menuOnly === 1 && shape.loneIcon === true;
    const lone = loneBare ? { loneBare } : {};
    if (loneBare) plans.push({ fit: 2, ...lone, bare: 0, primaryBare: false, moved: 0, primaryMoved: false });
    let bare = 0;
    for (let u = 1; u <= shape.units.length; u++) {
        if (!shape.unitIcons[u - 1]) continue;
        bare = u;
        plans.push({ fit: 2, ...lone, bare, primaryBare: false, moved: 0, primaryMoved: false });
    }
    const primaryBare = shape.primary === 'icon';
    if (primaryBare) plans.push({ fit: 2, ...lone, bare, primaryBare, moved: 0, primaryMoved: false });
    for (let u = 1; u <= shape.units.length; u++) {
        const plan: SectionPlan = { fit: 2, ...lone, bare, primaryBare, moved: u, primaryMoved: false };
        if (menuCount(shape, plan) >= 2) plans.push(plan);
    }
    const moved = shape.units.length;
    if (shape.primary !== 'none') {
        const plan: SectionPlan = { fit: 2, ...lone, bare, primaryBare, moved, primaryMoved: true };
        if (menuCount(shape, plan) >= 2) plans.push(plan);
    }
    const last = plans[plans.length - 1];
    plans.push({ ...last, fit: 3 }, { ...last, fit: 5 });

    return plans;
}

/** The least of a title that is kept, in px; a shorter title is kept whole. */
export const SECTION_TITLE_FLOOR = 64;

/** The first plan that fits, else the last one. */
export function firstFit<T>(plans: readonly T[], fits: (plan: T) => boolean): T {
    return plans.find(fits) ?? plans[plans.length - 1];
}

/** Whether a title of `whole` px drawn `drawn` px wide keeps its least width. */
export function titleKeepsFloor(drawn: number, whole: number): boolean {
    return drawn >= Math.min(SECTION_TITLE_FLOOR, whole) - 1;
}

const whole = (e: HTMLElement): boolean => e.scrollWidth - e.clientWidth <= 1;

/** The parts of an element laid out on the line, however deep; what is laid over it (a menu) is not. */
function partsOf(e: Element, into: DOMRect[] = []): DOMRect[] {
    for (const child of Array.from(e.children)) {
        const position = getComputedStyle(child).position;
        if (position === 'absolute' || position === 'fixed') continue;
        const r = child.getBoundingClientRect();
        if (r.width > 0) into.push(r);
        partsOf(child, into);
    }
    return into;
}

/**
 * How far what a row draws runs out of where it belongs, in px; 0 or less when it fits: the row's parts past its
 * padding, and what each part holds past that part's own box, which a box that shrinks (a chips container that may wrap)
 * lets run over its neighbour without leaving the row.
 */
function overflowOf(box: HTMLElement): number {
    const css = getComputedStyle(box);
    const outer = box.getBoundingClientRect();
    const start = outer.left + box.clientLeft + parseFloat(css.paddingLeft);
    const end = start + box.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    let over = -Infinity;
    for (const child of Array.from(box.children)) {
        const position = getComputedStyle(child).position;
        if (position === 'absolute' || position === 'fixed') continue;
        const own = child.getBoundingClientRect();
        if (own.width === 0 && child.children.length === 0) continue;
        over = Math.max(over, own.right - end, start - own.left);
        for (const r of partsOf(child)) over = Math.max(over, r.right - Math.min(end, own.right), Math.max(start, own.left) - r.left);
    }

    return over === -Infinity ? 0 : over;
}

/** Whether what a row lays out fits inside its padding: a title gives way before this, an empty one has nothing to give. */
function holdsItsChildren(box: HTMLElement): boolean {
    return overflowOf(box) <= 1;
}

/** The styles a cut chip is drawn with: one line, cut with an ellipsis. */
const CUT: ReadonlyArray<readonly [string, string]> = [
    ['display', 'inline-block'], ['overflow', 'hidden'], ['text-overflow', 'ellipsis'], ['white-space', 'nowrap'],
    ['vertical-align', 'middle'], ['box-sizing', 'border-box'], ['flex-shrink', '0'], ['min-width', '0'],
];

/** A chip beside the title: an element there that holds text of its own, said only on the header. */
function onlyHereChips(row: HTMLElement): HTMLElement[] {
    const meta = row.querySelector<HTMLElement>('[data-section-meta]');
    if (meta === null) return [];

    return Array.from(meta.querySelectorAll<HTMLElement>('*')).filter((e) =>
        e.closest('[data-said-elsewhere]') === null && e.getBoundingClientRect().width > 0
        && Array.from(e.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== ''));
}

/** About one character and the ellipsis, inside the chip's own padding and border. */
function chipFloor(chip: HTMLElement): number {
    const css = getComputedStyle(chip);
    const frame = ['padding-left', 'padding-right', 'border-left-width', 'border-right-width']
        .reduce((sum, p) => sum + (parseFloat(css.getPropertyValue(p)) || 0), 0);

    return Math.ceil(frame + 1.6 * parseFloat(css.fontSize));
}

/** The plan a header starts from, before it is measured. */
const WHOLE: SectionPlan = { fit: 0, bare: 0, primaryBare: false, moved: 0, primaryMoved: false };

/**
 * Keeps a header on one line. Provided by the header; it reads the header's row (`data-section-row`), its title
 * (`data-section-title`), which alone shrinks on the line with its description (`data-section-description`), the
 * chips the host marks said elsewhere (`data-said-elsewhere`), which the styles hide from step 2, the chips said only
 * there (`data-section-meta`), cut at step 5, and the actions (cms-section-actions: the primary, the other actions
 * with their giving-way unit, the menu-only ones). It writes the plan on the row, which the styles follow: `data-fit`,
 * `data-bare` (how many units are their icons alone), `data-primary-bare`, `data-primary-moved`, `data-menu` (More
 * drawn), `data-lone` (a menu-only action alone, drawn as a button), and on each other action `data-bare` (its icon
 * alone) and `data-gone` (in More). It tries the plans in order whenever the row's width or
 * content changes, so one width has one answer.
 */
@Injectable()
export class SectionRowFit {
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly shown = signal<SectionPlan>(WHOLE);
    private redraw: (() => void) | null = null;
    private gone = false;
    /** The focus was taken into More with the action that had it. */
    private moved: string | null = null;
    readonly plan = this.shown.asReadonly();

    constructor() {
        const zone = inject(NgZone);
        const destroyed = inject(DestroyRef);
        afterNextRender(() => zone.runOutsideAngular(() => {
            const row = this.row();
            if (row === null || this.gone) return;
            const fit = (): void => this.fit();
            const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
            const content = new MutationObserver(fit);
            sizes?.observe(row);
            content.observe(row, { childList: true, subtree: true, characterData: true });
            // A web font that arrives after the first measuring changes every part's width but not the row's: measure
            // again when the fonts are ready, and whenever one finishes loading later.
            const fonts = typeof document === 'undefined' ? undefined : document.fonts;
            void fonts?.ready.then(() => { if (!this.gone) fit(); });
            const loaded = (): void => { if (!this.gone) fit(); };
            fonts?.addEventListener('loadingdone', loaded);
            destroyed.onDestroy(() => {
                sizes?.disconnect();
                content.disconnect();
                fonts?.removeEventListener('loadingdone', loaded);
            });
            fit();
        }));
        destroyed.onDestroy(() => { this.gone = true; });
    }

    /** What draws the row again, at once, when the step changes. */
    onChange(redraw: () => void): void {
        this.redraw = redraw;
    }

    private fit(): void {
        const row = this.row();
        if (row === null || this.gone || row.clientWidth === 0) return;
        this.uncut(row);
        const focused = document.activeElement instanceof HTMLElement && row.contains(document.activeElement) ? document.activeElement : null;
        const focusedAction = focused?.closest<HTMLElement>('[data-action]')?.getAttribute('data-action-id') ?? null;
        const shape = shapeOf(row);
        const plan = firstFit(sectionPlans(shape), (p) => this.fits(row, shape, p));
        this.apply(row, shape, plan);
        const changed = JSON.stringify(plan) !== JSON.stringify(this.shown());
        if (changed) {
            this.shown.set(plan);
            this.redraw?.();
        }
        // The focus goes with an action into More, and comes back with it.
        const more = row.querySelector<HTMLElement>('[data-action="more"]');
        if (focusedAction !== null && focused !== more && !drawn(focused)) {
            this.moved = focusedAction;
            if (more !== null && drawn(more)) more.focus({ preventScroll: true });
        } else if (this.moved !== null && focused === more) {
            const back = row.querySelector<HTMLElement>(`[data-action-id="${CSS.escape(this.moved)}"]`);
            if (back !== null && drawn(back)) {
                this.moved = null;
                back.focus({ preventScroll: true });
            }
        } else if (focused !== more) {
            this.moved = null;
        }
    }

    /** Writes a plan on the row: what the styles hide, shorten and draw. */
    private apply(row: HTMLElement, shape: SectionShape, plan: SectionPlan): void {
        row.setAttribute('data-fit', String(plan.fit));
        row.setAttribute('data-bare', String(plan.bare));
        toggle(row, 'data-primary-bare', plan.primaryBare);
        toggle(row, 'data-primary-moved', plan.primaryMoved);
        const count = menuCount(shape, plan);
        toggle(row, 'data-menu', count >= 2);
        toggle(row, 'data-lone', count === 1 && shape.menuOnly === 1);
        for (const single of Array.from(row.querySelectorAll<HTMLElement>('[data-action="menu-only"]'))) {
            toggle(single, 'data-bare', plan.loneBare === true && count === 1 && single.hasAttribute('data-has-icon'));
        }
        for (const other of Array.from(row.querySelectorAll<HTMLElement>('[data-action="other"]'))) {
            const unit = Number(other.getAttribute('data-unit'));
            toggle(other, 'data-bare', unit <= plan.bare && other.hasAttribute('data-has-icon'));
            toggle(other, 'data-gone', unit <= plan.moved);
        }
    }

    private fits(row: HTMLElement, shape: SectionShape, plan: SectionPlan): boolean {
        this.apply(row, shape, plan);
        if (plan.fit === 5) {
            this.cut(row);
            return holdsItsChildren(row);
        }
        if (!holdsItsChildren(row)) return false;
        const title = row.querySelector<HTMLElement>('[data-section-title]');
        if (title === null) return true;
        if (plan.fit === 3) return titleKeepsFloor(title.clientWidth, title.scrollWidth);
        if (plan.fit === 1 || plan.fit === 2) return whole(title);
        const description = row.querySelector<HTMLElement>('[data-section-description]');

        return whole(title) && (description === null || whole(description));
    }

    /** The title held at its least; the chips said only here cut, the last first, until the row holds them. */
    private cut(row: HTMLElement): void {
        const title = row.querySelector<HTMLElement>('[data-section-title]');
        if (title !== null) {
            title.style.setProperty('flex', 'none');
            title.style.setProperty('width', `${Math.min(SECTION_TITLE_FLOOR, title.scrollWidth)}px`);
            title.setAttribute('data-fit-held', '');
        }
        for (const chip of onlyHereChips(row).reverse()) {
            const over = overflowOf(row);
            if (over <= 1) return;
            const drawn = chip.getBoundingClientRect().width;
            const text = (chip.textContent ?? '').trim().replace(/\s+/g, ' ');
            chip.setAttribute('data-fit-cut', JSON.stringify({ title: chip.getAttribute('title'), label: chip.getAttribute('aria-label') }));
            for (const [name, value] of CUT) chip.style.setProperty(name, value);
            chip.style.setProperty('max-width', `${Math.max(chipFloor(chip), Math.floor(drawn - over))}px`);
            chip.setAttribute('title', text);
            chip.setAttribute('aria-label', text);
        }
    }

    /** Every chip and the title as the host drew them. */
    private uncut(row: HTMLElement): void {
        const title = row.querySelector<HTMLElement>('[data-fit-held]');
        if (title !== null) {
            title.style.removeProperty('flex');
            title.style.removeProperty('width');
            title.removeAttribute('data-fit-held');
        }
        for (const chip of Array.from(row.querySelectorAll<HTMLElement>('[data-fit-cut]'))) {
            const was = JSON.parse(chip.getAttribute('data-fit-cut') ?? '{}') as { title?: string | null; label?: string | null };
            for (const [name] of CUT) chip.style.removeProperty(name);
            chip.style.removeProperty('max-width');
            if (was.title == null) chip.removeAttribute('title'); else chip.setAttribute('title', was.title);
            if (was.label == null) chip.removeAttribute('aria-label'); else chip.setAttribute('aria-label', was.label);
            chip.removeAttribute('data-fit-cut');
        }
    }

    private row(): HTMLElement | null {
        return this.host.nativeElement.querySelector<HTMLElement>('[data-section-row]');
    }
}

/** Sets or removes a flag attribute. */
function toggle(e: HTMLElement, name: string, on: boolean): void {
    if (on) e.setAttribute(name, '');
    else e.removeAttribute(name);
}

/** Whether an element is laid out at all. */
function drawn(e: HTMLElement | null): boolean {
    return e !== null && e.getClientRects().length > 0;
}

/** A row's actions as its plans need them, read off what cms-section-actions drew. */
function shapeOf(row: HTMLElement): SectionShape {
    const primary = row.querySelector<HTMLElement>('.cms-section-head__primary');
    const others = Array.from(row.querySelectorAll<HTMLElement>('[data-action="other"]'));
    const units: number[] = [];
    const icons: boolean[] = [];
    for (const other of others) {
        const unit = Number(other.getAttribute('data-unit'));
        if (unit < 1) continue;
        units[unit - 1] = (units[unit - 1] ?? 0) + 1;
        icons[unit - 1] = (icons[unit - 1] ?? false) || other.hasAttribute('data-has-icon');
    }

    return {
        primary: primary === null ? 'none' : primary.querySelector('[data-part="icon"]') === null ? 'label' : 'icon',
        units: Array.from(units, (n) => n ?? 0),
        unitIcons: Array.from(icons, (b) => b ?? false),
        menuOnly: row.querySelectorAll('[data-action="menu-only"]').length,
        loneIcon: row.querySelector('[data-action="menu-only"][data-has-icon]') !== null,
    };
}
