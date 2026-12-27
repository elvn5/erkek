import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NicheRecord } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { Range, amount, forecast, periods, today, totals, within } from '../core/business';
import { BusinessStore } from '../core/business.store';
import { dayLabel, money, percent } from '../core/format';
import { TPipe, t } from '../core/i18n/i18n';
import { Message } from '../core/i18n/messages';
import { Column, ColumnsChart } from './columns-chart';
import { FunnelChart } from './funnel-chart';
import { MAX_COUNT, MAX_MONEY, NumberField } from './number-field';

type Field = 'revenue' | 'expenses' | 'ads' | 'leads' | 'sales';
const FIELDS: { key: Field; label: Message; whole?: boolean }[] = [
  { key: 'revenue', label: 'Revenue' },
  { key: 'expenses', label: 'Expenses without advertising' },
  { key: 'ads', label: 'Advertising' },
  { key: 'leads', label: 'Leads', whole: true },
  { key: 'sales', label: 'Sales', whole: true },
];
const RANGES: { id: Range; label: Message }[] = [
  { id: 'days', label: '14 days' },
  { id: 'weeks', label: '12 weeks' },
  { id: 'months', label: '12 months' },
];
const EMPTY: Record<Field, string> = { revenue: '', expenses: '', ads: '', leads: '', sales: '' };
/** Rows of the table under the form. */
const LATEST = 10;

/** What really happens in the niches: a day is written down, the rest is counted from the days. */
@Component({
  selector: 'app-niche-metrics',
  imports: [ColumnsChart, FunnelChart, NumberField, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.niches().length) {
      <div class="filters">
        <select #s [attr.aria-label]="'Niche' | t" (change)="niche.set(s.value)">
          <option value="" [selected]="!niche()">{{ 'All niches' | t }}</option>
          @for (n of store.niches(); track n.id) {
            <option [value]="n.id" [selected]="niche() === n.id">{{ n.name }}</option>
          }
        </select>
        <div class="ranges" role="group">
          @for (r of ranges; track r.id) {
            <button type="button" [attr.aria-pressed]="range() === r.id" (click)="range.set(r.id)">
              {{ r.label | t }}
            </button>
          }
        </div>
      </div>

      <section class="card">
        <dl class="tiles">
          <div class="hero">
            <dt>{{ 'Profit' | t }}</dt>
            <dd [class.good]="sum().profit > 0" [class.bad]="sum().profit < 0">{{ money(sum().profit) }}</dd>
          </div>
          <div>
            <dt>{{ 'Revenue' | t }}</dt>
            <dd>{{ money(sum().revenue) }}</dd>
          </div>
          <div>
            <dt>{{ 'Costs' | t }}</dt>
            <dd>{{ money(sum().expenses + sum().ads) }}</dd>
          </div>
          <div>
            <dt>{{ 'Profitability' | t }}</dt>
            <dd>{{ sum().profitability === null ? '—' : percent(sum().profitability!) }}</dd>
          </div>
          <div>
            <dt>{{ 'Average sale' | t }}</dt>
            <dd>{{ sum().averageSale === null ? '—' : money(sum().averageSale!) }}</dd>
          </div>
          <div>
            <dt>{{ 'Conversion' | t }}</dt>
            <dd>{{ sum().conversion === null ? '—' : percent(sum().conversion!) }}</dd>
          </div>
          <div>
            <dt>{{ 'Cost of a customer' | t }}</dt>
            <dd>{{ sum().customerCost === null ? '—' : money(sum().customerCost!) }}</dd>
          </div>
        </dl>
      </section>

      <section class="card">
        <h3>{{ 'Income and expenses' | t }}</h3>
        <div class="legend muted">
          <span class="in">{{ 'Revenue' | t }}</span>
          <span class="out">{{ 'Costs' | t }}</span>
          <span class="left">{{ 'Profit' | t }}</span>
        </div>
        <app-columns-chart
          [columns]="columns()"
          [names]="names()"
          [label]="'Income and expenses' | t"
          (picked)="pick($event)"
        />
        @if (niche() && range() === 'days') {
          <p class="muted">{{ 'Tap a column to open its day in the form below.' | t }}</p>
        }
      </section>

      <section class="card">
        <h3>{{ 'From leads to sales' | t }}</h3>
        <app-funnel-chart [leads]="sum().leads" [sales]="sum().sales" />
      </section>

      <section class="card">
        <h3>{{ 'Plan and fact' | t }}</h3>
        @for (goal of goals(); track goal.label) {
          <div class="goal">
            <div>
              <span>{{ goal.label | t }}</span>
              <b>{{ money(goal.done) }} / {{ money(goal.plan) }}</b>
            </div>
            <div
              class="bar"
              role="progressbar"
              aria-valuemin="0"
              aria-valuemax="100"
              [attr.aria-label]="goal.label | t"
              [attr.aria-valuenow]="goal.percent"
            >
              <div [style.width.%]="goal.percent"></div>
            </div>
          </div>
        }
      </section>

      <section class="card" #entry>
        <h3>{{ 'Record a day' | t }}</h3>
        @if (niche()) {
          <form (submit)="$event.preventDefault(); save()">
            <label class="day">
              <span>{{ 'Day' | t }}</span>
              <input
                #d
                type="date"
                name="day"
                min="2000-01-01"
                [max]="now"
                [value]="day()"
                (change)="day.set(d.value)"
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
            @if (recorded()) {
              <p class="muted wide">{{ 'This day is already recorded: saving replaces it.' | t }}</p>
            }
            <div class="actions wide">
              <button type="submit" class="pill-btn pill-accent" [disabled]="store.busy() || !values()">
                {{ 'Save' | t }}
              </button>
              @if (recorded(); as record) {
                <button
                  type="button"
                  class="pill-btn pill-outline remove"
                  [disabled]="store.busy()"
                  (click)="store.removeRecord(record)"
                >
                  {{ 'Delete the day' | t }}
                </button>
              }
            </div>
          </form>
        } @else {
          <p class="muted">{{ 'Choose a niche above to record a day.' | t }}</p>
        }
      </section>

      @if (latest().length) {
        <section class="card">
          <h3>{{ 'Latest records' | t }}</h3>
          <div class="scroll">
            <table>
              <thead>
                <tr>
                  <th>{{ 'Day' | t }}</th>
                  @if (!niche()) {
                    <th>{{ 'Niche' | t }}</th>
                  }
                  <th class="n">{{ 'Revenue' | t }}</th>
                  <th class="n">{{ 'Costs' | t }}</th>
                  <th class="n">{{ 'Profit' | t }}</th>
                  <th class="n">{{ 'Sales' | t }}</th>
                </tr>
              </thead>
              <tbody>
                @for (r of latest(); track r.nicheId + r.day) {
                  <tr>
                    <td>
                      <button type="button" class="link" (click)="openRecord(r)">{{ date(r.day) }}</button>
                    </td>
                    @if (!niche()) {
                      <td>{{ nameOf(r.nicheId) }}</td>
                    }
                    <td class="n">{{ money(r.revenue) }}</td>
                    <td class="n">{{ money(r.expenses + r.ads) }}</td>
                    <td class="n">{{ money(r.revenue - r.expenses - r.ads) }}</td>
                    <td class="n">{{ money(r.sales) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
    } @else {
      <section class="card">
        <p class="muted">{{ 'First save a niche in the calculator: metrics are kept for each niche.' | t }}</p>
        <button type="button" class="pill-btn pill-accent" (click)="calculate.emit()">
          {{ 'To the calculator' | t }}
        </button>
      </section>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 12px;
    }
    /* Grid items may be narrower than the table inside. */
    .card {
      min-width: 0;
    }
    h3 {
      margin: 0 0 12px;
      font-size: 18px;
    }
    p {
      margin: 0 0 12px;
      font-size: 14px;
      line-height: 1.45;
    }
    app-columns-chart + p {
      margin: 8px 0 0;
      font-size: 13px;
    }
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    select,
    .day input {
      box-sizing: border-box;
      min-height: 44px;
      padding: 0 12px;
      border: 1px solid var(--x-border-strong);
      border-radius: 12px;
      background: var(--x-bg);
      color: var(--x-text);
      font: inherit;
      font-size: 16px;
    }
    select {
      flex: 1 1 180px;
      min-width: 0;
    }
    .ranges {
      flex: 1 1 260px;
      display: flex;
      padding: 3px;
      border-radius: 12px;
      background: var(--x-input);
    }
    .ranges button {
      flex: 1;
      min-height: 38px;
      padding: 0 6px;
      border: 0;
      border-radius: 9px;
      background: none;
      color: var(--x-muted);
      font: inherit;
      font-size: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .ranges button[aria-pressed='true'] {
      background: var(--x-bg);
      color: var(--x-text);
      font-weight: 700;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      margin-bottom: 8px;
      font-size: 13px;
    }
    .legend span::before {
      content: '';
      display: inline-block;
      width: 9px;
      height: 9px;
      margin-inline-end: 6px;
      border-radius: 3px;
      background: #0ca678;
    }
    .legend .out::before {
      background: #e8590c;
    }
    .legend .left::before {
      height: 3px;
      vertical-align: middle;
      background: #2a78d6;
    }
    .goal + .goal {
      margin-top: 14px;
    }
    .goal > div:first-child {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 2px 12px;
      font-size: 14px;
    }
    .bar {
      height: 8px;
      margin-top: 6px;
      border-radius: 9999px;
      background: var(--x-border-strong);
      overflow: hidden;
    }
    .bar > div {
      height: 100%;
      border-radius: inherit;
      background: #f5b301;
      transition: width 0.5s ease;
    }
    form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(max(120px, 28%), 1fr));
      gap: 14px 12px;
      align-items: end;
    }
    .day {
      display: grid;
      gap: 6px;
      font-size: 14px;
    }
    .day input {
      width: 100%;
    }
    .wide {
      grid-column: 1 / -1;
      margin: 0;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .remove {
      color: var(--x-danger);
    }
    .scroll {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 14px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    th {
      color: var(--x-muted);
      font-weight: 400;
      text-align: start;
    }
    th,
    td {
      padding: 8px 12px 8px 0;
      border-bottom: 1px solid var(--x-border);
    }
    .n {
      text-align: end;
    }
    .link {
      padding: 0;
      border: 0;
      background: none;
      color: var(--x-accent);
      font: inherit;
      cursor: pointer;
    }
  `,
})
export class NicheMetrics {
  protected readonly store = inject(BusinessStore);
  private readonly toast = inject(MessageService);
  private readonly entry = viewChild<ElementRef<HTMLElement>>('entry');
  /** There is no niche yet, and the user goes to make one. */
  readonly calculate = output<void>();

  protected readonly fields = FIELDS;
  protected readonly ranges = RANGES;
  protected readonly money = money;
  protected readonly percent = percent;
  protected readonly date = dayLabel;
  protected readonly now = today();

  /** The id of a niche, or nothing for all of them. First the biggest bet. */
  protected readonly niche = signal(
    this.store.niches().reduce((best, n) => (best && best.stake >= n.stake ? best : n), this.store.niches().at(0))
      ?.id ?? '',
  );
  protected readonly range = signal<Range>('days');
  protected readonly day = signal(this.now);
  protected readonly typed = signal(EMPTY);

  private readonly records = computed(() =>
    this.niche() ? this.store.records().filter((r) => r.nicheId === this.niche()) : this.store.records(),
  );
  private readonly periods = computed(() => periods(this.records(), this.range(), this.now));
  protected readonly sum = computed(() =>
    totals(within(this.records(), this.periods()[0].from, this.periods().at(-1)!.to)),
  );
  protected readonly names = computed(() => ({ up: t('Revenue'), down: t('Costs'), line: t('Profit') }));
  protected readonly columns = computed<Column[]>(() =>
    this.periods().map(({ from, to, income, outcome }) => {
      const label = dayLabel(from, this.range() === 'months');
      return {
        label,
        title: this.range() === 'weeks' ? `${label} – ${dayLabel(to)}` : label,
        up: income,
        down: outcome,
        line: income - outcome,
      };
    }),
  );
  protected readonly latest = computed(() => this.records().slice(-LATEST).reverse());

  /** The niche itself, or together all that have a bet. */
  protected readonly goals = computed(() => {
    const chosen = this.store.niches().filter((n) => (this.niche() ? n.id === this.niche() : n.stake));
    const ids = new Set(chosen.map((n) => n.id));
    const all = this.store.records().filter((r) => ids.has(r.nicheId));
    const month = totals(within(all, this.now.slice(0, 8) + '01', this.now));
    const plan = (of: (n: (typeof chosen)[number]) => number) => chosen.reduce((sum, n) => sum + of(n), 0);
    const goal = (label: Message, done: number, target: number) => ({
      label,
      done,
      plan: target,
      percent: target ? Math.round(Math.min(Math.max(done / target, 0), 1) * 100) : 0,
    });
    const stake = plan((n) => n.stake);
    return [
      goal(
        'Sales this month',
        month.sales,
        plan((n) => n.sales),
      ),
      goal(
        'Revenue this month',
        month.revenue,
        plan((n) => forecast(n).revenue),
      ),
      ...(stake ? [goal('The bet returned', totals(all).profit, stake)] : []),
    ];
  });

  protected readonly recorded = computed(() =>
    this.niche() ? this.records().find((r) => r.day === this.day()) : undefined,
  );
  /** What the form says; null while something in it is wrong. */
  protected readonly values = computed(() => {
    const read = FIELDS.map(
      ({ key, whole }) => [key, amount(this.typed()[key], whole ? MAX_COUNT : MAX_MONEY, whole)] as const,
    );
    if (!this.day() || this.day() > this.now || read.some(([, v]) => v === null)) return null;
    // An empty form is a slip, not a day without business: that one is written with a 0.
    if (FIELDS.every(({ key }) => !this.typed()[key].trim())) return null;
    return Object.fromEntries(read) as Record<Field, number>;
  });

  constructor() {
    // Another day or niche: the form shows what is recorded there.
    effect(() => {
      this.niche();
      this.day();
      const r = untracked(this.recorded);
      this.typed.set(
        r ? (Object.fromEntries(FIELDS.map(({ key }) => [key, String(r[key])])) as Record<Field, string>) : EMPTY,
      );
    });
  }

  protected type(key: Field, text: string): void {
    this.typed.update((all) => ({ ...all, [key]: text }));
  }

  protected nameOf(id: string): string {
    return this.store.niches().find((n) => n.id === id)?.name ?? '';
  }

  protected pick(i: number): void {
    if (this.niche() && this.range() === 'days') this.openDay(this.periods()[i].from);
  }

  protected openRecord(r: NicheRecord): void {
    this.niche.set(r.nicheId);
    this.openDay(r.day);
  }

  private openDay(day: string): void {
    this.day.set(day);
    this.entry()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  protected save(): void {
    const values = this.values();
    if (!values || !this.niche()) return;
    this.store.saveRecord({ ...values, nicheId: this.niche(), day: this.day() }, () =>
      this.toast.add({ severity: 'success', summary: t('Saved'), life: 2500 }),
    );
  }
}
