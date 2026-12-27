import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { QuestPath, SocialApi, apiError } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { TPipe, TryTPipe, t } from '../core/i18n/i18n';
import { BmiCard } from '../ui/bmi-card';
import { BmiForm } from '../ui/bmi-form';
import { Locked } from '../ui/locked';
import { PageHeader } from '../ui/page-header';
import { ProductChecklist } from '../ui/product-checklist';
import { SectionQuest } from '../ui/section-quest';
import { GUIDES, GuideId } from './guides';

/** A section to read, like "Nutrition", with the quest it belongs to while that is the current one. */
@Component({
  selector: 'app-guide',
  imports: [BmiCard, BmiForm, Locked, PageHeader, ProductChecklist, RouterLink, SectionQuest, TPipe, TryTPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [tone]="id" [title]="guide.title | t" [subtitle]="guide.subtitle | t" />
    @if (locked()) {
      <app-locked
        [heading]="'This section is closed for now' | t"
        [text]="'Finish the business quest and it will open.' | t"
      >
        <a class="pill-btn pill-inverse" routerLink="/quests">{{ 'Go to the quest' | t }}</a>
      </app-locked>
    } @else if (open()) {
      <div class="body">
        @if (quest(); as q) {
          <app-section-quest class="card quest" [quest]="q" />
        }
        @if (guide.bmi) {
          <app-bmi-card />
        }
        @for (part of guide.parts; track part.title) {
          <section class="card">
            <h3>{{ part.title | t }}</h3>
            <ul>
              @for (item of part.items; track item) {
                <li>{{ item | t }}</li>
              }
            </ul>
          </section>
        }
        @if (guide.products; as products) {
          <app-product-checklist class="card" [title]="products.title" [products]="products.items" />
        }
        <p class="muted note">{{ guide.note | t }}</p>
        @if (guide.bmi) {
          <app-bmi-form class="card" [waited]="!!quest()?.bmiAbove" (saved)="measured($event)" />
        }
      </div>
    } @else if (error()) {
      <p class="feed-message">{{ error() | tryT }}</p>
    }
  `,
  styles: `
    .body {
      display: grid;
      gap: 12px;
      padding: 20px 16px;
    }
    app-bmi-card {
      margin-top: -12px;
    }
    .card {
      padding: 20px;
      border: 1px solid var(--x-border);
      border-radius: var(--x-radius-card);
      background: var(--x-surface);
    }
    h3 {
      margin: 0;
      font-size: 18px;
    }
    ul {
      display: grid;
      gap: 10px;
      margin: 12px 0 0;
      padding-inline-start: 24px;
      line-height: 1.45;
    }
    li::marker {
      color: var(--x-accent);
      font-weight: 700;
    }
    .note {
      margin: 0;
      font-size: 13px;
      line-height: 1.45;
    }
  `,
})
export class GuidePage {
  protected readonly id: GuideId = inject(ActivatedRoute).snapshot.data['guide'];
  protected readonly guide = GUIDES[this.id];
  private readonly path = signal<QuestPath | null>(null);
  private readonly toast = inject(MessageService);
  protected readonly quest = computed(() => {
    const current = this.path()?.current;
    return current?.section === this.id ? current : null;
  });

  /** Relationships wait for the business quest; until the API has told, and unless it does, they stay closed. */
  protected readonly open = computed(() => this.id !== 'relationships' || !!this.path()?.relationshipsUnlocked);
  protected readonly locked = computed(() => !!this.path() && !this.open());
  protected readonly error = signal('');

  constructor() {
    // An open section reads just as well without its quest.
    inject(SocialApi)
      .quests()
      .subscribe({ next: (p) => this.path.set(p), error: (err) => this.error.set(apiError(err)) });
  }

  protected measured(path: QuestPath): void {
    // Only a quest that was shown here can have been finished here.
    const finished = !!this.quest() && path.completed.length > (this.path()?.completed.length ?? 0);
    this.path.set(path);
    this.toast.add({
      severity: 'success',
      summary: finished ? t('Quest complete!') : t('Saved'),
      detail: finished && path.current ? t('A new quest is open.') : undefined,
      life: 4000,
    });
  }
}
