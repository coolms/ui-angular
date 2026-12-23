import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { OrderedBuilderComponent } from './ordered-builder.component';
import { ToastService } from '../toast.service';

/**
 * The builder's save: clean once what was sent is saved. A change made while the save ran is in no answer, so it stays
 * unsaved and can be saved next.
 */
describe('OrderedBuilderComponent -- a change made while a save runs', () => {
    let fixture: ComponentFixture<OrderedBuilderComponent>;
    let builder: OrderedBuilderComponent;
    let answers: Subject<unknown>[];
    let sent: unknown[];

    beforeEach(() => {
        answers = [];
        sent = [];
        TestBed.configureTestingModule({
            imports: [OrderedBuilderComponent],
            providers: [{ provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } }],
        });
        TestBed.overrideComponent(OrderedBuilderComponent, { set: { template: '', imports: [] } });
        fixture = TestBed.createComponent(OrderedBuilderComponent);
        builder = fixture.componentInstance;
        fixture.componentRef.setInput('saveFn', (elements: unknown) => {
            sent.push(elements);
            const answer = new Subject<unknown>();
            answers.push(answer);
            return answer;
        });
    });

    function answered(): void {
        answers.at(-1)!.next({});
        answers.at(-1)!.complete();
    }

    it('nothing changed meanwhile: clean once saved', () => {
        builder.markDirty();
        builder.save();
        expect(builder.saving()).toBe(true);
        answered();
        expect(builder.saving()).toBe(false);
        expect(builder.dirty()).toBe(false);
    });

    it('stays unsaved, and the next save sends it', () => {
        builder.markDirty();
        builder.save();
        builder.markDirty();
        answered();
        expect(builder.dirty(), 'the change made meanwhile was not sent').toBe(true);
        builder.save();
        expect(sent).toHaveLength(2);
        answered();
        expect(builder.dirty()).toBe(false);
    });

    it('a refused save leaves everything unsaved', () => {
        builder.markDirty();
        builder.save();
        answers.at(-1)!.error(new Error('no'));
        expect(builder.saving()).toBe(false);
        expect(builder.dirty()).toBe(true);
    });
});
