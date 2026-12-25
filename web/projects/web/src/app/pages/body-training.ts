import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TPipe } from '../core/i18n/i18n';
import { PageHeader } from '../ui/page-header';
import { PushUpCanvas } from '../ui/push-up-canvas';

/** "Body training", opened from the level page: shows how the push-up is done. */
@Component({
  selector: 'app-body-training',
  imports: [PageHeader, PushUpCanvas, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'Push-up' | t" [subtitle]="'Body training' | t" [back]="true" />
    <app-push-up-canvas />
    <div class="body">
      <p class="muscles">{{ 'Working muscles: chest, triceps, shoulders and core' | t }}</p>
      <h3>{{ 'How to do it' | t }}</h3>
      <ol>
        <li>{{ 'Place your hands slightly wider than your shoulders.' | t }}</li>
        <li>{{ 'Keep your body in one line from head to heels.' | t }}</li>
        <li>{{ 'Lower yourself until your chest almost touches the floor, elbows at about 45° to the body.' | t }}</li>
        <li>{{ 'Push back up until your arms are straight.' | t }}</li>
      </ol>
    </div>
  `,
  styles: `
    .body {
      padding: 20px 16px;
    }
    .muscles {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0 0 24px;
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
    h3 {
      margin: 0;
      font-size: 18px;
    }
    ol {
      margin: 8px 0 0;
      padding-left: 24px;
      line-height: 1.5;
    }
    li {
      padding: 4px 0;
    }
  `,
})
export class BodyTrainingPage {}
