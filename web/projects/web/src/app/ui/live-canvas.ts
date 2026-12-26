import { DestroyRef, Directive, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';

export interface CanvasPalette {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  grid: string;
  accent: string;
  font: string;
}

/** Money that comes in, goes out, and what is left. Told apart by colour-blind eyes on every theme. */
export const INCOME = '#0ca678';
export const OUTCOME = '#e8590c';
export const PROFIT = '#2a78d6';

/**
 * A canvas (`#canvas`) as big as its place on the page, sharp on every screen and in the colours of the theme. It draws
 * only while something moves and the canvas is on the screen; call redraw() when what it shows has changed.
 */
@Directive()
export abstract class LiveCanvas {
  protected readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  protected width = 0;
  protected height = 0;
  protected palette!: CanvasPalette;
  protected reducedMotion = false;

  private ctx: CanvasRenderingContext2D | null = null;
  private frame = 0;
  private last = 0;
  private visible = true;

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const canvas = this.canvas().nativeElement;
      this.ctx = canvas.getContext('2d');
      if (!this.ctx) return;
      this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.readPalette();
      const resize = new ResizeObserver(() => this.resize());
      resize.observe(canvas);
      const theme = new MutationObserver(() => {
        this.readPalette();
        this.redraw();
      });
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });
      const seen = new IntersectionObserver(([entry]) => {
        this.visible = entry.isIntersecting;
        this.redraw();
      });
      seen.observe(canvas);
      destroy.onDestroy(() => {
        this.ctx = null;
        cancelAnimationFrame(this.frame);
        resize.disconnect();
        theme.disconnect();
        seen.disconnect();
      });
      this.resize();
    });
  }

  /** Draws a frame, `dt` seconds after the last one. True while something still moves. */
  protected abstract draw(ctx: CanvasRenderingContext2D, dt: number): boolean;

  protected redraw(): void {
    if (!this.ctx || !this.visible || this.frame) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = 0;
      if (!this.ctx || !this.width) return;
      // After a pause the time starts anew.
      const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 0.016;
      this.ctx.clearRect(0, 0, this.width, this.height);
      const moving = this.draw(this.ctx, dt);
      this.last = moving ? now : 0;
      if (moving) this.redraw();
    });
  }

  /** Where the pointer is on the canvas. */
  protected point(e: MouseEvent): { x: number; y: number } {
    const box = this.canvas().nativeElement.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  /** Brings `value` closer to `target`: smoothly, or at once for those who do not want motion. */
  protected ease(value: number, target: number, dt: number, scale = Math.abs(target)): number {
    const next = value + (target - value) * (1 - Math.exp(-dt * 11));
    return this.reducedMotion || Math.abs(target - next) <= Math.max(scale, 1e-9) * 0.001 ? target : next;
  }

  protected text(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    o: { color?: string; size?: number; bold?: boolean; align?: CanvasTextAlign } = {},
  ): void {
    ctx.font = `${o.bold ? 700 : 400} ${o.size ?? 12}px ${this.palette.font}`;
    ctx.fillStyle = o.color ?? this.palette.muted;
    ctx.textAlign = o.align ?? 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  /** A box of lines beside a point, kept inside the canvas. A colour puts a mark before its line. */
  protected tooltip(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    title: string,
    lines: { color?: string; label: string; value: string }[],
  ): void {
    const { palette } = this;
    ctx.font = `700 12px ${palette.font}`;
    let inner = ctx.measureText(title).width;
    for (const l of lines) inner = Math.max(inner, ctx.measureText(`${l.label}  ${l.value}`).width + 16);
    const w = Math.min(inner + 24, this.width);
    const h = 28 + lines.length * 18 + 4;
    const left = Math.max(0, Math.min(x + 14 + w > this.width ? x - 14 - w : x + 14, this.width - w));
    const top = Math.max(2, Math.min(y - h / 2, this.height - h - 2));
    ctx.save();
    ctx.shadowColor = 'rgb(0 0 0 / 0.25)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = palette.bg;
    ctx.beginPath();
    ctx.roundRect(left, top, w, h, 10);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    this.text(ctx, title, left + 12, top + 16, { color: palette.text, bold: true });
    lines.forEach((l, i) => {
      const ly = top + 36 + i * 18;
      if (l.color) {
        ctx.fillStyle = l.color;
        ctx.beginPath();
        ctx.arc(left + 16, ly, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      this.text(ctx, l.label, left + 12 + (l.color ? 14 : 0), ly);
      this.text(ctx, l.value, left + w - 12, ly, { color: palette.text, bold: true, align: 'right' });
    });
  }

  private resize(): void {
    const canvas = this.canvas().nativeElement;
    if (!this.ctx || !canvas.clientWidth) return;
    const dpr = window.devicePixelRatio || 1;
    this.width = canvas.clientWidth;
    this.height = canvas.clientHeight;
    canvas.width = Math.round(this.width * dpr);
    canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.redraw();
  }

  private readPalette(): void {
    const css = getComputedStyle(document.documentElement);
    const v = (name: string) => css.getPropertyValue(name).trim();
    this.palette = {
      bg: v('--x-bg'),
      surface: v('--x-surface'),
      text: v('--x-text'),
      muted: v('--x-muted'),
      border: v('--x-border-strong'),
      grid: v('--x-border'),
      accent: v('--x-accent'),
      font: getComputedStyle(document.body).fontFamily,
    };
  }
}
