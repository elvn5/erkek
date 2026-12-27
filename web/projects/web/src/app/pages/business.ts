import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { QuestPath, SocialApi } from '@erkek/shared';
import { BusinessStore } from '../core/business.store';
import { BUSINESS_MESSAGES } from '../core/i18n/business-messages';
import { TPipe, TryTPipe, addMessages } from '../core/i18n/i18n';
import { NicheBets } from '../ui/niche-bets';
import { NicheCalculator } from '../ui/niche-calculator';
import { NicheMetrics } from '../ui/niche-metrics';
import { PageHeader } from '../ui/page-header';
import { SectionQuest } from '../ui/section-quest';

addMessages(BUSINESS_MESSAGES);

/** "Business": what a niche would bring, the bets on the saved niches, and what they really bring. */
@Component({
  selector: 'app-business',
  imports: [NicheBets, NicheCalculator, NicheMetrics, PageHeader, SectionQuest, TPipe, TryTPipe],
  providers: [BusinessStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The cards and the figures look the same in all its parts.
  encapsulation: ViewEncapsulation.None,
  template: `
    <app-page-header
      tone="business"
      [title]="'Business' | t"
      [subtitle]="'Calculate niches, place bets and count what they bring' | t"
    >
      <nav class="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="tab() === 'niches'"
          [class.active]="tab() === 'niches'"
          (click)="tab.set('niches')"
        >
          <span>{{ 'Niches and bets' | t }}</span>
        </button>
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="tab() === 'metrics'"
          [class.active]="tab() === 'metrics'"
          (click)="tab.set('metrics')"
        >
          <span>{{ 'Metrics' | t }}</span>
        </button>
      </nav>
    </app-page-header>
    <div class="body">
      @if (quest(); as q) {
        <app-section-quest class="card" [quest]="q" />
      }
      @if (store.loaded()) {
        @if (tab() === 'niches') {
          <app-niche-calculator #calculator class="card" (saved)="toBets()" />
          <app-niche-bets #bets class="card" (edited)="scrollToCalculator()" />
        } @else {
          <app-niche-metrics (calculate)="tab.set('niches')" />
        }
        <p class="muted note">
          {{ 'A calculation is not a promise: the real numbers may differ. Bet only what you can afford to lose.' | t }}
        </p>
      } @else if (store.error()) {
        <p class="error">{{ store.error() | tryT }}</p>
        <button type="button" class="pill-btn pill-outline retry" (click)="store.load()">{{ 'Retry' | t }}</button>
      }
    </div>
  `,
  styles: `
    app-business {
      .tabs span {
        align-self: stretch;
      }
      .body {
        display: grid;
        gap: 12px;
        padding: 20px 16px;
      }
      .body > * {
        min-width: 0;
      }
      .card {
        padding: 20px;
        border: 1px solid var(--x-border);
        border-radius: var(--x-radius-card);
        background: var(--x-surface);
        /* Under the sticky header. */
        scroll-margin-top: 190px;
      }
      .note {
        margin: 0;
        font-size: 13px;
        line-height: 1.45;
      }
      .error {
        margin: 0;
        color: var(--x-danger);
      }
      .retry {
        justify-self: start;
      }
      .tiles {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(max(120px, 28%), 1fr));
        gap: 8px;
        margin: 0;
      }
      .tiles > div {
        min-width: 0;
        padding: 12px 14px;
        border-radius: 12px;
        background: var(--x-bg);
      }
      .tiles .hero {
        grid-column: 1 / -1;
      }
      dt {
        color: var(--x-muted);
        font-size: 13px;
      }
      dd {
        margin: 2px 0 0;
        font-size: 18px;
        font-weight: 700;
        overflow-wrap: anywhere;
      }
      .hero dd {
        font-size: 32px;
        line-height: 1.15;
      }
      .good {
        color: color-mix(in srgb, #0ca678 72%, var(--x-text));
      }
      .bad {
        color: color-mix(in srgb, #e8590c 80%, var(--x-text));
      }
    }
  `,
})
export class BusinessPage {
  protected readonly store = inject(BusinessStore);
  protected readonly tab = signal<'niches' | 'metrics'>('niches');
  private readonly path = signal<QuestPath | null>(null);
  protected readonly quest = computed(() => {
    const current = this.path()?.current;
    return current?.section === 'business' ? current : null;
  });
  private readonly bets = viewChild<NicheBets>('bets');
  private readonly betsElement = viewChild('bets', { read: ElementRef });
  private readonly calculatorElement = viewChild('calculator', { read: ElementRef });

  constructor() {
    this.store.load();
    // The section works just as well without its quest.
    inject(SocialApi)
      .quests()
      .subscribe({ next: (p) => this.path.set(p), error: () => undefined });
  }

  /** The niche that was just saved is ready for its bet. */
  protected toBets(): void {
    this.bets()?.show(this.store.editing()!);
    this.betsElement()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected scrollToCalculator(): void {
    this.calculatorElement()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
