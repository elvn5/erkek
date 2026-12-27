import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { amount } from '../core/business';
import { money } from '../core/format';
import { TPipe } from '../core/i18n/i18n';
import { Message } from '../core/i18n/messages';

export const MAX_MONEY = 1_000_000_000;
export const MAX_COUNT = 1_000_000;

/** A field for money, or for a whole number of things. What is typed stays text; read it with amount(). */
@Component({
  selector: 'app-number-field',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label>
      <span>{{ label() | t }}</span>
      <input
        #i
        [attr.inputmode]="whole() ? 'numeric' : 'decimal'"
        autocomplete="off"
        placeholder="0"
        [name]="name()"
        [value]="text()"
        [attr.aria-invalid]="wrong()"
        (input)="text.set(i.value)"
      />
      @if (wrong()) {
        <small>{{ 'A number from 0 to {max}' | t: { max: shown() } }}</small>
      }
    </label>
  `,
  styles: `
    label {
      display: grid;
      gap: 6px;
      font-size: 14px;
    }
    input {
      box-sizing: border-box;
      width: 100%;
      min-height: 44px;
      padding: 0 12px;
      border: 1px solid var(--x-border-strong);
      border-radius: 12px;
      background: var(--x-bg);
      color: var(--x-text);
      font: inherit;
      font-size: 16px;
    }
    input:focus-visible {
      border-color: var(--x-accent);
      outline: 1px solid var(--x-accent);
    }
    input[aria-invalid='true'] {
      border-color: var(--x-danger);
    }
    small {
      color: var(--x-danger);
    }
  `,
})
export class NumberField {
  readonly label = input.required<Message>();
  readonly name = input.required<string>();
  readonly whole = input(false);
  readonly text = model.required<string>();
  private readonly max = computed(() => (this.whole() ? MAX_COUNT : MAX_MONEY));
  protected readonly wrong = computed(() => amount(this.text(), this.max(), this.whole()) === null);
  protected readonly shown = computed(() => money(this.max()));
}
