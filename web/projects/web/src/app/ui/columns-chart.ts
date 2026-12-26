import { ChangeDetectionStrategy, Component, effect, input, output } from '@angular/core';
import { niceStep } from '../core/business';
import { money, shortMoney } from '../core/format';
import { lang } from '../core/i18n/i18n';
import { INCOME, LiveCanvas, OUTCOME, PROFIT } from './live-canvas';

export interface Column {
  /** Under the axis. */
  label: string;
  /** Over the values of the pointed column. */
  title: string;
  /** Drawn up from zero. */
  up: number;
  /** Drawn down from zero. */
  down: number;
  /** A point of the line. */
  line?: number;
}

const LEFT = 62;
const RIGHT = 10;
const TOP = 14;
const BOTTOM = 26;

/** Columns up and down from zero, with a line over them. The pointed column tells its values; a click picks it. */
@Component({
  selector: 'app-columns-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas
      #canvas
      role="img"
      [attr.aria-label]="label()"
      (pointermove)="hover($event)"
      (pointerdown)="hover($event)"
      (pointerleave)="leave()"
      (click)="pick($event)"
    ></canvas>
  `,
  styles: `
    canvas {
      display: block;
      width: 100%;
      height: 240px;
      touch-action: pan-y;
    }
  `,
})
export class ColumnsChart extends LiveCanvas {
  readonly columns = input.required<Column[]>();
  readonly label = input.required<string>();
  /** What the parts of a column are called. A part without a name is left out of the box with the values. */
  readonly names = input.required<{ up?: string; down?: string; line?: string }>();
  /** A column to mark with a flag, and what the flag says. */
  readonly flag = input<{ at: number; text: string } | null>(null);
  readonly picked = output<number>();

  private shown: { up: number; down: number; line: number }[] = [];
  private bounds: [low: number, high: number] | null = null;
  private pointed: number | null = null;

  constructor() {
    super();
    effect(() => {
      this.columns();
      this.names();
      this.flag();
      lang();
      this.redraw();
    });
  }

  protected hover(e: PointerEvent): void {
    const at = this.at(e);
    if (at === this.pointed) return;
    this.pointed = at;
    this.redraw();
  }

  protected leave(): void {
    this.pointed = null;
    this.redraw();
  }

  protected pick(e: MouseEvent): void {
    const at = this.at(e);
    if (at !== null) this.picked.emit(at);
  }

  private at(e: MouseEvent): number | null {
    const count = this.columns().length;
    const i = Math.floor(((this.point(e).x - LEFT) / (this.width - LEFT - RIGHT)) * count);
    return i >= 0 && i < count ? i : null;
  }

  protected draw(ctx: CanvasRenderingContext2D, dt: number): boolean {
    const { palette, width, height } = this;
    const columns = this.columns();
    // Other columns grow from zero.
    if (this.shown.length !== columns.length) this.shown = columns.map(() => ({ up: 0, down: 0, line: 0 }));
    const high = Math.max(1, ...columns.map((c) => Math.max(c.up, c.line ?? 0)));
    const low = Math.min(0, ...columns.map((c) => Math.min(-c.down, c.line ?? 0)));
    const span = high - low;
    const pad = low < 0 ? span * 0.06 : 0;
    this.bounds ??= [low - pad, high + span * 0.06];
    let moving = false;
    const follow = (value: number, target: number) => {
      const next = this.ease(value, target, dt, span);
      moving ||= next !== target;
      return next;
    };
    this.bounds = [follow(this.bounds[0], low - pad), follow(this.bounds[1], high + span * 0.06)];
    this.shown.forEach((s, i) => {
      s.up = follow(s.up, columns[i].up);
      s.down = follow(s.down, columns[i].down);
      s.line = follow(s.line, columns[i].line ?? 0);
    });

    const [min, max] = this.bounds;
    const y = (v: number) => height - BOTTOM - ((v - min) / (max - min)) * (height - TOP - BOTTOM);
    const slot = (width - LEFT - RIGHT) / columns.length;
    const x = (i: number) => LEFT + slot * (i + 0.5);

    if (this.pointed !== null && this.pointed < columns.length) {
      ctx.fillStyle = palette.grid;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.roundRect(LEFT + slot * this.pointed, TOP, slot, height - TOP - BOTTOM, 6);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    const step = niceStep(max - min, 6);
    for (let v = Math.ceil(min / step) * step; v <= max; v += step) {
      const zero = Math.abs(v) < step / 2;
      ctx.strokeStyle = zero ? palette.border : palette.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(LEFT, y(v));
      ctx.lineTo(width - RIGHT, y(v));
      ctx.stroke();
      this.text(ctx, shortMoney(zero ? 0 : v), LEFT - 8, y(v), { align: 'right', size: 11 });
    }

    const w = Math.max(2, Math.min(slot - 3, 24));
    const column = (i: number, v: number, color: string) => {
      const h = Math.abs(y(v) - y(0));
      if (h < 0.5) return;
      const r = Math.min(4, w / 2, h);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x(i) - w / 2, Math.min(y(v), y(0)), w, h, v > 0 ? [r, r, 0, 0] : [0, 0, r, r]);
      ctx.fill();
    };
    this.shown.forEach((s, i) => {
      column(i, s.up, INCOME);
      column(i, -s.down, OUTCOME);
    });

    if (this.names().line) {
      const path = () => {
        ctx.beginPath();
        this.shown.forEach((s, i) => ctx.lineTo(x(i), y(s.line)));
      };
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      // An edge of the surface keeps the line apart from the columns.
      ctx.strokeStyle = palette.surface;
      ctx.lineWidth = 6;
      path();
      ctx.stroke();
      ctx.strokeStyle = PROFIT;
      ctx.lineWidth = 2.5;
      path();
      ctx.stroke();
      if (this.pointed !== null && this.shown[this.pointed]) {
        ctx.fillStyle = PROFIT;
        ctx.strokeStyle = palette.surface;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x(this.pointed), y(this.shown[this.pointed].line), 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // As many labels as fit.
    ctx.font = `400 11px ${palette.font}`;
    const widest = Math.max(...columns.map((c) => ctx.measureText(c.label).width));
    const every = Math.ceil((widest + 10) / slot);
    columns.forEach((c, i) => {
      if ((columns.length - 1 - i) % every) return;
      const half = ctx.measureText(c.label).width / 2;
      this.text(ctx, c.label, Math.min(x(i), width - half), height - 10, { align: 'center', size: 11 });
    });

    const flag = this.flag();
    if (flag && flag.at < columns.length) {
      const fx = x(flag.at);
      ctx.strokeStyle = palette.text;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(fx, TOP + 18);
      ctx.lineTo(fx, y(0));
      ctx.stroke();
      ctx.font = `700 12px ${palette.font}`;
      const fw = ctx.measureText(flag.text).width + 20;
      const left = Math.max(LEFT, Math.min(fx - fw / 2, width - RIGHT - fw));
      ctx.fillStyle = palette.text;
      ctx.beginPath();
      ctx.roundRect(left, TOP - 4, fw, 24, 12);
      ctx.fill();
      this.text(ctx, flag.text, left + fw / 2, TOP + 8, { align: 'center', bold: true, color: palette.bg });
    }

    if (this.pointed !== null && columns[this.pointed]) {
      const c = columns[this.pointed];
      const n = this.names();
      const lines: { color?: string; label: string; value: string }[] = [];
      if (n.up) lines.push({ color: INCOME, label: n.up, value: money(c.up) });
      if (n.down) lines.push({ color: OUTCOME, label: n.down, value: money(c.down) });
      if (n.line) lines.push({ color: PROFIT, label: n.line, value: money(c.line ?? 0) });
      // Columns without names are one value, up or down.
      if (!lines.length) {
        lines.push({ color: c.up ? INCOME : OUTCOME, label: this.label(), value: money(c.up - c.down) });
      }
      this.tooltip(ctx, x(this.pointed), height / 2 - 10, c.title, lines);
    }
    return moving;
  }
}
