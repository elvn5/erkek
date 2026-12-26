import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { QuestPath, SocialApi } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { TPipe, t } from '../core/i18n/i18n';
import { BmiCard } from '../ui/bmi-card';
import { BmiForm } from '../ui/bmi-form';
import { PageHeader } from '../ui/page-header';
import { ProductChecklist } from '../ui/product-checklist';
import { GUIDES, GuideId } from './guides';

/** A section to read, "Nutrition" or "Business", with the quest it belongs to while that is the current one. */
@Component({
  selector: 'app-guide',
  imports: [BmiCard, BmiForm, PageHeader, ProductChecklist, RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="guide.title | t" [subtitle]="guide.subtitle | t" />
    <div class="body">
      @if (quest(); as q) {
        <section class="card quest">
          <div class="muted">{{ 'Quest {n}' | t: { n: q.position } }}</div>
          <h3>{{ q.title }}</h3>
          <div class="progress">
            <div
              class="bar"
              role="progressbar"
              aria-valuemin="0"
              [attr.aria-label]="q.title"
              [attr.aria-valuenow]="q.progress"
              [attr.aria-valuemax]="q.target"
            >
              <div [style.width.%]="(q.progress / q.target) * 100"></div>
            </div>
            <b>{{ q.progress }} / {{ q.target }}</b>
          </div>
          <a class="pill-btn pill-accent" routerLink="/quests">{{ 'Go to the quest' | t }}</a>
        </section>
      }
      @if (guide.bmi) {
        <app-bmi-card />
      }
      @for (part of guide.parts; track part.title) {
        <section class="card">
          <h3>{{ part.title | t }}</h3>
          @if (part.from) {
            <ol [attr.start]="part.from">
              @for (item of part.items; track item) {
                <li>{{ item | t }}</li>
              }
            </ol>
          } @else {
            <ul>
              @for (item of part.items; track item) {
                <li>{{ item | t }}</li>
              }
            </ul>
          }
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
    ol,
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
    .progress {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 12px 0 16px;
      font-size: 14px;
      white-space: nowrap;
    }
    .bar {
      flex: 1;
      height: 8px;
      border-radius: 9999px;
      background: var(--x-border-strong);
      overflow: hidden;
    }
    .bar > div {
      height: 100%;
      border-radius: inherit;
      background: #f5b301;
    }
    .note {
      margin: 0;
      font-size: 13px;
      line-height: 1.45;
    }
  `,
})
export class GuidePage {
  private readonly id: GuideId = inject(ActivatedRoute).snapshot.data['guide'];
  protected readonly guide = GUIDES[this.id];
  private readonly path = signal<QuestPath | null>(null);
  private readonly toast = inject(MessageService);
  protected readonly quest = computed(() => {
    const current = this.path()?.current;
    return current?.section === this.id ? current : null;
  });

  constructor() {
    // The section reads just as well without its quest.
    inject(SocialApi)
      .quests()
      .subscribe({ next: (p) => this.path.set(p), error: () => undefined });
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
