import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { QuestPath, SocialApi, apiError } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { TPipe, tryT } from '../core/i18n/i18n';

/** The body mass index and the weight as the user measured them. An index high enough finishes the quest that waits for it. */
@Component({
  selector: 'app-bmi-form',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3>{{ 'Your measurements' | t }}</h3>
    @if (waited()) {
      <p class="muted">{{ 'Once your body mass index is above 20, the first quest completes itself.' | t }}</p>
    }
    <form (submit)="$event.preventDefault(); save()">
      <label>
        <span>{{ 'Body mass index' | t }}</span>
        <input
          #b
          inputmode="decimal"
          autocomplete="off"
          name="bmi"
          [value]="bmi()"
          [attr.aria-invalid]="bmi() !== '' && !bmiValue()"
          (input)="bmi.set(b.value)"
        />
        <small class="muted">{{ 'From 10 to 80' | t }}</small>
      </label>
      <label>
        <span>{{ 'Current weight, kg' | t }}</span>
        <input
          #w
          inputmode="decimal"
          autocomplete="off"
          name="weight"
          [value]="weight()"
          [attr.aria-invalid]="weight() !== '' && !weightValue()"
          (input)="weight.set(w.value)"
        />
        <small class="muted">{{ 'From 20 to 400' | t }}</small>
      </label>
      <button type="submit" class="pill-btn pill-accent" [disabled]="busy() || !bmiValue() || !weightValue()">
        {{ 'Save' | t }}
      </button>
    </form>
  `,
  styles: `
    h3 {
      margin: 0;
      font-size: 18px;
    }
    p {
      margin: 4px 0 0;
      font-size: 14px;
      line-height: 1.45;
    }
    form {
      margin-top: 12px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px 12px;
      align-items: end;
    }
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
      border-color: #f4212e;
    }
    button {
      grid-column: 1 / -1;
      justify-self: start;
    }
  `,
})
export class BmiForm {
  private readonly api = inject(SocialApi);
  private readonly toast = inject(MessageService);

  /** The first quest is waiting for the index. */
  readonly waited = input(false);
  /** The quests after a measurement was saved. */
  readonly saved = output<QuestPath>();

  protected readonly bmi = signal('');
  protected readonly weight = signal('');
  protected readonly busy = signal(false);
  protected readonly bmiValue = computed(() => decimal(this.bmi(), 10, 80));
  protected readonly weightValue = computed(() => decimal(this.weight(), 20, 400));

  constructor() {
    this.api.measurement().subscribe({
      next: ({ measurement: m }) => {
        // Not over what is being typed already.
        if (!m || this.bmi() || this.weight()) return;
        this.bmi.set(String(m.bmi));
        this.weight.set(String(m.weight));
      },
      error: () => undefined,
    });
  }

  protected save(): void {
    const [bmi, weight] = [this.bmiValue(), this.weightValue()];
    if (!bmi || !weight || this.busy()) return;
    this.busy.set(true);
    this.api.addMeasurement(bmi, weight).subscribe({
      next: ({ quests }) => {
        this.busy.set(false);
        this.saved.emit(quests);
      },
      error: (err) => {
        this.busy.set(false);
        this.toast.add({ severity: 'error', summary: tryT(apiError(err)), life: 4000 });
      },
    });
  }
}

/** A number from `min` to `max` written with a comma or a point; null for anything else. */
export function decimal(text: string, min: number, max: number): number | null {
  const s = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return n >= min && n <= max ? n : null;
}
