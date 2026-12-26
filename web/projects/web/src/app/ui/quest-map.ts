import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { QuestPath } from '@erkek/shared';
import { plural, t } from '../core/i18n/i18n';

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

/** The furious gorilla that roars when a quest is finished, at the stop the screen scrolls to. */
interface Gorilla {
  x: number;
  y: number;
  /** performance.now() when it appeared. */
  start: number;
}

/** Where the quest window sits: beside the current stop, on the side with room. */
interface Popover {
  left: number;
  top: number;
  width: number;
  side: 'left' | 'right';
}

const GOLD = '#f5b301';
const GOLD_DARK = '#c98a00';
const SPACING = 170;
/** Room above the topmost stop, under the page header. */
const TOP = 150;
/** Room below the first stop, more when the quest window beside it is taller. */
const BOTTOM = 110;
/** Below this width the road keeps to the left and the window always sits on its right. */
const NARROW = 640;
const POPOVER_GAP = 56;
/** Between the quest window and the bottom edge. */
const POPOVER_MARGIN = 24;
/** Unknown stops drawn in the fog after the current quest. They are decoration, not real quests. */
const FOG_NODES = 2;

/**
 * The quest path drawn on a canvas like a game map, from the bottom up: finished quests as gold medals,
 * the current quest as a glowing stop with its progress ring, and the road ahead lost in fog at the top.
 * The projected content (the quest window) is placed beside the current stop.
 */
@Component({
  selector: 'app-quest-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas class="quest-map-canvas" role="img" [attr.aria-label]="label()"></canvas>
    @if (popover(); as p) {
      <div
        #window
        class="quest-popover"
        [class.quest-popover-moving]="moving()"
        [class.quest-popover-left]="p.side === 'left'"
        [style.left.px]="p.left"
        [style.top.px]="p.top"
        [style.width.px]="p.width"
      >
        <ng-content />
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
    }
    .quest-map-canvas {
      display: block;
      width: 100%;
    }
    .quest-popover {
      position: absolute;
      transform: translateY(-50%);
    }
    .quest-popover-moving {
      transition:
        top 0.6s ease,
        left 0.6s ease;
    }
    /* A small pointer towards the stop. */
    .quest-popover::before {
      content: '';
      position: absolute;
      top: 50%;
      left: -7px;
      width: 14px;
      height: 14px;
      border-left: 1px solid var(--x-border-strong);
      border-bottom: 1px solid var(--x-border-strong);
      background: var(--x-surface);
      transform: translateY(-50%) rotate(45deg);
    }
    .quest-popover-left::before {
      left: auto;
      right: -7px;
      transform: translateY(-50%) rotate(-135deg);
    }
  `,
})
export class QuestMap {
  readonly path = input.required<QuestPath>();

  protected readonly popover = signal<Popover | null>(null);
  /** The window glides to the next quest, but stands still while the page opens. */
  protected readonly moving = signal(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly window = viewChild<ElementRef<HTMLElement>>('window');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private ctx: CanvasRenderingContext2D | null = null;
  private width = 0;
  private height = 0;
  private windowHeight = 0;
  private nodes: MapNode[] = [];
  private palette!: Palette;
  private frame = 0;
  private start = performance.now();
  private shownProgress = 0;
  private gorilla: Gorilla | null = null;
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
      // The map is at least one screen tall.
      const onWindowResize = () => this.layout();
      window.addEventListener('resize', onWindowResize);

      this.layout();
      this.loop();
      destroy.onDestroy(() => {
        cancelAnimationFrame(this.frame);
        resize.disconnect();
        theme.disconnect();
        window.removeEventListener('resize', onWindowResize);
      });
    });

    // The road rises when the quest window needs the room.
    effect((onCleanup) => {
      const el = this.window()?.nativeElement;
      if (!el) return;
      let frame = 0;
      // On the next frame: the new layout changes sizes that are being reported now.
      const resize = new ResizeObserver(() => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(measure);
      });
      const measure = () => {
        if (el.offsetHeight === this.windowHeight) return;
        const first = !this.windowHeight;
        this.windowHeight = el.offsetHeight;
        this.layout();
        this.scrollToAnchor(first ? 'instant' : 'smooth');
      };
      resize.observe(el);
      onCleanup(() => {
        cancelAnimationFrame(frame);
        resize.disconnect();
      });
    });

    effect(() => {
      const path = this.path();
      const advanced = this.lastCompleted >= 0 && path.completed.length > this.lastCompleted;
      if (advanced) {
        this.shownProgress = 0;
        this.moving.set(true);
      }
      this.lastCompleted = path.completed.length;
      if (this.ctx) {
        // The map grows when a stop is added, so lay it out first. The gorilla roars just above the stop the
        // screen now scrolls to (the new quest, or the fog), so it is in view and clear of the quest window.
        this.layout();
        if (advanced) {
          const node = this.anchor();
          if (node) {
            // Keep the whole gorilla on screen when the road runs along the edge.
            const x = Math.min(Math.max(node.x, GORILLA_MARGIN), Math.max(GORILLA_MARGIN, this.width - GORILLA_MARGIN));
            this.summonGorilla(x, node.y - GORILLA_LIFT);
          }
          this.scrollToAnchor('smooth');
        }
      }
    });
  }

  protected label(): string {
    const { completed, current } = this.path();
    const done = plural('{n} quest completed|{n} quests completed', completed.length);
    if (!current) return done;
    const { title, progress, target } = current;
    return `${done}. ${t('Current quest: {title}, {progress} of {target}', { title, progress, target })}.`;
  }

  // ---- layout ----

  private layout(): void {
    const canvas = this.canvas().nativeElement;
    const width = this.host.nativeElement.clientWidth;
    if (!width || !this.ctx) return;
    const { completed, current } = this.path();

    const nodes: MapNode[] = completed.map((q) => ({ x: 0, y: 0, kind: 'done', position: q.position, title: q.title }));
    if (current) nodes.push({ x: 0, y: 0, kind: 'current', position: current.position, title: current.title });
    const next = (nodes.at(-1)?.position ?? 0) + 1;
    for (let i = 0; i < FOG_NODES; i++) nodes.push({ x: 0, y: 0, kind: 'fog', position: next + i, title: '' });

    // Stop 0 is at the bottom; the road climbs towards the fog.
    const narrow = width < NARROW;
    const centerX = narrow ? 64 : width / 2;
    const amplitude = narrow ? 26 : Math.min(width * 0.2, 170);
    // The window's stop comes right after the finished ones.
    const bottom = Math.max(BOTTOM, this.windowHeight / 2 + POPOVER_MARGIN - completed.length * SPACING);
    const height = Math.max(window.innerHeight, TOP + bottom + (nodes.length - 1) * SPACING);
    nodes.forEach((n, i) => {
      n.x = centerX + Math.sin(i * 1.15 + 0.4) * amplitude;
      n.y = height - bottom - i * SPACING;
    });

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = width;
    this.height = height;
    this.nodes = nodes;
    this.seedStars();
    this.placePopover(narrow);

    if (this.reducedMotion) {
      this.shownProgress = current?.progress ?? 0;
      this.draw(performance.now());
    }
    if (!this.scrolled) {
      this.scrolled = true;
      this.scrollToAnchor('instant');
    }
  }

  /** The stop the quest window belongs to: the current quest, or the fog when all quests are done. */
  private anchor(): MapNode | undefined {
    return this.nodes.find((n) => n.kind === 'current') ?? this.nodes.find((n) => n.kind === 'fog');
  }

  private placePopover(narrow: boolean): void {
    const a = this.anchor();
    if (!a) return this.popover.set(null);
    const right = narrow || a.x < this.width / 2;
    const room = right ? this.width - a.x - POPOVER_GAP - 16 : a.x - POPOVER_GAP - 16;
    const width = Math.max(200, Math.min(340, room));
    this.popover.set({
      side: right ? 'right' : 'left',
      left: right ? a.x + POPOVER_GAP : a.x - POPOVER_GAP - width,
      top: a.y,
      width,
    });
  }

  /** Puts the current stop in the middle of the screen. */
  private scrollToAnchor(behavior: ScrollBehavior): void {
    const a = this.anchor();
    if (!a) return;
    const top = this.canvas().nativeElement.getBoundingClientRect().top + window.scrollY + a.y;
    window.scrollTo({ top: Math.max(top - window.innerHeight / 2, 0), behavior });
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
    this.drawGorilla(ctx, now);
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

    // A short lead-in from the bottom edge to the first stop.
    const first = this.nodes[0];
    ctx.beginPath();
    ctx.moveTo(first.x, this.height + 20);
    ctx.lineTo(first.x, first.y);
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 26;
    ctx.stroke();
    ctx.strokeStyle = p.input;
    ctx.lineWidth = 20;
    ctx.stroke();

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

    this.caption(ctx, n, r + 14, t('Quest {n}', { n: n.position }), n.title, p.muted, p.muted);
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
    if (i === 0) {
      ctx.fillStyle = p.muted;
      ctx.font = `700 20px ${p.font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', n.x, n.y + 1);
      // A padlock badge on the first unknown stop's lower edge, clear of the quest window beside it.
      const lx = n.x;
      const ly = n.y + 30;
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly - 4, 5, Math.PI, 0);
      ctx.stroke();
      ctx.fillRect(lx - 7, ly - 4, 14, 10);
    }
    ctx.globalAlpha = 1;
  }

  /** Fog thickens from just past the current quest up to the top edge, with slow drifting puffs. */
  private drawFog(ctx: CanvasRenderingContext2D, t: number): void {
    const first = this.nodes.find((n) => n.kind === 'fog');
    if (!first) return;
    const p = this.palette;
    const bottom = first.y + SPACING * 0.55;

    const g = ctx.createLinearGradient(0, bottom, 0, 0);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.35, p.bg);
    g.addColorStop(1, p.bg);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.width, bottom);

    for (let i = 0; i < 7; i++) {
      const drift = this.reducedMotion ? 0 : t * (8 + i * 2);
      const x = ((i * 173 + drift) % (this.width + 240)) - 120;
      const y = bottom - 60 - ((i * 97) % Math.max(bottom - 40, 1));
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

  // ---- gorilla ----

  private summonGorilla(x: number, y: number): void {
    this.gorilla = { x, y, start: performance.now() };
    // Without the animation loop, show it still and clear it afterwards.
    if (this.reducedMotion) {
      this.draw(performance.now());
      setTimeout(() => {
        this.gorilla = null;
        this.draw(performance.now());
      }, GORILLA_SECONDS * 1000);
    }
  }

  /** Pops up, shakes with rage, roars out red shock waves and anger marks, then fades. */
  private drawGorilla(ctx: CanvasRenderingContext2D, now: number): void {
    const g = this.gorilla;
    if (!g) return;
    const t = (now - g.start) / 1000;
    if (t > GORILLA_SECONDS) {
      this.gorilla = null;
      return;
    }
    const still = this.reducedMotion;
    const fade = still ? 1 : Math.min(1, (GORILLA_SECONDS - t) / 0.4);
    // Pop in with an overshoot, then settle.
    const pop = still ? 1 : t < 0.3 ? easeOutBack(t / 0.3) * 1.15 : 1.15 - Math.min((t - 0.3) / 0.3, 1) * 0.15;
    // Rage: hard shaking while it roars.
    const rage = still ? 0 : t > 0.2 && t < GORILLA_SECONDS - 0.5 ? 1 : 0;
    const shakeX = rage * Math.sin(t * 55) * 6;
    const shakeY = rage * Math.cos(t * 47) * 3;
    const tilt = rage * Math.sin(t * 38) * 0.12;
    const p = this.palette;

    ctx.save();
    ctx.globalAlpha = fade;

    // Red glow behind it.
    const glow = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, 140);
    glow.addColorStop(0, 'rgba(244, 33, 46, 0.45)');
    glow.addColorStop(1, 'rgba(244, 33, 46, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(g.x - 140, g.y - 140, 280, 280);

    // Roar shock waves.
    if (!still) {
      for (const delay of [0.2, 0.55, 0.9]) {
        const k = (t - delay) / 0.8;
        if (k <= 0 || k >= 1) continue;
        ctx.globalAlpha = fade * (1 - k);
        ctx.strokeStyle = '#f4212e';
        ctx.lineWidth = 5 * (1 - k) + 1;
        ctx.beginPath();
        ctx.arc(g.x, g.y, 50 + k * 110, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = fade;
    }

    // The gorilla.
    ctx.translate(g.x + shakeX, g.y + shakeY);
    ctx.rotate(tilt);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `120px ${EMOJI_FONT}`;
    ctx.fillText('🦍', 0, 0);

    // Anger marks popping around its head.
    ctx.font = `30px ${EMOJI_FONT}`;
    [
      [-62, -52, 0],
      [64, -58, 0.25],
      [56, 34, 0.5],
    ].forEach(([dx, dy, phase]) => {
      const beat = still ? 1 : 0.8 + 0.35 * Math.abs(Math.sin((t + phase) * 9));
      ctx.save();
      ctx.translate(dx, dy);
      ctx.scale(beat, beat);
      ctx.fillText('💢', 0, 0);
      ctx.restore();
    });

    // The roar.
    ctx.font = `900 26px ${p.font}`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = p.bg;
    ctx.fillStyle = '#f4212e';
    ctx.strokeText('RAAAH!', 0, -96);
    ctx.fillText('RAAAH!', 0, -96);
    ctx.restore();
  }
}

/** Seconds the gorilla stays on screen. */
const GORILLA_SECONDS = 2.4;
/** It roars above the stop, in the open fog, clear of the quest window beside the stop. */
const GORILLA_LIFT = 150;
const GORILLA_MARGIN = 120;
const EMOJI_FONT = "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/** Shortens text with an ellipsis to fit the given width. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > width) s = s.slice(0, -1);
  return s + '…';
}
