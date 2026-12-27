import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Level, SocialApi, apiError } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { TPipe, t, tryT } from '../core/i18n/i18n';
import { GET_READY } from '../ui/exercise';
import { ExerciseCanvas } from '../ui/exercise-canvas';
import { EXERCISES, ExerciseId, amount } from './exercises';

/**
 * "Body training", opened from the level page: one exercise on the whole screen. A set is done at the pace of the
 * animation; then the member enters how many repetitions he did and saves them towards the level. Only the seconds of a
 * position to hold are counted for him, and he corrects them if needed.
 */
@Component({
  selector: 'app-body-training',
  imports: [ExerciseCanvas, RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-exercise-canvas
      [exercise]="info().exercise"
      [label]="info().animation"
      [counting]="step() === 'set'"
      (count)="counted($event)"
      (phase)="phase.set($event)"
    />

    <header>
      <a routerLink="/level-up" class="icon-btn" [attr.aria-label]="'Back' | t"><i class="pi pi-arrow-left"></i></a>
      <div class="grow">
        <h1>{{ info().name | t }}</h1>
        <div class="muted">{{ 'Body training' | t }}</div>
      </div>
      <button type="button" class="pill-btn pill-outline" (click)="how.showModal()">{{ 'How to do it' | t }}</button>
    </header>

    <aside class="why" [class.resting]="step() === 'idle'">
      <h2>{{ 'Why do this exercise' | t }}</h2>
      <p>{{ info().why | t }}</p>
      <p class="muscles">{{ info().muscles | t }}</p>
    </aside>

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
                [attr.aria-label]="info().plural | t"
                [attr.aria-valuenow]="towards()"
                [attr.aria-valuemax]="info().target(l)"
              >
                <div [style.width.%]="(towards() / info().target(l)) * 100"></div>
              </div>
              <span class="muted">{{
                info().left | t: { n: l.level + 1, left: show(info().target(l) - towards()) }
              }}</span>
            </div>
          }
          <button type="button" class="pill-btn pill-accent main" (click)="start()">{{ 'Start a set' | t }}</button>
        }
        @case ('set') {
          @if (reps() < 0) {
            <b class="prompt">{{ 'Get into position' | t }}</b>
            <div class="reps" role="status">{{ -reps() }}</div>
          } @else {
            <b class="prompt">{{ prompt() }}</b>
            @if (info().exercise.hold) {
              <div class="reps" role="timer">{{ show(reps()) }}</div>
            }
          }
          <button type="button" class="pill-btn pill-inverse main" (click)="finish()">{{ 'Finish' | t }}</button>
        }
        @case ('review') {
          <b class="prompt">{{ (info().exercise.hold ? 'How long did you hold it?' : 'How many did you do?') | t }}</b>
          <div class="correct">
            <button
              type="button"
              class="pill-btn pill-outline"
              [disabled]="reps() === 0"
              [attr.aria-label]="(info().exercise.hold ? '5 seconds less' : 'One less') | t"
              (click)="correct(-1)"
            >
              <i class="pi pi-minus"></i>
            </button>
            @if (info().exercise.hold) {
              <div class="reps" role="status">{{ show(reps()) }}</div>
            } @else {
              <input
                #field
                class="reps"
                name="reps"
                inputmode="numeric"
                enterkeyhint="done"
                autocomplete="off"
                placeholder="0"
                [attr.aria-label]="'How many did you do?' | t"
                [readOnly]="saving()"
                [value]="reps() || ''"
                (input)="typed(field)"
                (keydown.enter)="save()"
              />
            }
            <button
              type="button"
              class="pill-btn pill-outline"
              [disabled]="reps() === info().max"
              [attr.aria-label]="(info().exercise.hold ? '5 seconds more' : 'One more') | t"
              (click)="correct(1)"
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
        <p class="muscles">{{ info().muscles | t }}</p>
        <ol>
          @for (step of info().steps; track step) {
            <li>{{ step | t }}</li>
          }
        </ol>
        <p class="muted">{{ info().pace | t }}</p>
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
    app-exercise-canvas {
      height: 100%;
      --stage-top: 76px;
      --stage-right: 344px;
      --stage-bottom: 196px;
    }
    /* Blue whatever the accent colour is. */
    .why {
      position: absolute;
      top: 88px;
      right: 24px;
      display: grid;
      gap: 10px;
      width: 304px;
      max-height: calc(100% - 112px);
      padding: 18px;
      box-sizing: border-box;
      overflow-y: auto;
      border-radius: var(--x-radius-card);
      background: #1d5fd1;
      color: #fff;
      font-size: 15px;
      line-height: 1.4;
    }
    .why h2 {
      font-size: 18px;
      line-height: 1.25;
    }
    .why p {
      margin: 0;
    }
    .why .muscles {
      color: inherit;
      font-weight: 700;
    }
    .why .muscles::before {
      border: 2px solid #fff;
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
      color: var(--tone-body);
      font-size: 30px;
      line-height: 1.15;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .muted {
      font-size: 13px;
    }
    .panel {
      position: absolute;
      inset: auto 344px 0 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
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
    input.reps {
      box-sizing: border-box;
      width: 170px;
      height: 56px;
      padding: 0 8px;
      border: 1px solid var(--x-border-strong);
      border-radius: 12px;
      background: var(--x-bg);
      color: var(--x-text);
      font-family: inherit;
      font-size: 40px;
      text-align: center;
    }
    input.reps:focus-visible {
      border-color: var(--x-accent);
      outline: 1px solid var(--x-accent);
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
    /* No room beside the scene: the card stands above it, and leaves during a set. */
    @media (max-width: 899px) {
      app-exercise-canvas {
        --stage-right: 0px;
      }
      .why {
        display: none;
        top: 84px;
        right: 16px;
        left: 16px;
        gap: 4px;
        width: auto;
        max-width: 588px;
        max-height: 148px;
        margin: 0 auto;
        padding: 12px 14px;
        font-size: 13px;
      }
      .why h2 {
        font-size: 15px;
      }
      .why.resting {
        display: grid;
      }
      app-exercise-canvas:has(~ .why.resting) {
        --stage-top: 240px;
      }
      .panel {
        right: 0;
      }
    }
    @media (max-width: 480px) {
      header {
        gap: 8px;
        padding: 10px 16px;
      }
      /* Two lines of a long name end above the card. */
      h1 {
        font-size: 18px;
      }
    }
    /* A phone on its side: the controls stand next to the scene. */
    @media (max-height: 520px) and (orientation: landscape) {
      app-exercise-canvas,
      app-exercise-canvas:has(~ .why.resting) {
        --stage-top: 64px;
        --stage-right: 250px;
        --stage-bottom: 8px;
      }
      .panel {
        inset: auto 0 0 auto;
        width: 250px;
        margin: 0;
      }
      .why {
        display: none;
        inset: 64px 16px auto auto;
        width: 218px;
        max-height: calc(100% - 64px - 196px);
        margin: 0;
        padding: 10px 12px;
        font-size: 13px;
      }
      .why h2 {
        display: none;
      }
      .why.resting {
        display: grid;
      }
      .correct {
        gap: 8px;
      }
      input.reps {
        width: 106px;
        padding: 0 4px;
        font-size: 32px;
      }
    }
  `,
})
export class BodyTrainingPage {
  private readonly api = inject(SocialApi);
  private readonly toast = inject(MessageService);

  /** From the route. */
  readonly exercise = input<ExerciseId>('push-ups');
  protected readonly info = computed(() => EXERCISES[this.exercise()]);

  protected readonly step = signal<'idle' | 'set' | 'review'>('idle');
  /** Repetitions he entered, or seconds; negative while he gets into position. */
  protected readonly reps = signal(0);
  protected readonly phase = signal<'down' | 'up'>('down');
  protected readonly saving = signal(false);
  protected readonly level = signal<Level | null>(null);
  /** Repetitions done towards the next level. */
  protected readonly towards = computed(() => {
    const l = this.level();
    return l ? this.info().done(l) % this.info().target(l) : 0;
  });
  protected readonly prompt = computed(() =>
    this.info().exercise.hold
      ? t(this.phase() === 'down' ? 'Breathe in' : 'Breathe out')
      : this.phase() === 'down'
        ? '↓ ' + t('Down: breathe in')
        : '↑ ' + t('Up: breathe out'),
  );

  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  /** Identifies the set, so that saving it again after a lost answer does not count it twice. */
  private setId = '';
  private wakeLock: Promise<WakeLockSentinel | null> | null = null;

  constructor() {
    // Without the level only the progress bar is missing.
    this.api.level().subscribe({ next: (l) => this.level.set(l), error: () => undefined });
    inject(DestroyRef).onDestroy(() => this.letSleep());
    effect(() => this.field()?.nativeElement.focus());
  }

  protected start(): void {
    this.reps.set(this.info().exercise.hold ? -GET_READY : 0);
    this.setId = crypto.randomUUID();
    this.step.set('set');
    // Nobody touches the phone during a set, so keep its screen on where the browser can.
    this.wakeLock = navigator.wakeLock?.request('screen').catch(() => null) ?? null;
  }

  protected counted(n: number): void {
    this.reps.set(Math.min(this.info().max, n));
  }

  protected finish(): void {
    // Stopped before the time began: there is nothing to save.
    this.step.set(this.reps() < 0 ? 'idle' : 'review');
    this.letSleep();
  }

  protected show(n: number): string {
    return amount(this.info(), n);
  }

  protected correct(direction: 1 | -1): void {
    const by = this.info().exercise.hold ? 5 : 1;
    this.reps.set(Math.min(this.info().max, Math.max(0, this.reps() + by * direction)));
  }

  /** Leaves only a number that a set may have in the field. */
  protected typed(field: HTMLInputElement): void {
    this.reps.set(Math.min(this.info().max, Number(field.value.replace(/\D/g, ''))));
    field.value = `${this.reps() || ''}`;
  }

  protected save(): void {
    if (this.saving() || this.reps() === 0) return;
    const before = this.level()?.level;
    const reps = this.reps();
    this.saving.set(true);
    this.api.addSet(this.exercise(), this.setId, reps).subscribe({
      next: (l) => {
        this.level.set(l);
        this.saving.set(false);
        this.step.set('idle');
        this.toast.add({
          severity: 'success',
          summary: before && l.level > before ? t('Your body reached level {n}!', { n: l.level }) : t('Set saved'),
          detail: `+${this.show(reps)}`,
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
