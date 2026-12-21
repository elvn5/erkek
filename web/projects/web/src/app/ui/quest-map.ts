import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { QuestPath } from '@erkek/shared';

type NodeKind = 'done' | 'current' | 'fog';

interface MapNode {
  x: number;
  y: number;
  kind: NodeKind;
  position: number;
  title: string;
}

interface Palette {
  bg: string;
  surface: string;
  input: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  onAccent: string;
  font: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  life: number;
  color: string;
}

const GOLD = '#f5b301';
const GOLD_DARK = '#c98a00';
const SPACING = 140;
const TOP = 90;
/** Unknown stops drawn in the fog after the current quest. They are decoration, not real quests. */
const FOG_NODES = 2;

/**
 * The quest path drawn on a canvas like a game map: finished quests as gold medals, the current
 * quest as a glowing stop with its progress ring, and the road ahead lost in fog.
 */
@Component({
  selector: 'app-quest-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas class="quest-map-canvas" role="img" [attr.aria-label]="label()"></canvas>`,
  styles: `
    :host {
      display: block;
    }
    .quest-map-canvas {
      display: block;
      width: 100%;
    }
  `,
})
export class QuestMap {
  readonly path = input.required<QuestPath>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private ctx: CanvasRenderingContext2D | null = null;
  private width = 0;
  private height = 0;
  private nodes: MapNode[] = [];
  private palette!: Palette;
  private frame = 0;
  private start = performance.now();
  private shownProgress = 0;
  private particles: Particle[] = [];
  private stars: { x: number; y: number; r: number; phase: number }[] = [];
  private lastCompleted = -1;
  private scrolled = false;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    const destroy = inject(DestroyRef);

    afterNextRender(() => {
      this.ctx = this.canvas().nativeElement.getContext('2d');
      this.readPalette();

      const resize = new ResizeObserver(() => this.layout());
      resize.observe(this.host.nativeElement);
      // Theme and accent are attributes on <html>; redraw in the new colours.
      const theme = new MutationObserver(() => this.readPalette());
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });

      this.layout();
      this.loop();
      destroy.onDestroy(() => {
        cancelAnimationFrame(this.frame);
        resize.disconnect();
        theme.disconnect();
      });
    });

    effect(() => {
      const path = this.path();
      if (this.lastCompleted >= 0 && path.completed.length > this.lastCompleted) {
        // A quest was just finished: celebrate where it stood, then let the ring refill.
        const node = this.nodes.find((n) => n.kind === 'current');
        if (node) this.burst(node.x, node.y);
        this.shownProgress = 0;
      }
      this.lastCompleted = path.completed.length;
      if (this.ctx) this.layout();
    });
  }

  protected label(): string {
    const { completed, current } = this.path();
    const done = `${completed.length} quests completed`;
    return current ? `${done}. Current quest: ${current.title}, ${current.progress} of ${current.target}.` : done;
  }

  // ---- layout ----

  private layout(): void {
    const canvas = this.canvas().nativeElement;
    const width = this.host.nativeElement.clientWidth;
    if (!width || !this.ctx) return;
    const { completed, current } = this.path();

    const nodes: MapNode[] = completed.map((q) => ({ x: 0, y: 0, kind: 'done', position: q.position, title: q.title }));
    if (current) nodes.push({ x: 0, y: 0, kind: 'current', position: current.position, title: current.title });
    const next = (current?.position ?? (completed.at(-1)?.position ?? 0) + 1) + (current ? 1 : 0);
    for (let i = 0; i < FOG_NODES; i++) nodes.push({ x: 0, y: 0, kind: 'fog', position: next + i, title: '' });

    const amplitude = Math.min(width * 0.26, 150);
    nodes.forEach((n, i) => {
      n.x = width / 2 + Math.sin(i * 1.15 + 0.4) * amplitude;
      n.y = TOP + i * SPACING;
    });

    const height = TOP + (nodes.length - 1) * SPACING + 80;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = width;
    this.height = height;
    this.nodes = nodes;
    this.seedStars();

    if (this.reducedMotion) {
      this.shownProgress = current?.progress ?? 0;
      this.draw(performance.now());
    }
    this.scrollToCurrent();
  }

  /** On first load, bring the current quest into the middle of the screen. */
  private scrollToCurrent(): void {
    if (this.scrolled) return;
    const node = this.nodes.find((n) => n.kind === 'current') ?? this.nodes.find((n) => n.kind === 'fog');
    if (!node) return;
    this.scrolled = true;
    const top = this.canvas().nativeElement.getBoundingClientRect().top + window.scrollY + node.y;
    // Scroll no further than needed, so the quest card above the map stays in view when it can.
    const overflow = top + 200 - window.innerHeight;
    if (overflow > 0) window.scrollTo({ top: overflow });
  }

  private seedStars(): void {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const count = Math.round((this.width * this.height) / 9000);
    this.stars = Array.from({ length: count }, () => ({
      x: rand() * this.width,
      y: rand() * this.height,
      r: 0.6 + rand() * 1.4,
      phase: rand() * Math.PI * 2,
    }));
  }

  private readPalette(): void {
    const css = getComputedStyle(document.documentElement);
    const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    this.palette = {
      bg: v('--x-bg', '#ffffff'),
      surface: v('--x-surface', '#f7f9f9'),
      input: v('--x-input', '#eff3f4'),
      text: v('--x-text', '#0f1419'),
      muted: v('--x-muted', '#536471'),
      border: v('--x-border-strong', '#cfd9de'),
      accent: v('--x-accent', '#1d9bf0'),
      onAccent: v('--x-on-accent', '#ffffff'),
      font: v('--x-font', 'system-ui, sans-serif'),
    };
    if (this.reducedMotion && this.ctx) this.draw(performance.now());
  }

  // ---- drawing ----

  private loop(): void {
    if (this.reducedMotion) return;
    const tick = (now: number) => {
      const target = this.path().current?.progress ?? 0;
      this.shownProgress += (target - this.shownProgress) * 0.08;
      if (Math.abs(target - this.shownProgress) < 0.005) this.shownProgress = target;
      this.draw(now);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  private draw(now: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.nodes.length) return;
    const t = (now - this.start) / 1000;
    const p = this.palette;

    ctx.clearRect(0, 0, this.width, this.height);
    this.drawBackdrop(ctx, t);
    this.drawRoad(ctx, t);
    for (const node of this.nodes) {
      if (node.kind === 'done') this.drawDone(ctx, node);
      else if (node.kind === 'current') this.drawCurrent(ctx, node, t);
    }
    this.drawFog(ctx, t);
    // Fog stops sit on top of the fog so a faint outline still shows through.
    this.nodes.filter((n) => n.kind === 'fog').forEach((n, i) => this.drawUnknown(ctx, n, i));
    this.drawParticles(ctx);

    if (!this.path().current) {
      const last = this.nodes.find((n) => n.kind === 'fog');
      if (last) {
        const text = 'The road continues soon…';
        const y = last.y - SPACING / 2;
        ctx.font = `600 14px ${p.font}`;
        const w = ctx.measureText(text).width + 24;
        ctx.fillStyle = p.surface;
        ctx.beginPath();
        ctx.roundRect(this.width / 2 - w / 2, y - 15, w, 30, 15);
        ctx.fill();
        ctx.fillStyle = p.muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, this.width / 2, y);
      }
    }
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, t: number): void {
    const p = this.palette;
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, this.width, this.height);

    // Twinkling dust.
    ctx.fillStyle = p.muted;
    for (const s of this.stars) {
      ctx.globalAlpha = 0.12 + 0.12 * Math.sin(t * 1.3 + s.phase);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // A glow of the accent colour around the current quest.
    const cur = this.nodes.find((n) => n.kind === 'current');
    if (cur) {
      const g = ctx.createRadialGradient(cur.x, cur.y, 0, cur.x, cur.y, 170);
      g.addColorStop(0, p.accent);
      g.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.16 + 0.04 * Math.sin(t * 2);
      ctx.fillStyle = g;
      ctx.fillRect(cur.x - 170, cur.y - 170, 340, 340);
    }
    ctx.globalAlpha = 1;
  }

  private tracePath(ctx: CanvasRenderingContext2D, from: number, to: number): void {
    const n = this.nodes;
    ctx.beginPath();
    ctx.moveTo(n[from].x, n[from].y);
    for (let i = from + 1; i <= to; i++) {
      const a = n[i - 1];
      const b = n[i];
      const dy = (b.y - a.y) / 2;
      ctx.bezierCurveTo(a.x, a.y + dy, b.x, b.y - dy, b.x, b.y);
    }
  }

  private drawRoad(ctx: CanvasRenderingContext2D, t: number): void {
    const p = this.palette;
    const last = this.nodes.length - 1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Road bed: a wide border-coloured band with a lighter surface on top.
    this.tracePath(ctx, 0, last);
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 26;
    ctx.stroke();
    ctx.strokeStyle = p.input;
    ctx.lineWidth = 20;
    ctx.stroke();

    // Travelled part in gold, up to the current quest (or the last finished one).
    const reached = this.nodes.findIndex((n) => n.kind !== 'done');
    const upto = this.nodes[reached]?.kind === 'current' ? reached : reached - 1;
    if (upto > 0) {
      this.tracePath(ctx, 0, upto);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 6;
      ctx.stroke();
    }

    // Road ahead: marching dashes.
    if (upto < last) {
      this.tracePath(ctx, Math.max(upto, 0), last);
      ctx.setLineDash([2, 14]);
      ctx.lineDashOffset = this.reducedMotion ? 0 : -t * 18;
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawDone(ctx: CanvasRenderingContext2D, n: MapNode): void {
    const p = this.palette;
    const r = 26;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.25)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    const g = ctx.createLinearGradient(n.x, n.y - r, n.x, n.y + r);
    g.addColorStop(0, '#ffd75e');
    g.addColorStop(1, GOLD_DARK);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r - 5, 0, Math.PI * 2);
    ctx.stroke();

    // Check mark.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(n.x - 9, n.y + 1);
    ctx.lineTo(n.x - 3, n.y + 7);
    ctx.lineTo(n.x + 10, n.y - 7);
    ctx.stroke();

    this.caption(ctx, n, r + 14, `Quest ${n.position}`, n.title, p.muted, p.muted);
  }

  private drawCurrent(ctx: CanvasRenderingContext2D, n: MapNode, t: number): void {
    const p = this.palette;
    const cur = this.path().current!;
    const r = 34;
    const pulse = this.reducedMotion ? 0 : (t * 0.8) % 1;

    // Expanding ripple.
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 1 - pulse;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r + 12 + pulse * 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Progress ring.
    const ringR = r + 10;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = p.border;
    ctx.beginPath();
    ctx.arc(n.x, n.y, ringR, 0, Math.PI * 2);
    ctx.stroke();
    const share = Math.min(this.shownProgress / cur.target, 1);
    if (share > 0) {
      ctx.strokeStyle = GOLD;
      ctx.beginPath();
      ctx.arc(n.x, n.y, ringR, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2);
      ctx.stroke();
    }

    // Body.
    ctx.save();
    ctx.shadowColor = p.accent;
    ctx.shadowBlur = 24;
    ctx.fillStyle = p.accent;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = p.onAccent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 24px ${p.font}`;
    ctx.fillText(String(n.position), n.x, n.y + 1);

    // Little bobbing flag above the stop.
    const bob = this.reducedMotion ? 0 : Math.sin(t * 3) * 3;
    const fx = n.x;
    const fy = n.y - ringR - 14 + bob;
    ctx.strokeStyle = p.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx, fy + 10);
    ctx.lineTo(fx, fy - 14);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(fx, fy - 14);
    ctx.lineTo(fx + 16, fy - 9);
    ctx.lineTo(fx, fy - 4);
    ctx.closePath();
    ctx.fill();

    this.caption(ctx, n, ringR + 16, `Quest ${n.position} · ${cur.progress}/${cur.target}`, n.title, p.accent, p.text);
  }

  private drawUnknown(ctx: CanvasRenderingContext2D, n: MapNode, i: number): void {
    const p = this.palette;
    ctx.globalAlpha = i === 0 ? 0.55 : 0.25;
    ctx.fillStyle = p.surface;
    ctx.beginPath();
    ctx.arc(n.x, n.y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = p.muted;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = p.muted;
    ctx.font = `700 20px ${p.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(i === 0 ? '?' : '', n.x, n.y + 1);
    // A padlock under the first unknown stop.
    if (i === 0) {
      const lx = n.x;
      const ly = n.y + 38;
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly - 4, 5, Math.PI, 0);
      ctx.stroke();
      ctx.fillRect(lx - 7, ly - 4, 14, 10);
    }
    ctx.globalAlpha = 1;
  }

  /** Fog thickens from just past the current quest to the bottom, with slow drifting puffs. */
  private drawFog(ctx: CanvasRenderingContext2D, t: number): void {
    const first = this.nodes.find((n) => n.kind === 'fog');
    if (!first) return;
    const p = this.palette;
    const top = first.y - SPACING * 0.55;

    const g = ctx.createLinearGradient(0, top, 0, this.height);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.35, p.bg);
    g.addColorStop(1, p.bg);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = g;
    ctx.fillRect(0, top, this.width, this.height - top);

    for (let i = 0; i < 7; i++) {
      const drift = this.reducedMotion ? 0 : t * (8 + i * 2);
      const x = ((i * 173 + drift) % (this.width + 240)) - 120;
      const y = top + 50 + ((i * 97) % Math.max(this.height - top - 40, 1));
      const r = 90 + (i % 3) * 30;
      const puff = ctx.createRadialGradient(x, y, 0, x, y, r);
      puff.addColorStop(0, p.surface);
      puff.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = puff;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  /** Caption beside a stop, on the side with more room. */
  private caption(
    ctx: CanvasRenderingContext2D,
    n: MapNode,
    gap: number,
    kicker: string,
    title: string,
    kickerColor: string,
    titleColor: string,
  ): void {
    const p = this.palette;
    const right = n.x < this.width / 2;
    const x = right ? n.x + gap : n.x - gap;
    const room = right ? this.width - x - 12 : x - 12;
    ctx.textAlign = right ? 'left' : 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = kickerColor;
    ctx.font = `700 12px ${p.font}`;
    ctx.fillText(fit(ctx, kicker.toUpperCase(), room), x, n.y - 4);
    ctx.fillStyle = titleColor;
    ctx.font = `700 15px ${p.font}`;
    ctx.fillText(fit(ctx, title, room), x, n.y + 15);
  }

  // ---- confetti ----

  private burst(x: number, y: number): void {
    if (this.reducedMotion) return;
    const colors = [GOLD, this.palette.accent, '#f91880', '#00ba7c', '#ffffff'];
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 6;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 3,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        life: 1,
        color: colors[i % colors.length],
      });
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    if (!this.particles.length) return;
    for (const q of this.particles) {
      q.vy += 0.15;
      q.vx *= 0.99;
      q.x += q.vx;
      q.y += q.vy;
      q.rot += q.vr;
      q.life -= 0.012;
      ctx.save();
      ctx.globalAlpha = Math.max(q.life, 0);
      ctx.translate(q.x, q.y);
      ctx.rotate(q.rot);
      ctx.fillStyle = q.color;
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }
    this.particles = this.particles.filter((q) => q.life > 0);
  }
}

/** Shortens text with an ellipsis to fit the given width. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > width) s = s.slice(0, -1);
  return s + '…';
}
