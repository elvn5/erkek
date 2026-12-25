import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Level, SocialApi, apiError } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { TPipe, t, tryT } from '../core/i18n/i18n';
import { PushUpCanvas } from '../ui/push-up-canvas';

const MAX_IN_SET = 1000;

/**
 * "Body training", opened from the level page: the push-up on the whole screen. A set is done at the pace of the
 * animation, which counts the push-ups; the member corrects the number if needed and saves it towards the level.
 */
@Component({
  selector: 'app-body-training',
  imports: [PushUpCanvas, RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-push-up-canvas [counting]="step() === 'set'" (count)="reps.set($event)" (phase)="phase.set($event)" />

    <header>
      <a routerLink="/level-up" class="icon-btn" [attr.aria-label]="'Back' | t"><i class="pi pi-arrow-left"></i></a>
      <div class="grow">
        <h1>{{ 'Push-up' | t }}</h1>
        <div class="muted">{{ 'Body training' | t }}</div>
      </div>
      <button type="button" class="pill-btn pill-outline" (click)="how.showModal()">{{ 'How to do it' | t }}</button>
    </header>

    <section class="panel">
      @switch (step()) {
        @case ('idle') {
          <b class="prompt">{{ prompt() }}</b>
          @if (level(); as l) {
            <div class="to-level">
              <div
                class="bar"
                role="progressbar"
                aria-valuemin="0"
                [attr.aria-label]="'Push-ups' | t"
                [attr.aria-valuenow]="towards()"
                [attr.aria-valuemax]="l.pushUpsPerLevel"
              >
                <div [style.width.%]="(towards() / l.pushUpsPerLevel) * 100"></div>
              </div>
              <span class="muted">{{
                'Push-ups left until level {n}: {left}' | t: { n: l.level + 1, left: l.pushUpsPerLevel - towards() }
              }}</span>
            </div>
          }
          <button type="button" class="pill-btn pill-accent main" (click)="start()">{{ 'Start a set' | t }}</button>
        }
        @case ('set') {
          <b class="prompt">{{ prompt() }}</b>
          <div class="reps" role="status">{{ reps() }}</div>
          <button type="button" class="pill-btn pill-inverse main" (click)="finish()">{{ 'Finish' | t }}</button>
        }
        @case ('review') {
          <b class="prompt">{{ 'How many did you do?' | t }}</b>
          <div class="correct">
            <button
              type="button"
              class="pill-btn pill-outline"
              [disabled]="reps() === 0"
              [attr.aria-label]="'One less' | t"
              (click)="reps.set(reps() - 1)"
            >
              <i class="pi pi-minus"></i>
            </button>
            <div class="reps" role="status">{{ reps() }}</div>
            <button
              type="button"
              class="pill-btn pill-outline"
              [disabled]="reps() === max"
              [attr.aria-label]="'One more' | t"
              (click)="reps.set(reps() + 1)"
            >
              <i class="pi pi-plus"></i>
            </button>
          </div>
          <div class="buttons">
            <button type="button" class="pill-btn pill-outline" [disabled]="saving()" (click)="step.set('idle')">
              {{ 'Don’t save' | t }}
            </button>
            <button type="button" class="pill-btn pill-accent" [disabled]="saving() || reps() === 0" (click)="save()">
              {{ 'Save' | t }}
            </button>
          </div>
        }
      }
    </section>

    <dialog #how closedby="any" [attr.aria-label]="'How to do it' | t">
      <div class="how">
        <h2>{{ 'How to do it' | t }}</h2>
        <p class="muscles">{{ 'Working muscles: chest, triceps, shoulders and core' | t }}</p>
        <ol>
          <li>{{ 'Place your hands slightly wider than your shoulders.' | t }}</li>
          <li>{{ 'Keep your body in one line from head to heels.' | t }}</li>
          <li>
            {{ 'Lower yourself until your chest almost touches the floor, elbows at about 45° to the body.' | t }}
          </li>
          <li>{{ 'Push back up until your arms are straight.' | t }}</li>
        </ol>
        <p class="muted">{{ 'Start a set and keep his pace: the push-ups count themselves.' | t }}</p>
        <button type="button" class="pill-btn pill-inverse" (click)="how.close()">{{ 'Close' | t }}</button>
      </div>
    </dialog>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      display: block;
      background: var(--x-bg);
      color: var(--x-text);
    }
    app-push-up-canvas {
      height: 100%;
      --stage-top: 76px;
      --stage-bottom: 196px;
    }
    header {
      position: absolute;
      inset: 0 0 auto;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
    }
    h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
    }
    .muted {
      font-size: 13px;
    }
    .panel {
      position: absolute;
      inset: auto 0 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      width: 100%;
      max-width: 420px;
      height: 196px;
      margin: 0 auto;
      padding: 0 16px 20px;
      box-sizing: border-box;
      text-align: center;
    }
    .prompt {
      font-size: 20px;
    }
    .reps {
      min-width: 110px;
      font-size: 60px;
      font-weight: 800;
      line-height: 1;
      font-variant-numeric: tabular-nums;
    }
    .main,
    .buttons {
      width: 100%;
    }
    .main,
    .buttons .pill-btn {
      min-height: 48px;
      font-size: 16px;
      font-weight: 700;
    }
    .buttons {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .correct {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .correct .pill-btn {
      width: 48px;
      height: 48px;
      padding: 0;
    }
    .to-level {
      display: grid;
      gap: 6px;
      width: 100%;
    }
    .bar {
      height: 8px;
      border-radius: 9999px;
      background: var(--x-border-strong);
      overflow: hidden;
    }
    .bar div {
      height: 100%;
      border-radius: inherit;
      background: #f5b301;
      transition: width 0.4s ease;
    }
    dialog {
      max-width: min(440px, calc(100vw - 32px));
      padding: 0;
      border: 1px solid var(--x-border-strong);
      border-radius: var(--x-radius-card);
      background: var(--x-bg);
      color: var(--x-text);
    }
    dialog::backdrop {
      background: rgb(0 0 0 / 45%);
    }
    .how {
      padding: 20px;
    }
    h2 {
      margin: 0;
      font-size: 20px;
    }
    .muscles {
      display: flex;
      align-items: center;
      gap: 10px;
      color: var(--x-muted);
    }
    /* The colour of the working muscles on the canvas. */
    .muscles::before {
      content: '';
      flex: none;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #f4212e;
    }
    ol {
      margin: 0;
      padding-left: 24px;
      line-height: 1.5;
    }
    li {
      padding: 4px 0;
    }
    /* A phone on its side: the controls stand next to the views. */
    @media (max-height: 520px) and (orientation: landscape) {
      app-push-up-canvas {
        --stage-top: 64px;
        --stage-right: 250px;
        --stage-bottom: 8px;
      }
      .panel {
        inset: auto 0 0 auto;
        width: 250px;
        margin: 0;
      }
    }
  `,
})
export class BodyTrainingPage {
  private readonly api = inject(SocialApi);
  private readonly toast = inject(MessageService);

  protected readonly max = MAX_IN_SET;
  protected readonly step = signal<'idle' | 'set' | 'review'>('idle');
  protected readonly reps = signal(0);
  protected readonly phase = signal<'down' | 'up'>('down');
  protected readonly saving = signal(false);
  protected readonly level = signal<Level | null>(null);
  /** Push-ups done towards the next level. */
  protected readonly towards = computed(() => {
    const l = this.level();
    return l ? l.pushUps % l.pushUpsPerLevel : 0;
  });
  protected readonly prompt = computed(() =>
    this.phase() === 'down' ? '↓ ' + t('Down: breathe in') : '↑ ' + t('Up: breathe out'),
  );

  /** Identifies the set, so that saving it again after a lost answer does not count it twice. */
  private setId = '';
  private wakeLock: Promise<WakeLockSentinel | null> | null = null;

  constructor() {
    // Without the level only the progress bar is missing.
    this.api.level().subscribe({ next: (l) => this.level.set(l), error: () => undefined });
    inject(DestroyRef).onDestroy(() => this.letSleep());
  }

  protected start(): void {
    this.reps.set(0);
    this.setId = crypto.randomUUID();
    this.step.set('set');
    // Nobody touches the phone during a set, so keep its screen on where the browser can.
    this.wakeLock = navigator.wakeLock?.request('screen').catch(() => null) ?? null;
  }

  protected finish(): void {
    this.step.set('review');
    this.letSleep();
  }

  protected save(): void {
    const before = this.level()?.level;
    const reps = this.reps();
    this.saving.set(true);
    this.api.addPushUps(this.setId, reps).subscribe({
      next: (l) => {
        this.level.set(l);
        this.saving.set(false);
        this.step.set('idle');
        this.toast.add({
          severity: 'success',
          summary: before && l.level > before ? t('You reached level {n}!', { n: l.level }) : t('Set saved'),
          detail: `+${reps}`,
          life: 4000,
        });
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.add({ severity: 'error', summary: tryT(apiError(err)), life: 4000 });
      },
    });
  }

  private letSleep(): void {
    void this.wakeLock?.then((lock) => lock?.release());
    this.wakeLock = null;
  }
}
