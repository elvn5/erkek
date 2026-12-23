import { Component, computed, input } from '@angular/core';
import { Tooltip } from 'primeng/tooltip';
import { axisTop } from '../format';

export interface BarPoint {
  label: string;
  value: number;
}

/** Columns for one daily series. The exact numbers are also in the table under the charts. */
@Component({
  selector: 'adm-bar-chart',
  imports: [Tooltip],
  template: `
    <figure class="chart" [attr.aria-label]="title()">
      <figcaption>{{ title() }}</figcaption>
      <div class="plot">
        @for (tick of ticks(); track tick) {
          <span class="grid" [style.bottom.%]="(tick / top()) * 100">
            <span class="tick">{{ tick }}</span>
          </span>
        }
        <div class="bars">
          @for (p of points(); track p.label) {
            <span
              class="slot"
              tabindex="0"
              role="img"
              [attr.aria-label]="p.label + ': ' + p.value"
              [pTooltip]="p.value + ' · ' + p.label"
              tooltipPosition="top"
              tooltipEvent="both"
            >
              <span class="bar" [style.height.%]="(p.value / top()) * 100"></span>
            </span>
          }
        </div>
      </div>
      <div class="axis" aria-hidden="true">
        @for (p of points(); track p.label; let last = $last; let i = $index) {
          <span>{{ last || (points().length - 1 - i) % 4 === 0 ? p.label : '' }}</span>
        }
      </div>
    </figure>
  `,
})
export class BarChart {
  readonly title = input.required<string>();
  readonly points = input.required<BarPoint[]>();
  protected readonly top = computed(() => axisTop(Math.max(...this.points().map((p) => p.value), 0)));
  protected readonly ticks = computed(() => [0, this.top() / 2, this.top()]);
}
