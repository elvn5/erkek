import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Level, QuestPath, SocialApi, apiError } from '@erkek/shared';
import { ProgressSpinner } from 'primeng/progressspinner';
import { forkJoin } from 'rxjs';
import { longDate } from '../core/format';
import { TPipe, TryTPipe } from '../core/i18n/i18n';
import { PageHeader } from '../ui/page-header';
import { EXERCISES, amount } from './exercises';

/** "Body level-up": the level of the member's body, which grows with finished quests and exercises, and what it is made of. */
@Component({
  selector: 'app-level',
  imports: [RouterLink, PageHeader, ProgressSpinner, TPipe, TryTPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header
      tone="body"
      [title]="'Body level-up' | t"
      [subtitle]="'Finished quests and exercises raise the level of your body' | t"
    />
    @if (data(); as d) {
      @let p = d.path;
      @let l = d.level;
      <div class="body">
        <section class="card level-card">
          <div class="level">
            <span class="muted">{{ 'Body level' | t }}</span>
            <b>{{ l.level }}</b>
          </div>
          <div class="grow">
            @if (p.current; as q) {
              <div class="muted">{{ 'Until body level {n}' | t: { n: l.level + 1 } }}</div>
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
            <dd>{{ l.questsCompleted }}</dd>
          </div>
          <div class="card">
            <dt class="muted">{{ 'Actions done' | t }}</dt>
            <dd>{{ actions() }}</dd>
          </div>
          @for (e of exercises; track e.link) {
            <div class="card exercise">
              <dt class="muted">{{ e.plural | t }}</dt>
              <dd>{{ amount(e, e.done(l)) }}</dd>
            </div>
          }
        </dl>

        <h3 class="section">{{ 'Body training' | t }}</h3>
        @for (e of exercises; track e.link) {
          @let target = e.target(l);
          <a class="card training" [routerLink]="e.link">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M20.57 14.86 22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43L16.29 22l2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43L22 16.29z"
              />
            </svg>
            <span class="grow">
              <b>{{ e.name | t }}</b>
              <span class="muted">{{ e.perLevel | t: { n: e.exercise.hold ? target / 60 : target } }}</span>
              <span class="progress">
                <span class="bar"><span [style.width.%]="((e.done(l) % target) / target) * 100"></span></span>
                <b>{{ amount(e, e.done(l) % target) }} / {{ amount(e, target) }}</b>
              </span>
            </span>
            <i class="pi pi-chevron-right muted" aria-hidden="true"></i>
          </a>
        }

        <h3 class="section">{{ 'Completed quests' | t }}</h3>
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
          <p class="muted">{{ 'No completed quests yet. Each one raises the level of your body.' | t }}</p>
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
    .bar > * {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: #f5b301;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 12px;
      margin: 12px 0;
    }
    .stats .card {
      grid-column: span 3;
    }
    .stats .exercise {
      grid-column: span 2;
    }
    /* Seven exercises: three in a row, then two and two. */
    .stats .exercise:nth-last-child(-n + 4) {
      grid-column: span 3;
    }
    .section {
      margin: 28px 0 12px;
    }
    .training {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 12px;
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
    .training .grow > b,
    .training .muted {
      display: block;
    }
    .training .progress {
      margin: 8px 0 0;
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
      .stats .card {
        padding: 12px;
      }
    }
  `,
})
export class LevelPage {
  protected readonly data = signal<{ path: QuestPath; level: Level } | null>(null);
  protected readonly error = signal('');
  /** Every action marked done, in finished quests and the current one. */
  protected readonly actions = computed(() => {
    const p = this.data()?.path;
    return p ? p.completed.reduce((sum, q) => sum + q.target, p.current?.progress ?? 0) : 0;
  });
  protected readonly recent = computed(() => [...(this.data()?.path.completed ?? [])].reverse());
  protected readonly date = longDate;
  protected readonly exercises = Object.values(EXERCISES);
  protected readonly amount = amount;

  constructor() {
    const api = inject(SocialApi);
    forkJoin({ path: api.quests(), level: api.level() }).subscribe({
      next: (d) => this.data.set(d),
      error: (err) => this.error.set(apiError(err)),
    });
  }
}
