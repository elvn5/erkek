import { ChangeDetectionStrategy, Component, effect, input, output } from '@angular/core';
import { Niche } from '@erkek/shared';
import { forecast } from '../core/business';
import { shortMoney } from '../core/format';
import { TPipe, lang, t } from '../core/i18n/i18n';
import { INCOME, LiveCanvas, OUTCOME } from './live-canvas';

interface Bubble {
  niche: Niche;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** The share of the start that the stake covers, as drawn. */
  covered: number;
  profitable: boolean;
}

interface Coin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  /** The niche it falls into. */
  to: string;
}

const GOLD = '#f5b301';
const GOLD_LIGHT = '#ffd75e';
const GOLD_DARK = '#c98a00';
const INK = '#3d2b00';
/** A pointer that moved less than this has clicked. */
const CLICK = 6;

/**
 * The niches as bubbles that push each other about: the bigger the stake, the bigger the gold bubble, and a niche without
 * a stake is empty. The ring shows how much of the start is covered, green for a plan with a profit and orange without.
 * A click picks a niche, dragging throws it, and a raised stake rains coins into it.
 */
@Component({
  selector: 'app-bet-field',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas
      #canvas
      role="img"
      [attr.aria-label]="'Your bets' | t"
      (pointerdown)="down($event)"
      (pointermove)="move($event)"
      (pointerup)="up($event)"
      (pointercancel)="held = null"
    ></canvas>
  `,
  styles: `
    canvas {
      display: block;
      width: 100%;
      height: 320px;
      cursor: grab;
      touch-action: pan-y;
      border-radius: 12px;
      background: radial-gradient(circle at 50% 40%, var(--x-hover-strong), transparent 75%);
    }
    canvas:active {
      cursor: grabbing;
    }
  `,
})
export class BetField extends LiveCanvas {
  readonly niches = input.required<Niche[]>();
  readonly selected = input<string | null>(null);
  readonly picked = output<string>();

  protected held: { bubble: Bubble; x: number; y: number; far: boolean } | null = null;
  private bubbles: Bubble[] = [];
  private coins: Coin[] = [];
  private known = false;
  private time = 0;

  constructor() {
    super();
    effect(() => {
      this.sync(this.niches());
      this.selected();
      lang();
      this.redraw();
    });
  }

  private sync(niches: Niche[]): void {
    const before = new Map(this.bubbles.map((b) => [b.niche.id, b]));
    this.bubbles = niches.map((niche, i) => {
      const old = before.get(niche.id);
      const profitable = forecast(niche).profit > 0;
      if (this.known && niche.stake > (old?.niche.stake ?? 0)) this.rain(niche.id);
      if (old) return Object.assign(old, { niche, profitable });
      // A new one drops in from above; the first ones lie around the middle.
      const angle = i * 2.4;
      const x = this.width / 2 + Math.cos(angle) * 90;
      const y = this.known ? -40 : this.height / 2 + Math.sin(angle) * 70;
      return { niche, x, y, vx: 0, vy: 0, r: 0, covered: 0, profitable };
    });
  }

  private rain(to: string): void {
    if (this.reducedMotion || !this.width) return;
    for (let i = 0; i < 16; i++) {
      this.coins.push({
        x: Math.random() * this.width,
        y: -10 - Math.random() * 160,
        vx: 0,
        vy: 60 + Math.random() * 80,
        spin: Math.random() * 6,
        to,
      });
    }
  }

  protected down(e: PointerEvent): void {
    const p = this.point(e);
    const bubble = this.bubbles.find((b) => Math.hypot(b.x - p.x, b.y - p.y) <= b.r + 4);
    if (!bubble) return;
    this.canvas().nativeElement.setPointerCapture(e.pointerId);
    this.held = { bubble, ...p, far: false };
    this.redraw();
  }

  protected move(e: PointerEvent): void {
    if (!this.held) return;
    const p = this.point(e);
    const { bubble } = this.held;
    if (Math.hypot(p.x - this.held.x, p.y - this.held.y) > CLICK) this.held.far = true;
    if (!this.held.far) return;
    // Thrown with the speed of the hand.
    bubble.vx = (p.x - bubble.x) * 12;
    bubble.vy = (p.y - bubble.y) * 12;
    bubble.x = p.x;
    bubble.y = p.y;
    this.redraw();
  }

  protected up(e: PointerEvent): void {
    if (this.held && !this.held.far && e.button === 0) this.picked.emit(this.held.bubble.niche.id);
    this.held = null;
    this.redraw();
  }

  protected draw(ctx: CanvasRenderingContext2D, dt: number): boolean {
    this.time += dt;
    if (!this.known) {
      this.known = true;
      // Made before the canvas had its size.
      this.bubbles.forEach((b, i) => {
        b.x = this.width / 2 + Math.cos(i * 2.4) * 90;
        b.y = this.height / 2 + Math.sin(i * 2.4) * 70;
      });
    }
    this.measure(dt);
    // Without motion they are simply put where they come to rest.
    for (let i = this.reducedMotion ? 240 : 1; i > 0; i--) this.push(this.reducedMotion ? 0.016 : dt);
    for (const b of this.bubbles) this.bubble(ctx, b);
    this.fall(ctx, dt);
    return !this.reducedMotion && this.bubbles.length > 0;
  }

  /** Areas follow the stakes, and all of them together fill a part of the field. */
  private measure(dt: number): void {
    const all = this.bubbles.reduce((sum, b) => sum + b.niche.stake, 0);
    const least = Math.max(20, Math.min(34, this.width / 14));
    const most = Math.min(this.width, this.height) * 0.36;
    const empty = this.bubbles.filter((b) => !b.niche.stake).length;
    const room = Math.max(this.width * this.height * 0.36 - empty * Math.PI * least ** 2, 0);
    for (const b of this.bubbles) {
      const share = all ? b.niche.stake / all : 0;
      const r = Math.min(most, Math.max(least, Math.sqrt((room * share) / Math.PI)));
      b.r = this.ease(b.r, r, dt);
      const covered = b.niche.startup ? Math.min(b.niche.stake / b.niche.startup, 1) : b.niche.stake ? 1 : 0;
      b.covered = this.ease(b.covered, covered, dt, 1);
    }
  }

  private push(dt: number): void {
    const [cx, cy] = [this.width / 2, this.height / 2];
    for (const b of this.bubbles) {
      if (this.held?.bubble === b && this.held.far) continue;
      const sway = this.reducedMotion ? 0 : 7;
      b.vx += ((cx - b.x) * 1.6 + Math.sin(this.time * 0.9 + b.r) * sway) * dt;
      b.vy += ((cy - b.y) * 2.6 + Math.cos(this.time * 0.7 + b.r) * sway) * dt;
      const slow = Math.exp(-dt * 1.8);
      b.vx *= slow;
      b.vy *= slow;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    for (let i = 0; i < this.bubbles.length; i++) {
      for (let j = i + 1; j < this.bubbles.length; j++) {
        const [a, b] = [this.bubbles[i], this.bubbles[j]];
        const [dx, dy] = [b.x - a.x || 0.01, b.y - a.y];
        const distance = Math.hypot(dx, dy);
        const overlap = a.r + b.r + 8 - distance;
        if (overlap <= 0) continue;
        const [nx, ny] = [dx / distance, dy / distance];
        const share = b.r ** 2 / (a.r ** 2 + b.r ** 2 || 1);
        a.x -= nx * overlap * share;
        a.y -= ny * overlap * share;
        b.x += nx * overlap * (1 - share);
        b.y += ny * overlap * (1 - share);
        const hit = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (hit >= 0) continue;
        a.vx += nx * hit * share * 1.5;
        a.vy += ny * hit * share * 1.5;
        b.vx -= nx * hit * (1 - share) * 1.5;
        b.vy -= ny * hit * (1 - share) * 1.5;
      }
    }
    for (const b of this.bubbles) {
      const m = b.r + 6;
      const [x, y] = [Math.min(Math.max(b.x, m), this.width - m), Math.min(b.y, this.height - m)];
      if (x !== b.x) b.vx *= -0.5;
      if (y !== b.y) b.vy *= -0.5;
      b.x = x;
      // The top is open for those that drop in.
      b.y = y < m && b.vy < 0 ? m : y;
    }
  }

  private bubble(ctx: CanvasRenderingContext2D, b: Bubble): void {
    const { palette } = this;
    const { niche, x, y, r } = b;
    const inner = Math.max(r - 5, 1);
    ctx.save();
    if (niche.id === this.selected()) {
      ctx.shadowColor = palette.accent;
      ctx.shadowBlur = 26;
    }
    if (niche.stake) {
      const gold = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      gold.addColorStop(0, GOLD_LIGHT);
      gold.addColorStop(0.6, GOLD);
      gold.addColorStop(1, GOLD_DARK);
      ctx.fillStyle = gold;
    } else ctx.fillStyle = palette.surface;
    ctx.beginPath();
    ctx.arc(x, y, inner, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 4;
    ctx.strokeStyle = palette.border;
    if (!niche.stake) ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (b.covered > 0) {
      ctx.strokeStyle = b.profitable ? INCOME : OUTCOME;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * b.covered);
      ctx.stroke();
    }

    if (r < 18) return;
    const size = Math.max(10, Math.min(16, r / 3.6));
    const color = niche.stake ? INK : palette.text;
    ctx.font = `700 ${size}px ${palette.font}`;
    this.text(ctx, fit(ctx, niche.name, inner * 1.7), x, y - size * 0.6, { align: 'center', bold: true, size, color });
    const stake = niche.stake ? shortMoney(niche.stake) : t('no bet');
    // The empty ones may be too small for the words; the dashes say the same.
    if (!niche.stake && ctx.measureText(stake).width > inner * 1.9) return;
    this.text(ctx, fit(ctx, stake, inner * 1.8), x, y + size * 0.7, {
      align: 'center',
      size: Math.max(10, size - 1),
      color,
    });
  }

  private fall(ctx: CanvasRenderingContext2D, dt: number): void {
    this.coins = this.coins.filter((c) => {
      const b = this.bubbles.find((o) => o.niche.id === c.to);
      if (!b) return false;
      c.vx += (b.x - c.x) * 9 * dt;
      c.vy += (380 + (b.y - c.y) * 3) * dt;
      c.vx *= Math.exp(-dt * 2);
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.spin += dt * 9;
      ctx.fillStyle = GOLD;
      ctx.strokeStyle = GOLD_DARK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 1 + 6 * Math.abs(Math.cos(c.spin)), 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return c.y < this.height && Math.hypot(b.x - c.x, b.y - c.y) > b.r * 0.7;
    });
  }
}

/** The text cut to the width in the font that is set. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  const chars = [...text];
  while (chars.length > 1 && ctx.measureText(chars.join('') + '…').width > width) chars.pop();
  return chars.join('').trimEnd() + '…';
}
