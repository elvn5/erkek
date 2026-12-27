import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { Plan, costsAt, forecast, niceStep } from '../core/business';
import { money, shortMoney } from '../core/format';
import { TPipe, lang, t } from '../core/i18n/i18n';
import { INCOME, LiveCanvas, OUTCOME } from './live-canvas';

const LEFT = 62;
const RIGHT = 14;
const TOP = 30;
const BOTTOM = 34;

/** Revenue and costs against the sales of a month. Dragging changes the sales; the gap between the lines is the profit. */
@Component({
  selector: 'app-break-even-chart',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas
      #canvas
      role="slider"
      tabindex="0"
      aria-valuemin="0"
      [attr.aria-valuemax]="scale()"
      [attr.aria-valuenow]="plan().sales"
      [attr.aria-label]="'Sales a month' | t"
      (pointerdown)="down($event)"
      (pointermove)="drag($event)"
      (pointerup)="release()"
      (pointercancel)="release()"
      (keydown)="key($event)"
    ></canvas>
  `,
  styles: `
    canvas {
      display: block;
      width: 100%;
      height: 280px;
      cursor: ew-resize;
      touch-action: pan-y;
      border-radius: 12px;
    }
    canvas:focus-visible {
      outline: 2px solid var(--x-accent);
    }
  `,
})
export class BreakEvenChart extends LiveCanvas {
  readonly plan = input.required<Plan>();
  readonly salesChange = output<number>();

  /** The sales at the right edge. They stand still under the finger. */
  protected readonly scale = signal(10);
  private dragging = false;
  /** What is drawn follows the plan smoothly. */
  private shown: Plan | null = null;
  private shownScale = 0;
  private pulse = 0;

  constructor() {
    super();
    effect(() => {
      this.fit(this.plan());
      lang();
      this.redraw();
    });
  }

  protected down(e: PointerEvent): void {
    this.dragging = true;
    this.canvas().nativeElement.setPointerCapture(e.pointerId);
    this.drag(e);
  }

  protected drag(e: PointerEvent): void {
    if (!this.dragging) return;
    const share = (this.point(e).x - LEFT) / (this.width - LEFT - RIGHT);
    this.set(share * this.scale());
  }

  protected release(): void {
    this.dragging = false;
    this.fit(this.plan());
    this.redraw();
  }

  protected key(e: KeyboardEvent): void {
    const step = niceStep(this.scale(), 50);
    const by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[e.key];
    if (!by) return;
    e.preventDefault();
    this.set(this.plan().sales + by);
  }

  private set(sales: number): void {
    const next = Math.round(Math.min(Math.max(sales, 0), this.scale()));
    if (next !== this.plan().sales) this.salesChange.emit(next);
  }

  private fit(plan: Plan): void {
    if (this.dragging) return;
    const most = Math.max(plan.sales, Math.min(forecast(plan).breakEven ?? 0, 1_000_000), 5) * 1.6;
    const step = niceStep(most, 5);
    this.scale.set(Math.min(Math.ceil(most / step) * step, 1_000_000));
  }

  protected draw(ctx: CanvasRenderingContext2D, dt: number): boolean {
    const { palette, width, height } = this;
    const target = this.plan();
    this.shown ??= { ...target };
    const p = this.shown;
    let moving = false;
    for (const key of Object.keys(p) as (keyof Plan)[]) {
      p[key] = this.dragging && key === 'sales' ? target[key] : this.ease(p[key], target[key], dt);
      moving ||= p[key] !== target[key];
    }
    this.shownScale = this.ease(this.shownScale || this.scale(), this.scale(), dt);
    moving ||= this.shownScale !== this.scale();

    const max = this.shownScale;
    const top = Math.max(p.price * max, costsAt(p, max), 1) * 1.05;
    const x = (sales: number) => LEFT + (sales / max) * (width - LEFT - RIGHT);
    const y = (sum: number) => height - BOTTOM - (sum / top) * (height - TOP - BOTTOM);

    // The grid.
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.grid;
    const stepY = niceStep(top, 6);
    for (let v = 0; v <= top; v += stepY) {
      ctx.beginPath();
      ctx.moveTo(LEFT, y(v));
      ctx.lineTo(width - RIGHT, y(v));
      ctx.stroke();
      this.text(ctx, shortMoney(v), LEFT - 8, y(v), { align: 'right', size: 11 });
    }
    const stepX = niceStep(max, width < 420 ? 4 : 6);
    for (let v = 0; v <= max * 1.001; v += stepX) {
      const last = x(v) > width - RIGHT - 24;
      this.text(ctx, shortMoney(v), last ? width : x(v), height - BOTTOM + 14, {
        align: last ? 'right' : 'center',
        size: 11,
      });
    }

    // Between the lines: the loss before they cross, the profit after. Under the drawn lines, not the rounded number.
    const margin = p.price - p.unitCost - p.customerCost;
    const cross = margin > 0 ? p.fixedCosts / margin : Infinity;
    const gap = (from: number, to: number, color: string) => {
      if (to <= from) return;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.14;
      ctx.beginPath();
      ctx.moveTo(x(from), y(p.price * from));
      ctx.lineTo(x(to), y(p.price * to));
      ctx.lineTo(x(to), y(costsAt(p, to)));
      ctx.lineTo(x(from), y(costsAt(p, from)));
      ctx.fill();
      ctx.globalAlpha = 1;
    };
    gap(0, Math.min(cross, max), OUTCOME);
    gap(Math.min(cross, max), max, INCOME);

    const line = (at: (sales: number) => number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x(0), y(at(0)));
      ctx.lineTo(x(max), y(at(max)));
      ctx.stroke();
    };
    line((s) => costsAt(p, s), OUTCOME);
    line((s) => p.price * s, INCOME);

    // The legend.
    let left = LEFT;
    for (const [label, color] of [
      [t('Revenue'), INCOME],
      [t('Costs'), OUTCOME],
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(left + 4, 12, 4, 0, Math.PI * 2);
      ctx.fill();
      this.text(ctx, label, left + 13, 12);
      left += 13 + ctx.measureText(label).width + 18;
    }

    if (cross <= max) {
      // A ring that breathes at the point where nothing is lost.
      this.pulse = (this.pulse + dt / 2) % 1;
      if (!this.reducedMotion) {
        ctx.strokeStyle = palette.text;
        ctx.globalAlpha = 0.5 * (1 - this.pulse);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x(cross), y(p.price * cross), 5 + this.pulse * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        moving = true;
      }
      this.dot(ctx, x(cross), y(p.price * cross), palette.text, 5);
      this.text(ctx, t('Break-even: {n}', { n: money(Math.ceil(cross - 1e-9)) }), width - RIGHT, 12, {
        align: 'right',
        color: palette.text,
        bold: true,
      });
    }

    // The plan itself, with the handle to drag.
    const [px, revenue, costs] = [x(p.sales), p.price * p.sales, costsAt(p, p.sales)];
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(px, TOP);
    ctx.lineTo(px, height - BOTTOM);
    ctx.stroke();
    ctx.setLineDash([]);
    this.dot(ctx, px, y(revenue), INCOME, 6);
    this.dot(ctx, px, y(costs), OUTCOME, 6);
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.roundRect(px - 13, height - BOTTOM - 9, 26, 18, 9);
    ctx.fill();
    ctx.strokeStyle = palette.bg;
    ctx.lineWidth = 1.5;
    for (const dx of [-4, 0, 4]) {
      ctx.beginPath();
      ctx.moveTo(px + dx, height - BOTTOM - 4);
      ctx.lineTo(px + dx, height - BOTTOM + 4);
      ctx.stroke();
    }
    this.text(ctx, t('Sales a month'), width - RIGHT, height - 6, { align: 'right', size: 11 });
    if (this.dragging) {
      this.tooltip(ctx, px, (y(revenue) + y(costs)) / 2, t('Sales a month: {n}', { n: money(target.sales) }), [
        { color: INCOME, label: t('Revenue'), value: money(revenue) },
        { color: OUTCOME, label: t('Costs'), value: money(costs) },
        { label: t('Profit'), value: money(revenue - costs) },
      ]);
    }
    return moving;
  }

  private dot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, r: number): void {
    ctx.fillStyle = color;
    ctx.strokeStyle = this.palette.surface;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
