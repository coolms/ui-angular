import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ElevationService } from '@coolms/core-angular';
import { of } from 'rxjs';
import { ModalComponent } from '../modal/modal.component';
import { DialogRef } from '@angular/cdk/dialog';
import { ElevationCoverComponent } from './elevation-cover.component';

@Component({
    standalone: true,
    imports: [ModalComponent, ElevationCoverComponent],
    template: `
        <app-modal title="Edit group">
            <cms-elevation-cover />
            <input data-test="name" />
            <div footer><button type="button" data-test="save">Save</button></div>
        </app-modal>
    `,
})
class WindowComponent {}

/**
 * A window whose elevation ended stays with what was typed, covered with "Elevate to continue"; elevated again, it is
 * as it was.
 */
describe('ElevationCoverComponent', () => {
    const elevated = signal(true);
    let closed: number;
    let fixture: ComponentFixture<WindowComponent>;

    const one = <T extends HTMLElement>(name: string): T | null => (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-test=${name}]`);
    const open = (): void => {
        fixture = TestBed.createComponent(WindowComponent);
        document.body.appendChild(fixture.nativeElement);
        fixture.detectChanges();
    };
    const set = (now: boolean): void => {
        elevated.set(now);
        fixture.detectChanges();
    };

    beforeEach(() => {
        elevated.set(true);
        closed = 0;
        TestBed.configureTestingModule({
            imports: [WindowComponent],
            providers: [
                { provide: DialogRef, useValue: { close: () => closed++ } },
                {
                    provide: ElevationService,
                    useValue: { elevated: () => elevated(), available: true, offerFor: () => { elevated.set(true); return of(true); } },
                },
            ],
        });
    });

    afterEach(() => fixture.destroy());

    it('keeps the window and what was typed, covers it, and gives it back once the session is elevated', () => {
        open();
        expect(one('elevation-cover')).toBeNull();
        const name = one<HTMLInputElement>('name')!;
        name.value = 'Night shift';
        name.focus();

        set(false);
        expect(one('elevation-cover')!.textContent).toContain('Elevate to continue');
        expect(closed, 'the window stays').toBe(0);
        expect(name.closest('[inert]'), 'the field is out of reach').not.toBeNull();
        expect(one('save')!.closest('[inert]'), 'Save is out of reach').not.toBeNull();
        expect(one('elevate')!.closest('[inert]'), 'Elevate is not').toBeNull();
        expect(document.activeElement).toBe(one('elevate'));

        one('elevate')!.click();
        fixture.detectChanges();
        expect(one('elevation-cover')).toBeNull();
        expect(one<HTMLInputElement>('name')!.value).toBe('Night shift');
        expect((fixture.nativeElement as HTMLElement).querySelector('[inert]')).toBeNull();
        expect(document.activeElement).toBe(name);
    });

    it("leaves the window's own Close in reach", () => {
        open();
        set(false);
        const close = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.cms-dialog-close')!;
        expect(close.closest('[inert]')).toBeNull();
        close.click();
        expect(closed).toBe(1);
    });

    it('does not cover a window opened before the session was elevated', () => {
        elevated.set(false);
        open();
        expect(one('elevation-cover')).toBeNull();
        set(true);
        expect(one('elevation-cover')).toBeNull();
        set(false);
        expect(one('elevation-cover')).not.toBeNull();
    });
});
