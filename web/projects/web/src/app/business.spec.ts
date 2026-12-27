import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Business, Niche, NicheRecord, SocialApi } from '@erkek/shared';
import { of } from 'rxjs';
import { Plan, amount, cashFlow, forecast, monthsToReturn, niceStep, periods, today, totals } from './core/business';
import { BusinessPage } from './pages/business';

const PLAN: Plan = { price: 200, unitCost: 80, customerCost: 20, sales: 900, fixedCosts: 60_000, startup: 300_000 };
const record = (day: string, more: Partial<NicheRecord> = {}): NicheRecord => ({
  nicheId: 'a',
  day,
  revenue: 1000,
  expenses: 300,
  ads: 200,
  leads: 20,
  sales: 5,
  ...more,
});

describe('the business maths', () => {
  it('forecasts a niche', () => {
    expect(forecast(PLAN)).toEqual({
      margin: 100,
      revenue: 180_000,
      costs: 150_000,
      profit: 30_000,
      profitability: 1 / 6,
      breakEven: 600,
      payback: 10,
      yearReturn: 0.2,
    });
    const flow = cashFlow(PLAN, 12);
    expect([flow[0], flow[10], flow[12]]).toEqual([-300_000, 0, 60_000]);
  });

  it('knows when a niche never pays off', () => {
    const loss = forecast({ ...PLAN, price: 90 });
    expect([loss.breakEven, loss.payback]).toEqual([null, null]);
    const nothing = forecast({ price: 0, unitCost: 0, customerCost: 0, sales: 0, fixedCosts: 0, startup: 0 });
    expect(nothing).toMatchObject({ profit: 0, profitability: null, breakEven: 0, payback: 0, yearReturn: null });
    expect(monthsToReturn(100, 0)).toBeNull();
  });

  it('counts metrics, without dividing by nothing', () => {
    expect(totals([record('2026-01-01'), record('2026-01-02')])).toMatchObject({
      profit: 1000,
      profitability: 0.5,
      averageSale: 200,
      conversion: 0.25,
      customerCost: 40,
    });
    expect(totals([])).toMatchObject({ profit: 0, averageSale: null, conversion: null, customerCost: null });
  });

  it('puts every day into one period', () => {
    const days = periods([record('2026-02-28'), record('2026-03-01')], 'days', '2026-03-01');
    expect(days).toHaveLength(14);
    expect(days.slice(-2).map((p) => [p.from, p.income, p.outcome])).toEqual([
      ['2026-02-28', 1000, 500],
      ['2026-03-01', 1000, 500],
    ]);
    const weeks = periods([], 'weeks', '2026-03-01');
    expect(weeks.at(-1)).toMatchObject({ from: '2026-02-23', to: '2026-03-01' });
    expect(weeks.at(-2)!.to).toBe('2026-02-22');
    const months = periods([record('2025-04-01'), record('2025-03-31')], 'months', '2026-03-31');
    expect(months[0]).toMatchObject({ from: '2025-04-01', to: '2025-04-30', income: 1000 });
    expect(months.at(-2)).toMatchObject({ from: '2026-02-01', to: '2026-02-28' });
  });

  it('reads amounts and picks round steps', () => {
    expect(['', ' 1 200,5 ', '0', '7.25'].map((s) => amount(s, 1e9))).toEqual([0, 1200.5, 0, 7.25]);
    for (const wrong of ['-1', 'abc', '1.234', '1e3', '2000000000']) expect(amount(wrong, 1e9), wrong).toBeNull();
    expect(amount('1.5', 10, true)).toBeNull();
    expect([niceStep(100, 4), niceStep(7, 5), niceStep(0.9, 3)]).toEqual([50, 2, 0.5]);
  });
});

describe('the business section', () => {
  beforeEach(() => {
    // The tests have no canvas; everything on it is on the page as well.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => vi.restoreAllMocks());

  async function open(business: Business) {
    const api = {
      business: () => of(business),
      quests: () =>
        of({ completed: [], current: { position: 3, title: 'Q', target: 10, progress: 4, section: 'business' } }),
      putNiche: vi.fn((n: Niche) => of(n)),
      deleteNiche: vi.fn(() => of(undefined)),
      putNicheRecord: vi.fn((r: NicheRecord) => of(r)),
    };
    const confirm = { confirm: vi.fn((o: { accept: () => void }) => o.accept()) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SocialApi, useValue: api },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ConfirmationService, useValue: confirm },
      ],
    });
    const fixture = TestBed.createComponent(BusinessPage);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    return {
      api,
      el,
      type: async (name: string, value: string) => {
        const input = el.querySelector<HTMLInputElement>(`input[name=${name}]`)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        await fixture.whenStable();
      },
      click: async (text: string) => {
        const button = [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!;
        expect(button, text).toBeTruthy();
        expect(button.disabled, text).toBe(false);
        button.click();
        await fixture.whenStable();
      },
    };
  }

  it('saves calculations and bets on several niches', async () => {
    const { api, el, type, click } = await open({ niches: [], records: [] });
    expect(el.querySelector('app-section-quest')?.textContent).toContain('4 / 10');
    expect(el.querySelector('.hero dd')!.textContent).toBe('30,000');
    const save = el.querySelector<HTMLButtonElement>('.save')!;
    expect(save.disabled).toBe(true);
    await type('name', 'Coffee');
    await type('sales', 'many');
    expect(save.disabled).toBe(true);
    await type('sales', '1000');
    await click('Save the calculation');
    const saved = api.putNiche.mock.calls[0][0];
    expect(saved).toMatchObject({ ...PLAN, sales: 1000, name: 'Coffee', stake: 0 });
    expect(saved.id).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);

    // Its bet is open at once, with the cost of the start.
    expect(el.querySelector<HTMLInputElement>('input[name=stake]')!.value).toBe('300000');
    await type('stake', '80 000');
    await click('Place the bet');
    expect(api.putNiche.mock.lastCall![0]).toEqual({ ...saved, stake: 80_000 });

    // Saving again keeps the niche and its bet.
    await type('price', '210');
    await click('Save the calculation');
    expect(api.putNiche.mock.lastCall![0]).toEqual({ ...saved, price: 210, stake: 80_000 });

    await click('New calculation');
    await type('name', 'Repairs');
    await click('Save the calculation');
    await click('Cover the start');
    expect(el.querySelectorAll('app-niche-bets li')).toHaveLength(2);
    expect(el.querySelector('app-niche-bets .tiles')!.textContent).toContain('380,000');

    await click('Delete');
    expect(api.deleteNiche).toHaveBeenCalledOnce();
    expect(el.querySelectorAll('app-niche-bets li')).toHaveLength(1);
  });

  it('records days and counts the metrics', async () => {
    const now = today();
    const niche = (id: string, stake: number): Niche => ({ ...PLAN, id, name: id, stake });
    const { api, el, type, click } = await open({
      niches: [niche('a', 0), niche('b', 5000)],
      records: [record(now), record(now, { nicheId: 'b', revenue: 2500 })],
    });
    await click('Metrics');
    // The niche with the biggest bet, and today as it is recorded.
    expect(el.querySelector('select')!.value).toBe('b');
    expect(el.querySelector('.hero dd')!.textContent).toBe('2,000');
    expect(el.querySelector<HTMLInputElement>('input[name=revenue]')!.value).toBe('2500');
    expect(el.textContent).toContain('2,000 / 5,000');
    await type('revenue', '4500');
    await click('Save');
    expect(api.putNicheRecord).toHaveBeenCalledWith(record(now, { nicheId: 'b', revenue: 4500 }));
    expect(el.querySelector('.hero dd')!.textContent).toBe('4,000');

    const select = el.querySelector('select')!;
    select.value = '';
    select.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r));
    expect(el.querySelector('.hero dd')!.textContent).toBe('4,500');
    expect(el.querySelector('input[name=revenue]')).toBeNull();
  });
});
