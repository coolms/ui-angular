import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { refusalWords } from '@coolms/core-angular';
import { firstValueFrom } from 'rxjs';
import { HostedSaveRefused, type HostedFileAddress } from './editor-host';

/**
 * The file as it was opened at `version` with the changes in `body`, which is what a save would send: for
 * {@link HostedEditor.withChanges}. Nothing is written on the server. A refusal carries the server's words, which come as
 * bytes here, as the file would.
 */
export async function fileWithChanges(http: HttpClient, address: HostedFileAddress, version: string, body: object): Promise<Blob> {
    try {
        return await firstValueFrom(http.post(address.withChanges, body, {
            headers: new HttpHeaders({ 'If-Match': `"${version}"` }),
            responseType: 'blob',
        }));
    } catch (err: unknown) {
        if (!(err instanceof HttpErrorResponse)) throw new HostedSaveRefused(0, refusalWords(err));
        const said: unknown = err.error instanceof Blob ? await err.error.text() : err.error;
        throw new HostedSaveRefused(err.status, refusalWords(new HttpErrorResponse({
            error: said, headers: err.headers, status: err.status, statusText: err.statusText, url: err.url ?? undefined,
        })));
    }
}
