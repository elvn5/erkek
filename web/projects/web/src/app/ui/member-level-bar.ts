import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TPipe } from '../core/i18n/i18n';
import { MemberLevel } from '../core/member-level.service';

/** The user's own level with the experience towards the next one. */
@Component({
  selector: 'app-member-level',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (member.state(); as m) {
      <span class="row">
        <b class="level">{{ 'Level {n}' | t: { n: m.level } }}</b>
        <span class="muted">{{ '{xp} of {next} XP' | t: { xp: m.xp, next: m.next } }}</span>
      </span>
      <span class="bar" aria-hidden="true"><span [style.width.%]="m.percent"></span></span>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      font-size: 13px;
      white-space: nowrap;
    }
    .level {
      color: var(--tone-quests);
    }
    .bar {
      display: block;
      height: 6px;
      margin-top: 4px;
      border-radius: 9999px;
      background: var(--x-border-strong);
      overflow: hidden;
    }
    .bar > span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: #f5b301;
    }
  `,
})
export class MemberLevelBar {
  protected readonly member = inject(MemberLevel);
}
