import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { Niche } from '@erkek/shared';
import { ConfirmationService } from 'primeng/api';
import { amount, forecast, monthsToReturn } from '../core/business';
import { BusinessStore } from '../core/business.store';
import { money } from '../core/format';
import { TPipe, t } from '../core/i18n/i18n';
import { BetField } from './bet-field';
import { months } from './niche-calculator';
import { MAX_MONEY } from './number-field';

/** The saved niches and how much the user bets on each of them. */
@Component({
  selector: 'app-niche-bets',
  imports: [BetField, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3>{{ 'Your bets' | t }}</h3>
    @if (store.niches().length) {
      <p class="muted">
        {{
          'The bigger the bet, the bigger the coin. The ring shows how much of the start it covers. Drag the coins or tap one to open it.'
            | t
        }}
      </p>
      <app-bet-field [niches]="store.niches()" [selected]="open()" (picked)="toggle($event)" />
      <dl class="tiles">
        <div>
          <dt>{{ 'Bet in total' | t }}</dt>
          <dd>{{ money(total().stake) }}</dd>
        </div>
        <div>
          <dt>{{ 'Planned profit a month' | t }}</dt>
          <dd [class.good]="total().profit > 0" [class.bad]="total().profit < 0">{{ money(total().profit) }}</dd>
        </div>
        <div>
          <dt>{{ 'Bets return in' | t }}</dt>
          <dd>{{ total().stake ? months(total().back) : '—' }}</dd>
        </div>
      </dl>
      <ul>
        @for (row of rows(); track row.niche.id) {
          <li [class.open]="open() === row.niche.id">
            <button
              type="button"
              class="row"
              [attr.aria-expanded]="open() === row.niche.id"
              (click)="toggle(row.niche.id)"
            >
              <span class="grow">
                <b>{{ row.niche.name }}</b>
                <small class="muted">
                  <span [class.good]="row.profit > 0" [class.bad]="row.profit < 0">{{
                    '{sum} a month' | t: { sum: money(row.profit) }
                  }}</span>
                </small>
              </span>
              <span class="stake" [class.none]="!row.niche.stake">{{
                row.niche.stake ? money(row.niche.stake) : ('no bet' | t)
              }}</span>
              <i class="pi pi-chevron-down" aria-hidden="true"></i>
            </button>
            @if (open() === row.niche.id) {
              <form (submit)="$event.preventDefault(); bet(row.niche, value())">
                <label>
                  <span>{{ 'Bet on “{name}”' | t: { name: row.niche.name } }}</span>
                  <input
                    #s
                    name="stake"
                    inputmode="decimal"
                    autocomplete="off"
                    placeholder="0"
                    [value]="typed()"
                    [attr.aria-invalid]="value() === null"
                    (input)="typed.set(s.value)"
                  />
                  <small class="muted">{{ 'The start costs {sum}' | t: { sum: money(row.niche.startup) } }}</small>
                </label>
                <div class="actions">
                  <button type="submit" class="pill-btn pill-accent" [disabled]="store.busy() || !value()">
                    {{ 'Place the bet' | t }}
                  </button>
                  @if (row.niche.startup && row.niche.stake !== row.niche.startup) {
                    <button
                      type="button"
                      class="pill-btn pill-outline"
                      [disabled]="store.busy()"
                      (click)="bet(row.niche, row.niche.startup)"
                    >
                      {{ 'Cover the start' | t }}
                    </button>
                  }
                  @if (row.niche.stake) {
                    <button
                      type="button"
                      class="pill-btn pill-outline"
                      [disabled]="store.busy()"
                      (click)="bet(row.niche, 0)"
                    >
                      {{ 'Take the bet back' | t }}
                    </button>
                  }
                  <button type="button" class="pill-btn pill-outline" (click)="edit(row.niche.id)">
                    {{ 'Open in the calculator' | t }}
                  </button>
                  <button type="button" class="pill-btn pill-outline remove" (click)="remove(row.niche)">
                    {{ 'Delete' | t }}
                  </button>
                </div>
              </form>
            }
          </li>
        }
      </ul>
    } @else {
      <p class="muted">
        {{ 'Save a calculation, and the niche will drop in here. Then bet on the best ones.' | t }}
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    h3 {
      margin: 0;
      font-size: 18px;
    }
    p {
      margin: 4px 0 12px;
      font-size: 14px;
      line-height: 1.45;
    }
    .tiles {
      margin: 12px 0;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      border-top: 1px solid var(--x-border);
    }
    .row {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      padding: 12px 0;
      border: 0;
      background: none;
      color: var(--x-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    .grow {
      flex: 1;
      display: grid;
      gap: 2px;
      min-width: 0;
    }
    .grow b {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .stake {
      padding: 4px 12px;
      border-radius: 9999px;
      background: #f5b301;
      color: #3d2b00;
      font-weight: 700;
      font-size: 14px;
      white-space: nowrap;
    }
    .stake.none {
      background: var(--x-input);
      color: var(--x-muted);
      font-weight: 400;
    }
    .pi-chevron-down {
      color: var(--x-muted);
      font-size: 13px;
      transition: transform 0.2s;
    }
    .open .pi-chevron-down {
      transform: rotate(180deg);
    }
    form {
      display: grid;
      gap: 12px;
      padding: 4px 0 18px;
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
      border-color: var(--x-danger);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .remove {
      color: var(--x-danger);
    }
  `,
})
export class NicheBets {
  protected readonly store = inject(BusinessStore);
  private readonly confirm = inject(ConfirmationService);
  /** The user wants to see a niche in the calculator. */
  readonly edited = output<void>();

  protected readonly money = money;
  protected readonly months = months;
  protected readonly open = signal<string | null>(null);
  protected readonly typed = signal('');
  protected readonly value = computed(() => amount(this.typed(), MAX_MONEY));

  protected readonly rows = computed(() =>
    this.store.niches().map((niche) => ({ niche, profit: forecast(niche).profit })),
  );
  /** Of the niches with a bet. */
  protected readonly total = computed(() => {
    const bets = this.rows().filter((r) => r.niche.stake);
    const stake = bets.reduce((sum, r) => sum + r.niche.stake, 0);
    const profit = bets.reduce((sum, r) => sum + r.profit, 0);
    return { stake, profit, back: monthsToReturn(stake, profit) };
  });

  /** Opens the form of a niche with its bet, or with the cost of the start while there is none. */
  show(id: string): void {
    const niche = this.store.niches().find((n) => n.id === id);
    if (!niche) return;
    this.open.set(id);
    this.typed.set(String(niche.stake || niche.startup || ''));
  }

  protected toggle(id: string): void {
    if (this.open() === id) this.open.set(null);
    else this.show(id);
  }

  protected bet(niche: Niche, stake: number | null): void {
    if (stake === null) return;
    this.store.saveNiche({ ...niche, stake }, () => this.show(niche.id));
  }

  protected edit(id: string): void {
    this.store.editing.set(id);
    this.edited.emit();
  }

  protected remove(niche: Niche): void {
    this.confirm.confirm({
      header: t('Delete the niche?'),
      message: t('“{name}” will be deleted with all its records. This can’t be undone.', { name: niche.name }),
      acceptLabel: t('Delete'),
      rejectLabel: t('Cancel'),
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.store.removeNiche(niche.id),
    });
  }
}
