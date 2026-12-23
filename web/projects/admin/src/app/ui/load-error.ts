import { Component, computed, input, output } from '@angular/core';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { loadError } from '../format';

/** Shown in place of data that failed to load. */
@Component({
  selector: 'adm-load-error',
  imports: [Message, Button],
  template: `
    <div class="load-error">
      <p-message severity="error">{{ text() }}</p-message>
      <p-button
        label="Try again"
        icon="pi pi-refresh"
        severity="secondary"
        [outlined]="true"
        (onClick)="retry.emit()"
      />
    </div>
  `,
})
export class LoadError {
  readonly error = input.required<Error | undefined>();
  readonly retry = output<void>();
  protected readonly text = computed(() => loadError(this.error()));
}
