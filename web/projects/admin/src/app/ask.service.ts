import { Injectable, inject } from '@angular/core';
import { apiError } from '@erkek/shared';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Observable } from 'rxjs';

interface DeleteRequest {
  header: string;
  message: string;
  request: () => Observable<unknown>;
  /** Toast shown when it worked. */
  success: string;
  done: () => void;
}

/** Toasts, and the confirmation every destructive action goes through. */
@Injectable({ providedIn: 'root' })
export class AskService {
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  delete(d: DeleteRequest): void {
    this.confirmation.confirm({
      header: d.header,
      message: escapeHtml(d.message),
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: 'Delete', severity: 'danger' },
      rejectButtonProps: { label: 'Cancel', severity: 'secondary', outlined: true },
      defaultFocus: 'reject',
      accept: () =>
        d.request().subscribe({
          next: () => {
            this.success(d.success);
            d.done();
          },
          error: (e) => this.error(e),
        }),
    });
  }

  success(summary: string): void {
    this.messages.add({ severity: 'success', summary, life: 3000 });
  }

  error(err: unknown): void {
    this.messages.add({ severity: 'error', summary: apiError(err), life: 6000 });
  }
}

/** PrimeNG renders the message as HTML, and it quotes titles and names written by users. */
function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
