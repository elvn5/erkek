import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { QuestPath, SocialApi, apiError } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { PageHeader } from '../ui/page-header';
import { QuestMap } from '../ui/quest-map';

/** The user's quest path: one quest at a time, the rest hidden in fog. */
@Component({
  selector: 'app-quests',
  imports: [PageHeader, QuestMap],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header title="Quests" subtitle="One quest at a time" />

    @if (path(); as p) {
      @if (p.current; as q) {
        <section class="quest-card" aria-live="polite">
          <div class="quest-kicker">Quest {{ q.position }}</div>
          <h3 class="quest-title">{{ q.title }}</h3>
          @if (q.description) {
            <p class="quest-text">{{ q.description }}</p>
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
          <button type="button" class="pill-btn pill-inverse quest-step" [disabled]="busy()" (click)="step()">
            <i class="pi pi-plus"></i>
            Mark one done
          </button>
        </section>
      } @else {
        <section class="quest-card">
          <h3 class="quest-title">All quests done for now</h3>
          <p class="quest-text">You’ve walked the whole road that’s open. New quests will appear here.</p>
        </section>
      }
      <app-quest-map [path]="p" />
    } @else if (error()) {
      <p class="quest-text quest-error">{{ error() }}</p>
    }
  `,
  styles: `
    .quest-card {
      margin: 12px 16px;
      padding: 16px;
      border: 1px solid var(--x-border);
      border-radius: var(--x-radius-card);
      background: var(--x-surface);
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
      font-size: 20px;
      font-weight: 800;
    }
    .quest-text {
      margin: 8px 0 0;
      color: var(--x-muted);
      line-height: 1.45;
    }
    .quest-error {
      padding: 16px;
    }
    .quest-progress {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 14px;
    }
    .quest-bar {
      flex: 1;
      height: 10px;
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
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .quest-step {
      gap: 8px;
      margin-top: 14px;
      min-height: 36px;
      font-weight: 700;
    }
  `,
})
export class QuestsPage {
  private readonly api = inject(SocialApi);
  private readonly toast = inject(MessageService);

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
            summary: 'Quest complete!',
            detail: p.current ? 'A new quest is open.' : undefined,
            life: 4000,
          });
        }
      },
      error: (err) => {
        this.busy.set(false);
        this.toast.add({ severity: 'error', summary: apiError(err), life: 4000 });
      },
    });
  }
}
