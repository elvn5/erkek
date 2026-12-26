import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { TPipe } from '../core/i18n/i18n';
import { Message } from '../core/i18n/messages';

const STORAGE_KEY = 'erkek.products';

/** The products to eat in a day. What is ticked stays in this browser, and a new day starts from an empty list. */
@Component({
  selector: 'app-product-checklist',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3>{{ title() | t }}</h3>
    <p class="muted">
      {{ '{n} of {total} eaten. Tomorrow the list starts over.' | t: { n: ticked().size, total: products().length } }}
    </p>
    <ul>
      @for (product of products(); track product; let i = $index) {
        <li>
          <label>
            <input type="checkbox" [checked]="ticked().has(i)" (change)="toggle(i)" />
            <span>{{ product | t }}</span>
          </label>
        </li>
      }
    </ul>
  `,
  styles: `
    h3 {
      margin: 0;
      font-size: 18px;
    }
    p {
      margin: 4px 0 8px;
      font-size: 13px;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li + li {
      border-top: 1px solid var(--x-border);
    }
    label {
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 12px;
      padding: 10px 0;
      color: var(--x-text);
      font-size: 15px;
      cursor: pointer;
    }
    input {
      flex: none;
      width: 20px;
      height: 20px;
      margin: 0;
      accent-color: var(--x-accent);
      cursor: pointer;
    }
    input:checked + span {
      color: var(--x-muted);
      text-decoration: line-through;
    }
  `,
})
export class ProductChecklist {
  readonly title = input.required<Message>();
  readonly products = input.required<Message[]>();
  protected readonly ticked = signal(load());

  protected toggle(i: number): void {
    // Read again: the day may have changed since the page was opened.
    const next = load();
    if (!next.delete(i)) next.add(i);
    this.ticked.set(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ day: new Date().toDateString(), ticked: [...next] }));
    } catch {
      /* storage unavailable */
    }
  }
}

function load(): Set<number> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved?.day === new Date().toDateString()) return new Set<number>(saved.ticked);
  } catch {
    /* storage unavailable or damaged */
  }
  return new Set();
}
