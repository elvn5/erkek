import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** What stands in place of a section that a quest has yet to open: why, and in the content how to get there. */
@Component({
  selector: 'app-locked',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <i class="pi pi-lock" aria-hidden="true"></i>
    <h2>{{ heading() }}</h2>
    <p>{{ text() }}</p>
    <ng-content />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      max-width: 400px;
      margin: 48px auto;
      padding: 0 24px;
      text-align: center;
    }
    .pi-lock {
      color: var(--x-muted);
      font-size: 36px;
    }
    h2 {
      margin: 16px 0 8px;
      font-size: 24px;
      font-weight: 800;
    }
    p {
      margin: 0 0 24px;
      color: var(--x-muted);
    }
  `,
})
export class Locked {
  readonly heading = input.required<string>();
  readonly text = input.required<string>();
}
