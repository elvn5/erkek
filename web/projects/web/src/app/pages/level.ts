import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { QuestPath, SocialApi, apiError } from '@erkek/shared';
import { ProgressSpinner } from 'primeng/progressspinner';
import { longDate } from '../core/format';
import { TPipe, TryTPipe } from '../core/i18n/i18n';
import { PageHeader } from '../ui/page-header';

/** "Level up": the member's level, which grows by one with every finished quest, and what it is made of. */
@Component({
  selector: 'app-level',
  imports: [RouterLink, PageHeader, ProgressSpinner, TPipe, TryTPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'Level up' | t" [subtitle]="'Every finished quest raises your level' | t" />
    @if (path(); as p) {
      <div class="body">
        <section class="card level-card">
          <div class="level">
            <span class="muted">{{ 'Level' | t }}</span>
            <b>{{ level() }}</b>
          </div>
          <div class="grow">
            @if (p.current; as q) {
              <div class="muted">{{ 'Until level {n}' | t: { n: level() + 1 } }}</div>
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
            } @else {
              <h3>{{ 'All quests done for now' | t }}</h3>
              <p class="muted">
                {{ 'You’ve walked the whole road that’s open. New quests will appear here.' | t }}
              </p>
            }
          </div>
        </section>

        <dl class="stats">
          <div class="card">
            <dt class="muted">{{ 'Quests completed' | t }}</dt>
            <dd>{{ p.completed.length }}</dd>
          </div>
          <div class="card">
            <dt class="muted">{{ 'Actions done' | t }}</dt>
            <dd>{{ actions() }}</dd>
          </div>
        </dl>

        <a class="card training" routerLink="/level-up/body">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M20.57 14.86 22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43L16.29 22l2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43L22 16.29z"
            />
          </svg>
          <span class="grow">
            <b>{{ 'Body training' | t }}</b>
            <span class="muted">{{ 'Basic exercise: push-up' | t }}</span>
          </span>
          <i class="pi pi-chevron-right muted" aria-hidden="true"></i>
        </a>

        <h3>{{ 'Completed quests' | t }}</h3>
        @if (p.completed.length) {
          <ul>
            @for (q of recent(); track q.position) {
              <li>
                <i class="pi pi-check-circle" aria-hidden="true"></i>
                <span class="grow">{{ q.title }}</span>
                <time class="muted" [attr.datetime]="q.completedAt">{{ date(q.completedAt) }}</time>
              </li>
            }
          </ul>
        } @else {
          <p class="muted">{{ 'No completed quests yet. Finish the first one to reach level 2.' | t }}</p>
        }
      </div>
    } @else if (error()) {
      <p class="feed-message">{{ error() | tryT }}</p>
    } @else {
      <div class="feed-loading"><p-progress-spinner strokeWidth="4" styleClass="spinner" /></div>
    }
  `,
  styles: `
    .body {
      padding: 20px 16px;
    }
    .card {
      padding: 20px;
      border: 1px solid var(--x-border);
      border-radius: var(--x-radius-card);
      background: var(--x-surface);
    }
    .level-card {
      display: flex;
      align-items: center;
      gap: 24px;
    }
    .level {
      display: flex;
      flex: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      width: 112px;
      height: 112px;
      border: 4px solid #f5b301;
      border-radius: 9999px;
      font-size: 13px;
    }
    .level b {
      font-size: 40px;
      line-height: 1.1;
    }
    h3 {
      margin: 4px 0 0;
      font-size: 18px;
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
    .bar div {
      height: 100%;
      border-radius: inherit;
      background: #f5b301;
    }
    .stats {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin: 12px 0;
    }
    .training {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 28px;
      color: inherit;
      text-decoration: none;
      transition: background 0.2s;
    }
    .training:hover {
      background: var(--x-hover);
    }
    .training svg {
      flex: none;
      width: 32px;
      height: 32px;
      fill: #f5b301;
    }
    .training b,
    .training .muted {
      display: block;
    }
    .stats dd {
      margin: 4px 0 0;
      font-size: 28px;
      font-weight: 800;
    }
    ul {
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 0;
      border-bottom: 1px solid var(--x-border);
    }
    li i {
      color: #f5b301;
    }
    @media (max-width: 480px) {
      .level-card {
        flex-direction: column;
        align-items: stretch;
      }
      .level {
        align-self: center;
      }
    }
  `,
})
export class LevelPage {
  protected readonly path = signal<QuestPath | null>(null);
  protected readonly error = signal('');
  protected readonly level = computed(() => (this.path()?.completed.length ?? 0) + 1);
  /** Every action marked done, in finished quests and the current one. */
  protected readonly actions = computed(() => {
    const p = this.path();
    return p ? p.completed.reduce((sum, q) => sum + q.target, p.current?.progress ?? 0) : 0;
  });
  protected readonly recent = computed(() => [...(this.path()?.completed ?? [])].reverse());
  protected readonly date = longDate;

  constructor() {
    inject(SocialApi)
      .quests()
      .subscribe({
        next: (p) => this.path.set(p),
        error: (err) => this.error.set(apiError(err)),
      });
  }
}
