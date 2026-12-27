import { Niche, NicheRecord } from '@erkek/shared';

/** The numbers of an average month in a niche, before it has a name or a stake. */
export type Plan = Omit<Niche, 'id' | 'name' | 'stake'>;

export interface Forecast {
  /** What one sale leaves after its own costs and advertising. */
  margin: number;
  revenue: number;
  costs: number;
  /** A month. */
  profit: number;
  /** Profit as a share of the revenue; null without sales. */
  profitability: number | null;
  /** Sales a month at which nothing is lost; null when every sale loses money. */
  breakEven: number | null;
  /** Months until the start has paid off; null when it never does. */
  payback: number | null;
  /** What a year leaves on top of the start, as a share of it; null when starting is free. */
  yearReturn: number | null;
}

export function costsAt(p: Plan, sales: number): number {
  return p.fixedCosts + sales * (p.unitCost + p.customerCost);
}

export function forecast(p: Plan): Forecast {
  const margin = p.price - p.unitCost - p.customerCost;
  const revenue = p.price * p.sales;
  const costs = costsAt(p, p.sales);
  const profit = revenue - costs;
  return {
    margin,
    revenue,
    costs,
    profit,
    profitability: revenue ? profit / revenue : null,
    // A hair less, so that 0.1 + 0.2 does not ask for one more sale.
    breakEven: margin > 0 ? Math.ceil(p.fixedCosts / margin - 1e-9) : p.fixedCosts || margin < 0 ? null : 0,
    payback: monthsToReturn(p.startup, profit),
    yearReturn: p.startup ? (profit * 12 - p.startup) / p.startup : null,
  };
}

/** Months of such a profit that bring the money back; null when they never do. */
export function monthsToReturn(money: number, profit: number): number | null {
  if (!money) return profit >= 0 ? 0 : null;
  return profit > 0 ? money / profit : null;
}

/** The money after the start and after each of the months, from minus the start up. */
export function cashFlow(p: Plan, months: number): number[] {
  const { profit } = forecast(p);
  return Array.from({ length: months + 1 }, (_, i) => profit * i - p.startup);
}

export interface Totals {
  revenue: number;
  expenses: number;
  ads: number;
  leads: number;
  sales: number;
  profit: number;
  profitability: number | null;
  averageSale: number | null;
  /** The share of those who asked that bought. */
  conversion: number | null;
  /** Advertising for one sale. */
  customerCost: number | null;
}

export function totals(records: NicheRecord[]): Totals {
  const sum = (key: 'revenue' | 'expenses' | 'ads' | 'leads' | 'sales') => records.reduce((n, r) => n + r[key], 0);
  const [revenue, expenses, ads, leads, sales] = [
    sum('revenue'),
    sum('expenses'),
    sum('ads'),
    sum('leads'),
    sum('sales'),
  ];
  const profit = revenue - expenses - ads;
  return {
    revenue,
    expenses,
    ads,
    leads,
    sales,
    profit,
    profitability: revenue ? profit / revenue : null,
    averageSale: sales ? revenue / sales : null,
    conversion: leads ? sales / leads : null,
    customerCost: sales ? ads / sales : null,
  };
}

export type Range = 'days' | 'weeks' | 'months';

/** A column of the chart: the days from `from` to `to`. */
export interface Period {
  from: string;
  to: string;
  income: number;
  /** Expenses and advertising together. */
  outcome: number;
}

const COLUMNS: Record<Range, number> = { days: 14, weeks: 12, months: 12 };

/** The latest periods up to today, the empty ones too. */
export function periods(records: NicheRecord[], range: Range, today: string): Period[] {
  const count = COLUMNS[range];
  const [y, m, d] = today.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const back = count - 1 - i;
    const [from, to] =
      range === 'days'
        ? [isoDay(y, m, d - back), isoDay(y, m, d - back)]
        : range === 'weeks'
          ? [isoDay(y, m, d - back * 7 - 6), isoDay(y, m, d - back * 7)]
          : [isoDay(y, m - back, 1), isoDay(y, m - back + 1, 0)];
    const t = totals(within(records, from, to));
    return { from, to, income: t.revenue, outcome: t.expenses + t.ads };
  });
}

export function within(records: NicheRecord[], from: string, to: string): NicheRecord[] {
  return records.filter((r) => r.day >= from && r.day <= to);
}

/** The date where the user is, like "2026-12-05". Months count from 1; days may run over the month. */
export function isoDay(y: number, m: number, d: number): string {
  // UTC, so that no clock change gets in the way.
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
}

export function today(now = new Date()): string {
  return isoDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** What was typed as a number from 0 to `max`; nothing is 0, null is anything else. Spaces may part the thousands. */
export function amount(text: string, max: number, whole = false): number | null {
  const s = text.replace(/\s/g, '').replace(',', '.');
  if (!s) return 0;
  if (!(whole ? /^\d+$/ : /^\d+(\.\d{1,2})?$/).test(s)) return null;
  const n = Number(s);
  return n <= max ? n : null;
}

/** A round step that cuts `span` into about `parts`. */
export function niceStep(span: number, parts: number): number {
  const raw = Math.max(span, 1e-9) / parts;
  const power = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 5].find((f) => f * power >= raw) ?? 10) * power;
}
