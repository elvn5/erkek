import { ChangeDetectionStrategy, Component, computed, effect, inject, output, signal, untracked } from '@angular/core';
import { MessageService } from 'primeng/api';
import { Plan, amount, cashFlow, forecast } from '../core/business';
import { BusinessStore } from '../core/business.store';
import { money, percent } from '../core/format';
import { TPipe, t } from '../core/i18n/i18n';
import { Message } from '../core/i18n/messages';
import { BreakEvenChart } from './break-even-chart';
import { Column, ColumnsChart } from './columns-chart';
import { MAX_COUNT, MAX_MONEY, NumberField } from './number-field';

const FIELDS: { key: keyof Plan; label: Message; whole?: boolean }[] = [
  { key: 'price', label: 'Price of one sale' },
  { key: 'unitCost', label: 'Cost of one sale' },
  { key: 'customerCost', label: 'Advertising for one sale' },
  { key: 'sales', label: 'Sales a month', whole: true },
  { key: 'fixedCosts', label: 'Fixed costs a month' },
  { key: 'startup', label: 'Money to start' },
];
const EXAMPLE: Plan = {
  price: 200,
  unitCost: 80,
  customerCost: 20,
  sales: 900,
  fixedCosts: 60_000,
  startup: 300_000,
};
const MONTHS = 24;

type Texts = Record<keyof Plan, string>;
const texts = (plan: Plan) => Object.fromEntries(FIELDS.map(({ key }) => [key, String(plan[key])])) as Texts;

/** What a niche brings: the numbers of a month, the sales it needs and when the start pays off. */
@Component({
  selector: 'app-niche-calculator',
  imports: [BreakEvenChart, ColumnsChart, NumberField, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="head">
      <h3>{{ 'Niche calculator' | t }}</h3>
      @if (editing()) {
        <button type="button" class="pill-btn pill-outline" (click)="store.editing.set(null)">
          {{ 'New calculation' | t }}
        </button>
      }
    </div>
    <p class="muted">
      @if (editing(); as niche) {
        {{ 'Editing “{name}”' | t: { name: niche.name } }}
      } @else {
        {{ 'The numbers are an example: put in your own, in any currency.' | t }}
      }
    </p>
    <form (submit)="$event.preventDefault(); save()">
      <label class="name">
        <span>{{ 'Name of the niche' | t }}</span>
        <input
          #n
          name="name"
          maxlength="60"
          autocomplete="off"
          [placeholder]="'Coffee to go, for example' | t"
          [value]="name()"
          (input)="name.set(n.value)"
        />
      </label>
      @for (field of fields; track field.key) {
        <app-number-field
          [label]="field.label"
          [name]="field.key"
          [whole]="!!field.whole"
          [text]="typed()[field.key]"
          (textChange)="type(field.key, $event)"
        />
      }

      <dl class="tiles" aria-live="polite">
        <div class="hero">
          <dt>{{ 'Profit a month' | t }}</dt>
          <dd [class.good]="result().profit > 0" [class.bad]="result().profit < 0">{{ money(result().profit) }}</dd>
        </div>
        <div>
          <dt>{{ 'Pays off in' | t }}</dt>
          <dd>{{ payback() }}</dd>
        </div>
        <div>
          <dt>{{ 'Profitability' | t }}</dt>
          <dd>{{ share(result().profitability) }}</dd>
        </div>
        <div>
          <dt>{{ 'Return in the first year' | t }}</dt>
          <dd>{{ share(result().yearReturn) }}</dd>
        </div>
      </dl>

      <button type="submit" class="pill-btn pill-accent save" [disabled]="store.busy() || !valid() || !name().trim()">
        <i class="pi pi-save" aria-hidden="true"></i> {{ 'Save the calculation' | t }}
      </button>
    </form>

    <h4>{{ 'How many sales you need' | t }}</h4>
    <p class="muted">
      {{ 'Drag along the chart to change the sales. Orange is a loss, green is a profit.' | t }}
    </p>
    <app-break-even-chart [plan]="plan()" (salesChange)="type('sales', '' + $event)" />

    <h4>{{ 'Your money, month by month' | t }}</h4>
    <app-columns-chart [columns]="cash()" [names]="{}" [label]="'Total' | t" [flag]="paidOff()" />
  `,
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    h3,
    h4 {
      margin: 0;
      font-size: 18px;
    }
    h4 {
      margin-top: 28px;
      font-size: 16px;
    }
    p {
      margin: 4px 0 12px;
      font-size: 14px;
      line-height: 1.45;
    }
    form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(max(120px, 28%), 1fr));
      gap: 14px 12px;
      align-items: end;
    }
    .name,
    .tiles,
    .save {
      grid-column: 1 / -1;
    }
    .name {
      display: grid;
      gap: 6px;
      font-size: 14px;
    }
    .name input {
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
    .name input:focus-visible {
      border-color: var(--x-accent);
      outline: 1px solid var(--x-accent);
    }
    .save {
      justify-self: start;
      gap: 8px;
      min-height: 44px;
      padding: 0 22px;
    }
  `,
})
export class NicheCalculator {
  protected readonly store = inject(BusinessStore);
  private readonly toast = inject(MessageService);
  /** A niche was saved. */
  readonly saved = output<void>();

  protected readonly fields = FIELDS;
  protected readonly money = money;
  protected readonly name = signal('');
  protected readonly typed = signal(texts(EXAMPLE));
  protected readonly editing = computed(() => this.store.niches().find((n) => n.id === this.store.editing()));

  private readonly read = computed(() =>
    FIELDS.map(({ key, whole }) => [key, amount(this.typed()[key], whole ? MAX_COUNT : MAX_MONEY, whole)] as const),
  );
  protected readonly valid = computed(() => this.read().every(([, value]) => value !== null));
  /** A field with a mistake counts as nothing. */
  protected readonly plan = computed(() => Object.fromEntries(this.read().map(([k, v]) => [k, v ?? 0])) as Plan);
  protected readonly result = computed(() => forecast(this.plan()));

  protected readonly payback = computed(() => months(this.result().payback));
  protected readonly cash = computed<Column[]>(() =>
    cashFlow(this.plan(), MONTHS).map((sum, i) => ({
      label: String(i),
      title: i ? t('Month {n}', { n: i }) : t('Start'),
      up: Math.max(sum, 0),
      down: Math.max(-sum, 0),
    })),
  );
  protected readonly paidOff = computed(() => {
    const { payback } = this.result();
    return payback && payback <= MONTHS ? { at: Math.ceil(payback - 1e-9), text: t('Paid off') } : null;
  });

  constructor() {
    // Opens the chosen niche, or the example again. A bet placed on it meanwhile leaves the fields alone.
    effect(() => {
      this.store.editing();
      const niche = untracked(this.editing);
      this.name.set(niche?.name ?? '');
      this.typed.set(texts(niche ?? EXAMPLE));
    });
  }

  protected share(value: number | null): string {
    return value === null ? '—' : percent(value);
  }

  protected type(key: keyof Plan, text: string): void {
    this.typed.update((all) => ({ ...all, [key]: text }));
  }

  protected save(): void {
    const name = this.name().trim();
    if (!name || !this.valid()) return;
    const old = this.editing();
    const niche = { ...this.plan(), id: old?.id ?? newId(), name, stake: old?.stake ?? 0 };
    this.store.saveNiche(niche, () => {
      this.store.editing.set(niche.id);
      this.toast.add({
        severity: 'success',
        summary: niche.stake ? t('Saved') : t('Saved. Now place your bet.'),
        life: 3000,
      });
      if (!old) this.saved.emit();
    });
  }
}

/** "7.5 mo." */
export function months(n: number | null): string {
  if (n === null) return t('never');
  return n ? t('{n} mo.', { n: money(n < 100 ? Math.ceil(n * 10 - 1e-9) / 10 : Math.ceil(n)) }) : t('at once');
}

/** randomUUID() is missing on pages opened over plain http. */
function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
