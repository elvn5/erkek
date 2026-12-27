import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { QuestPath, SocialApi, apiError } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { TPipe, TryTPipe, t, tryT } from '../core/i18n/i18n';
import { BmiCard } from '../ui/bmi-card';
import { QuestMap } from '../ui/quest-map';

/** Finished quests that open the community; the API decides, this only tells when to say so. */
const COMMUNITY_QUESTS = 3;

/** The sections this version knows, by the names the API gives them; each has a page of that name. */
const SECTIONS = ['nutrition', 'business', 'relationships'];

/** The quest path on its own full screen: the road climbs from the bottom, one quest at a time. */
@Component({
  selector: 'app-quests',
  imports: [BmiCard, QuestMap, RouterLink, TPipe, TryTPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="quests-bar">
      <a routerLink="/home" class="icon-btn" [attr.aria-label]="'Back to home' | t"><i class="pi pi-arrow-left"></i></a>
      <div>
        <h1 class="page-title">{{ 'Quests' | t }}</h1>
        <div class="quests-sub">{{ 'One quest at a time' | t }}</div>
      </div>
    </header>

    @if (path(); as p) {
      <app-quest-map [path]="p">
        <section class="quest-window" aria-live="polite">
          @if (p.current; as q) {
            <div class="quest-kicker">{{ 'Quest {n}' | t: { n: q.position } }} · {{ '+{n} XP' | t: { n: q.xp } }}</div>
            <h2 class="quest-title">{{ q.title }}</h2>
            @if (q.description) {
              <p class="quest-text">{{ q.description }}</p>
            }
            @if (q.card === 'bmi') {
              <app-bmi-card />
            }
            <div class="quest-progress">
              <div
                class="quest-bar"
                role="progressbar"
                [attr.aria-valuenow]="q.progress"
                aria-valuemin="0"
                [attr.aria-valuemax]="q.target"
              >
                <div class="quest-bar-fill" [style.width.%]="(q.progress / q.target) * 100"></div>
              </div>
              <span class="quest-count">{{ q.progress }} / {{ q.target }}</span>
            </div>
            @if (q.bmiAbove) {
              <a class="pill-btn pill-inverse quest-step" routerLink="/nutrition">{{
                'Enter your index and weight' | t
              }}</a>
            } @else if (q.training) {
              <a class="pill-btn pill-inverse quest-step" routerLink="/level-up">{{ 'Go train' | t }}</a>
            } @else {
              @if (q.section && SECTIONS.includes(q.section)) {
                <a class="quest-section" [routerLink]="'/' + q.section">
                  {{ 'Open the section' | t }} <i class="pi pi-chevron-right" aria-hidden="true"></i>
                </a>
              }
              <button type="button" class="pill-btn pill-inverse quest-step" [disabled]="busy()" (click)="step()">
                <i class="pi pi-plus"></i>
                {{ 'Mark one done' | t }}
              </button>
            }
          } @else {
            <h2 class="quest-title">{{ 'All quests done for now' | t }}</h2>
            <p class="quest-text">{{ 'You’ve walked the whole road that’s open. New quests will appear here.' | t }}</p>
          }
          @if (p.completed.length >= COMMUNITY_QUESTS) {
            <a class="quest-section" routerLink="/community">
              {{ 'Open the community' | t }} <i class="pi pi-chevron-right" aria-hidden="true"></i>
            </a>
          }
        </section>
      </app-quest-map>
    } @else if (error()) {
      <p class="quest-error">{{ error() | tryT }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: var(--x-bg);
      color: var(--x-text);
    }
    .quests-bar {
      position: fixed;
      inset: 0 0 auto;
      z-index: 10;
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 14px 24px;
      background: var(--x-bg-translucent);
      backdrop-filter: blur(12px);
    }
    .quests-bar h1 {
      color: var(--tone-quests);
    }
    .quests-sub {
      color: var(--x-muted);
      font-size: 13px;
    }
    .quest-window {
      padding: 16px;
      border: 1px solid var(--x-border-strong);
      border-radius: var(--x-radius-card);
      background: var(--x-surface);
      box-shadow: var(--x-shadow);
    }
    .quest-kicker {
      color: var(--x-accent);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .quest-title {
      margin: 4px 0 0;
      font-size: 18px;
      font-weight: 800;
    }
    .quest-text {
      margin: 8px 0 0;
      color: var(--x-muted);
      font-size: 14px;
      line-height: 1.45;
    }
    .quest-error {
      padding: 120px 24px 24px;
      color: var(--x-muted);
    }
    .quest-progress {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 12px;
    }
    .quest-bar {
      flex: 1;
      height: 8px;
      border-radius: 9999px;
      background: var(--x-border-strong);
      overflow: hidden;
    }
    .quest-bar-fill {
      height: 100%;
      border-radius: inherit;
      background: #f5b301;
      transition: width 0.4s ease;
    }
    .quest-count {
      font-size: 14px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .quest-section {
      display: flex;
      align-items: center;
      gap: 6px;
      width: fit-content;
      margin-top: 12px;
      color: var(--x-accent);
      font-size: 14px;
      font-weight: 700;
    }
    .quest-section .pi {
      font-size: 12px;
    }
    .quest-step {
      gap: 8px;
      max-width: 100%;
      padding-inline: 14px;
      font-size: 14px;
      margin-top: 12px;
      min-height: 36px;
      font-weight: 700;
    }
  `,
})
export class QuestsPage {
  private readonly api = inject(SocialApi);
  private readonly toast = inject(MessageService);

  protected readonly COMMUNITY_QUESTS = COMMUNITY_QUESTS;
  protected readonly SECTIONS = SECTIONS;
  protected readonly path = signal<QuestPath | null>(null);
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  constructor() {
    this.api.quests().subscribe({
      next: (p) => this.path.set(p),
      error: (err) => this.error.set(apiError(err)),
    });
  }

  protected step(): void {
    const before = this.path()?.completed.length ?? 0;
    this.busy.set(true);
    this.api.advanceQuest().subscribe({
      next: (p) => {
        this.path.set(p);
        this.busy.set(false);
        if (p.completed.length > before) {
          this.toast.add({
            severity: 'success',
            summary: t('Quest complete!'),
            detail:
              p.completed.length === COMMUNITY_QUESTS
                ? t('The community is open: chat and make friends.')
                : p.current
                  ? t('A new quest is open.')
                  : undefined,
            life: 4000,
          });
        }
      },
      error: (err) => {
        this.busy.set(false);
        this.toast.add({ severity: 'error', summary: tryT(apiError(err)), life: 4000 });
      },
    });
  }
}
