import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CurrentQuest } from '@erkek/shared';
import { TPipe } from '../core/i18n/i18n';

/** The current quest at the top of the section it belongs to. */
@Component({
  selector: 'app-section-quest',
  imports: [RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let q = quest();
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
  `,
  styles: `
    :host {
      display: block;
    }
    h3 {
      margin: 0;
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
    .bar > div {
      height: 100%;
      border-radius: inherit;
      background: #f5b301;
    }
  `,
})
export class SectionQuest {
  readonly quest = input.required<CurrentQuest>();
}
