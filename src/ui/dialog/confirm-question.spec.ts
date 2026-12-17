import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ConfirmDialogService } from '../confirm-dialog.service';

/** A confirmation that asks a question: it waits for an answer, opens on it, and gives it back trimmed. */
describe('a confirmation with a question', () => {
    const QUESTION = { label: 'Why is the account deleted?', hint: 'Say why, not who.', maxLength: 20, required: true };
    const q = <T extends HTMLElement>(selector: string) => document.querySelector<T>(`.cdk-overlay-container ${selector}`)!;
    const button = (words: string) => [...document.querySelectorAll<HTMLButtonElement>('.cdk-overlay-container button')].find((b) => b.textContent.trim() === words)!;
    const open = (question = QUESTION) => {
        const answered = firstValueFrom(TestBed.inject(ConfirmDialogService).ask({ title: 'Delete "Ann"?', message: 'Access ends at once.', confirmLabel: 'Delete', danger: true }, question));
        TestBed.tick();
        return answered;
    };
    const write = (words: string) => {
        const field = q<HTMLTextAreaElement>('textarea');
        field.value = words;
        field.dispatchEvent(new Event('input'));
        TestBed.tick();
    };

    it('offers the action once it is answered, and gives the answer trimmed', async () => {
        const answered = open();
        expect(q('label').textContent).toContain('Why is the account deleted?');
        expect(q('textarea').getAttribute('maxlength')).toBe('20');
        expect(q('#confirm-question-hint').textContent).toContain('Say why, not who.');
        await vi.waitFor(() => expect(document.activeElement).toBe(q('textarea')));
        expect(button('Delete').disabled).toBe(true);
        write('   ');
        expect(button('Delete').disabled).toBe(true);
        write(' Left the company. ');
        button('Delete').click();
        expect(await answered).toBe('Left the company.');
    });

    it('cancelled, there is no answer; one that may be left out is empty', async () => {
        const cancelled = open();
        write('Left.');
        button('Cancel').click();
        expect(await cancelled).toBeNull();
        const optional = open({ ...QUESTION, required: false });
        button('Delete').click();
        expect(await optional).toBe('');
    });
});
