import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TPipe } from '../core/i18n/i18n';

/** The blue card attached to a quest: a click opens how to calculate the body mass index and what it means. */
@Component({
  selector: 'app-bmi-card',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="open" aria-haspopup="dialog" (click)="card.showModal()">
      <i class="pi pi-calculator" aria-hidden="true"></i>
      <span>{{ 'How to calculate your body mass index' | t }}</span>
      <i class="pi pi-chevron-right" aria-hidden="true"></i>
    </button>
    <dialog #card closedby="any" [attr.aria-label]="'How to calculate your body mass index' | t">
      <h2>{{ 'How to calculate your body mass index' | t }}</h2>
      <p class="formula">{{ 'BMI = weight, kg ÷ (height, m × height, m)' | t }}</p>
      <ol>
        <li>
          {{
            'Weigh yourself in the morning before you eat and measure your height without shoes. For example, 70 kg and 1.78 m.'
              | t
          }}
        </li>
        <li>{{ 'Multiply your height by itself: 1.78 × 1.78 = 3.17.' | t }}</li>
        <li>{{ 'Divide your weight by the result: 70 ÷ 3.17 = 22.1. This is your BMI.' | t }}</li>
      </ol>
      <dl>
        <dt>{{ 'Below 18.5' | t }}</dt>
        <dd>{{ 'Underweight: time to gain' | t }}</dd>
        <dt>{{ '18.5–24.9' | t }}</dt>
        <dd>{{ 'Normal: gain slowly' | t }}</dd>
        <dt>{{ '25 and above' | t }}</dt>
        <dd>{{ 'Above normal: train without extra calories' | t }}</dd>
      </dl>
      <p>
        {{
          'The index is for adults and does not tell muscle from fat. If you have a chronic illness or your index is far from normal, talk to a doctor first.'
            | t
        }}
      </p>
      <button type="button" class="close" (click)="card.close()">{{ 'Close' | t }}</button>
    </dialog>
  `,
  styles: `
    /* Blue in every theme and accent, dark enough for white text. */
    .open,
    dialog {
      border: 0;
      border-radius: var(--x-radius-card);
      background: #1d4ed8;
      color: #fff;
    }
    .open {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      margin-top: 12px;
      padding: 14px;
      font: inherit;
      font-size: 15px;
      font-weight: 700;
      line-height: 1.3;
      text-align: start;
      cursor: pointer;
    }
    .open:hover {
      background: #1e40af;
    }
    .open span {
      flex: 1;
    }
    .pi-calculator {
      font-size: 22px;
    }
    dialog {
      box-sizing: border-box;
      width: min(440px, calc(100vw - 32px));
      max-height: calc(100dvh - 32px);
      padding: 24px;
      font-size: 15px;
      line-height: 1.45;
    }
    dialog::backdrop {
      background: rgb(0 0 0 / 60%);
    }
    h2 {
      margin: 0;
      font-size: 20px;
      line-height: 1.25;
    }
    .formula {
      margin: 16px 0;
      padding: 12px;
      border-radius: 12px;
      background: rgb(255 255 255 / 15%);
      font-weight: 700;
      text-align: center;
    }
    ol {
      display: grid;
      gap: 8px;
      margin: 0;
      padding-inline-start: 20px;
    }
    dl {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 8px 16px;
      margin: 16px 0;
      padding: 12px 0;
      border-block: 1px solid rgb(255 255 255 / 30%);
    }
    dt {
      font-weight: 700;
    }
    dd {
      margin: 0;
    }
    dialog p:not(.formula) {
      margin: 0;
      font-size: 13px;
    }
    .close {
      text-align: center;
      width: 100%;
      min-height: 40px;
      margin-top: 16px;
      border: 0;
      border-radius: 9999px;
      background: #fff;
      color: #1d4ed8;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .open:focus-visible,
    .close:focus-visible {
      outline: 2px solid #fff;
      outline-offset: -4px;
    }
    .close:focus-visible {
      outline-color: #1d4ed8;
    }
  `,
})
export class BmiCard {}
