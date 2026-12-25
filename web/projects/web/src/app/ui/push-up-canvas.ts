import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { TPipe, t } from '../core/i18n/i18n';
import { Point, pushUpAt, pushUpPose } from './push-up';

const SKIN = '#d9986a';
const SKIN_FAR = '#a86f49';
const HAIR = '#3a2a20';
const SHORTS_FAR = '#0f5f94';
const WORK = '244, 33, 46';
/** What the canvas shows, in centimetres: from behind the feet to past the head, and the height above the floor. */
const LEFT = -22;
const SPAN = 212;
const ABOVE = 104;
const BELOW = 16;

/** A man doing push-ups, seen from the side. The working muscles redden as he goes down. */
@Component({
  selector: 'app-push-up-canvas',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas role="img" [attr.aria-label]="'Animation: how to do a push-up' | t"></canvas>`,
  styles: `
    :host {
      display: block;
      border-bottom: 1px solid var(--x-border);
      background: var(--x-surface);
    }
    canvas {
      display: block;
      width: 100%;
      /* SPAN / (ABOVE + BELOW) */
      aspect-ratio: 212 / 120;
    }
  `,
})
export class PushUpCanvas {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private ctx!: CanvasRenderingContext2D;
  /** Pixels in a centimetre. */
  private scale = 0;
  private colors = { text: '', muted: '', line: '', accent: '', font: '' };

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const ctx = this.canvas().nativeElement.getContext('2d');
      if (!ctx) return;
      this.ctx = ctx;
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const start = performance.now();
      let frame = 0;
      // Without motion: the bottom of the push-up, the position that says most.
      const draw = (now: number) => this.draw(still ? 2 : (now - start) / 1000);

      const resize = new ResizeObserver(() => {
        this.layout();
        draw(performance.now());
      });
      resize.observe(this.host.nativeElement);
      const theme = new MutationObserver(() => {
        this.readColors();
        draw(performance.now());
      });
      theme.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'data-accent', 'lang'],
      });
      this.readColors();
      this.layout();
      const tick = (now: number) => {
        draw(now);
        if (!still) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      destroy.onDestroy(() => {
        cancelAnimationFrame(frame);
        resize.disconnect();
        theme.disconnect();
      });
    });
  }

  private layout(): void {
    const canvas = this.canvas().nativeElement;
    const width = this.host.nativeElement.clientWidth;
    const dpr = window.devicePixelRatio || 1;
    this.scale = width / SPAN;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(this.scale * (ABOVE + BELOW) * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private readColors(): void {
    const css = getComputedStyle(document.documentElement);
    const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    this.colors = {
      text: v('--x-text', '#0f1419'),
      muted: v('--x-muted', '#536471'),
      line: v('--x-border-strong', '#cfd9de'),
      accent: v('--x-accent', '#1d9bf0'),
      font: v('--x-font', 'system-ui, sans-serif'),
    };
  }

  private draw(seconds: number): void {
    const { ctx, colors } = this;
    const { depth, phase } = pushUpAt(seconds);
    const { ankle, knee, hip, shoulder, elbow, wrist, head } = pushUpPose(depth);
    const width = SPAN * this.scale;
    ctx.clearRect(0, 0, width, (ABOVE + BELOW) * this.scale);

    // The floor and the shadow, darker as the body comes closer.
    this.line(
      [
        { x: LEFT, y: 0 },
        { x: LEFT + SPAN, y: 0 },
      ],
      1,
      colors.line,
    );
    ctx.fillStyle = colors.muted;
    ctx.globalAlpha = 0.12 + 0.16 * depth;
    this.ellipse({ x: 82, y: -5 }, 88, 4);
    ctx.globalAlpha = 1;

    // The straight line the body keeps.
    ctx.setLineDash([5 * this.scale, 4 * this.scale]);
    const up = 21;
    this.line(
      [
        { x: ankle.x, y: ankle.y + up },
        { x: head.x, y: head.y + up },
      ],
      0.8,
      colors.accent,
    );
    ctx.setLineDash([]);

    const mix = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    const move = (p: Point, x: number, y: number): Point => ({ x: p.x + x, y: p.y + y });
    const thigh = mix(knee, hip, 0.35);
    const waist = mix(hip, shoulder, 0.16);
    const chest = mix(hip, shoulder, 0.85);

    // The far side of the body, a little ahead and darker.
    const far = (p: Point): Point => move(p, 5, 1.5);
    this.taper(far(shoulder), 5.5, far(elbow), 4.2, SKIN_FAR);
    this.taper(far(elbow), 4.2, far(wrist), 3, SKIN_FAR);
    this.line([far(wrist), move(wrist, 14, -1)], 5, SKIN_FAR);
    this.taper(far(ankle), 3.6, far(knee), 5.5, SKIN_FAR);
    this.taper(far(thigh), 7.5, far(hip), 9, SHORTS_FAR);

    // Legs, shoes, trunk, neck, shorts.
    this.taper(ankle, 4, knee, 6, SKIN);
    this.taper(knee, 6, hip, 8.5, SKIN);
    this.taper(move(ankle, -3, 1), 4.2, move(ankle, 3, -7), 3, colors.text);
    this.taper(shoulder, 8.5, head, 4.5, SKIN);
    this.taper(hip, 8.5, chest, 12, SKIN);
    // The working chest and core redden, within the outline of the trunk.
    const effort = 0.25 + 0.6 * depth;
    ctx.save();
    this.taperPath(hip, 8.5, chest, 12);
    ctx.clip();
    this.glow(move(chest, 0, -7), 17, effort);
    this.glow(move(mix(hip, shoulder, 0.42), 0, -7), 14, effort * 0.6);
    ctx.restore();
    this.taper(thigh, 8, hip, 9.5, colors.accent);
    this.taper(hip, 9.5, waist, 9.8, colors.accent);

    // The head looks at the floor: hair on the back of it, the nose below.
    ctx.fillStyle = SKIN;
    this.ellipse(move(head, 4, -10), 2.4, 2.4);
    ctx.fillStyle = HAIR;
    this.ellipse(move(head, 1.5, 1.8), 10.8, 10.8);
    ctx.fillStyle = SKIN;
    this.ellipse(move(head, 0.5, -1.8), 9.4, 9.4);
    ctx.fillStyle = SKIN_FAR;
    this.ellipse(move(head, -1, 0), 1.8, 2.4);

    // The near arm on top, with its triceps and shoulder.
    this.taper(shoulder, 7, elbow, 5, SKIN);
    this.taper(elbow, 5, wrist, 3.4, SKIN);
    this.line([wrist, move(wrist, 10, -1.2)], 5.4, SKIN);
    this.taper(mix(shoulder, elbow, 0.25), 3.4, mix(shoulder, elbow, 0.85), 2.4, `rgb(${WORK})`, effort);
    this.glow(shoulder, 7, effort);

    ctx.fillStyle = colors.text;
    ctx.font = `800 ${Math.max(16, Math.min(24, width / 22))}px ${colors.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(phase === 'down' ? '↓ ' + t('Down: breathe in') : '↑ ' + t('Up: breathe out'), width / 2, 16);
  }

  // ---- drawing in centimetres ----

  private x = (x: number) => (x - LEFT) * this.scale;
  private y = (y: number) => (ABOVE - y) * this.scale;

  private line(points: Point[], width: number, color: string): void {
    const { ctx } = this;
    ctx.beginPath();
    for (const p of points) ctx.lineTo(this.x(p.x), this.y(p.y));
    ctx.lineWidth = width * this.scale;
    ctx.lineCap = 'round';
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  private ellipse(c: Point, rx: number, ry: number): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.ellipse(this.x(c.x), this.y(c.y), rx * this.scale, ry * this.scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A limb that grows from radius `ra` at `a` to `rb` at `b`. */
  private taper(a: Point, ra: number, b: Point, rb: number, color: string, alpha = 1): void {
    const { ctx } = this;
    this.taperPath(a, ra, b, rb);
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** Its outline: round ends joined by their common tangents. */
  private taperPath(a: Point, ra: number, b: Point, rb: number): void {
    const { ctx } = this;
    // The canvas has y down, hence the mirrored angle.
    const angle = Math.atan2(a.y - b.y, b.x - a.x);
    const side = Math.acos((ra - rb) / Math.hypot(b.x - a.x, b.y - a.y));
    ctx.beginPath();
    ctx.arc(this.x(a.x), this.y(a.y), ra * this.scale, angle + side, angle - side + Math.PI * 2);
    ctx.arc(this.x(b.x), this.y(b.y), rb * this.scale, angle - side, angle + side);
    ctx.closePath();
  }

  private glow(c: Point, radius: number, alpha: number): void {
    const { ctx } = this;
    const x = this.x(c.x);
    const y = this.y(c.y);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius * this.scale);
    gradient.addColorStop(0, `rgba(${WORK}, ${alpha})`);
    gradient.addColorStop(1, `rgba(${WORK}, 0)`);
    ctx.fillStyle = gradient;
    this.ellipse(c, radius, radius);
  }
}
