import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Notification } from '@erkek/shared';
import { avatarColor, displayName, relativeTime } from '../core/format';
import { TPipe, t } from '../core/i18n/i18n';
import { ellipsize, notificationLink, notificationSnippet, notificationVerb, wrapText } from '../core/notifications';

interface Row {
  n: Notification;
  top: number;
  height: number;
  name: string;
  nameWidth: number;
  verb: string;
  lines: string[];
  time: string;
  link: string[];
  label: string;
}

/** What the canvas currently shows for a row; it catches up with the data by animating. */
interface Shown {
  y: number;
  enterAt: number;
  /** 'unread', 'read', or the time its unread → read animation starts. */
  status: 'unread' | 'read' | number;
}

interface Palette {
  text: string;
  muted: string;
  border: string;
  bg: string;
  accent: string;
  font: string;
  kinds: Record<Notification['kind'], string>;
}

const PAD = 16;
const PAD_Y = 14;
const AVATAR = 44;
const TEXT_X = PAD + AVATAR + 14;
/** Column on the right for the unread dot. */
const DOT_COLUMN = 24;
const LINE = 20;
const ENTER_MS = 320;
const READ_MS = 1100;
/** Delay between neighbouring rows, so a change runs down the list. */
const STAGGER_MS = 90;
/** Glyphs of the primeicons font. */
const GLYPH: Record<Notification['kind'], string> = {
  like: '\ue9e1',
  repost: '\ue9e6',
  reply: '\ue97f',
  mention: '\ue9d8',
  follow: '\ue939',
};

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
/** Progress of the part [from, to] of an animation, eased out. */
const part = (p: number, from: number, to: number) => 1 - (1 - clamp((p - from) / (to - from), 0, 1)) ** 3;

/**
 * Notifications painted on a canvas. New ones slide in and push the rest down; when one becomes read,
 * light sweeps across the row, and its dot bursts into a check mark. Rows off screen wait to be seen.
 * Transparent links lie over the rows, so mouse, keyboard and screen readers work as on any list.
 */
@Component({
  selector: 'app-notification-list',
  imports: [RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas aria-hidden="true"></canvas>
    <ul [style.height.px]="height()">
      @for (row of rows(); track row.n.id) {
        <li [style.top.px]="row.top" [style.height.px]="row.height">
          <a class="row" [routerLink]="row.link" [attr.aria-label]="row.label"></a>
          <a
            class="actor"
            [routerLink]="['/', row.n.actor.username]"
            [attr.aria-label]="'{name} profile' | t: { name: row.name }"
          ></a>
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      overflow: hidden;
    }
    canvas {
      position: absolute;
      top: 0;
      left: 0;
    }
    ul {
      position: relative;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      position: absolute;
      left: 0;
      right: 0;
    }
    .row {
      position: absolute;
      inset: 0;
      transition: background-color 0.2s;
    }
    .row:hover {
      background: var(--x-hover);
    }
    .actor {
      position: absolute;
      top: 14px;
      left: 16px;
      width: 44px;
      height: 44px;
      border-radius: 9999px;
    }
    .row:focus-visible,
    .actor:focus-visible {
      outline: 2px solid var(--x-accent);
      outline-offset: -2px;
    }
  `,
})
export class NotificationList {
  readonly items = input.required<Notification[]>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly width = signal(0);
  private readonly palette = signal<Palette | null>(null);

  private ctx: CanvasRenderingContext2D | null = null;
  private readonly shown = new Map<string, Shown>();
  private frame = 0;
  private lastFrame = 0;
  private nextReadAt = 0;
  /** The canvas covers this part of the list, not all of it: browsers limit canvas height. */
  private offset = 0;
  private canvasHeight = 0;
  private motion: MediaQueryList | null = null;

  protected readonly rows = computed(() => this.layout(this.items(), this.width(), this.palette()));
  protected readonly height = computed(() => {
    const last = this.rows().at(-1);
    return last ? last.top + last.height : 0;
  });

  constructor() {
    const destroy = inject(DestroyRef);
    effect(() => {
      this.rows();
      this.schedule();
    });

    afterNextRender(() => {
      this.ctx = this.canvas().nativeElement.getContext('2d');
      this.motion = matchMedia('(prefers-reduced-motion: reduce)');
      this.palette.set(readPalette());
      this.width.set(this.host.clientWidth);

      const resize = new ResizeObserver(() => this.width.set(this.host.clientWidth));
      resize.observe(this.host);
      // Theme and accent are attributes on <html>; redraw in the new colours.
      const theme = new MutationObserver(() => this.palette.set(readPalette()));
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });
      const redraw = () => this.schedule();
      window.addEventListener('scroll', redraw, { passive: true });
      window.addEventListener('resize', redraw);
      // Canvas text does not load web fonts by itself.
      document.fonts?.load('12px primeicons', GLYPH.like).then(redraw, () => undefined);

      destroy.onDestroy(() => {
        cancelAnimationFrame(this.frame);
        this.ctx = null;
        resize.disconnect();
        theme.disconnect();
        window.removeEventListener('scroll', redraw);
        window.removeEventListener('resize', redraw);
      });
    });
  }

  // ---- layout ----

  private layout(items: Notification[], width: number, palette: Palette | null): Row[] {
    const ctx = this.ctx;
    const font = palette?.font ?? 'sans-serif';
    const measureIn = (f: string) => (text: string) => {
      if (!ctx) return text.length * 8;
      ctx.font = f;
      return ctx.measureText(text).width;
    };
    const bold = measureIn(`700 15px ${font}`);
    const normal = measureIn(`400 15px ${font}`);
    const small = measureIn(`400 13px ${font}`);
    const textWidth = Math.max(width - TEXT_X - PAD, 40);

    let top = 0;
    return items.map((n) => {
      const verb = notificationVerb(n);
      const time = relativeTime(n.createdAt);
      const fullName = displayName(n.actor);
      const snippet = notificationSnippet(n);
      const name = ellipsize(fullName, Math.max(textWidth - normal(` ${verb}`) - small(time) - 12, 24), bold);
      const lines = wrapText(snippet.slice(0, 400), textWidth - DOT_COLUMN, 2, normal);
      const height = Math.max(AVATAR, LINE + (lines.length ? 2 + lines.length * LINE : 0)) + PAD_Y * 2;
      const row: Row = {
        n,
        top,
        height,
        name,
        nameWidth: bold(name),
        verb,
        lines,
        time,
        link: notificationLink(n),
        label: `${n.read ? '' : t('Unread') + '. '}${fullName} ${verb}${snippet ? ': ' + snippet : ''}. ${time}`,
      };
      top += height;
      return row;
    });
  }

  // ---- animation ----

  private schedule(): void {
    if (this.ctx && !this.frame) this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  private tick(now: number): void {
    this.frame = 0;
    const rows = this.rows();
    const palette = this.palette();
    const width = this.width();
    if (!this.ctx || !palette || !width) return;

    const viewTop = -this.host.getBoundingClientRect().top;
    const viewBottom = viewTop + window.innerHeight;
    const still = !!this.motion?.matches;
    const settle = still ? 1 : 1 - Math.exp(-Math.min(now - this.lastFrame, 50) / 80);
    this.lastFrame = now;
    let moving = false;

    const ids = new Set(rows.map((r) => r.n.id));
    for (const id of this.shown.keys()) if (!ids.has(id)) this.shown.delete(id);

    let entering = 0;
    for (const row of rows) {
      let s = this.shown.get(row.n.id);
      if (!s) {
        const delay = Math.min(entering++, 8) * 40;
        s = { y: row.top, enterAt: still ? -ENTER_MS : now + delay, status: row.n.read ? 'read' : 'unread' };
        this.shown.set(row.n.id, s);
      }
      s.y += (row.top - s.y) * settle;
      if (Math.abs(row.top - s.y) < 0.5) s.y = row.top;

      if (!row.n.read) {
        s.status = 'unread';
      } else if (s.status === 'unread') {
        if (still) {
          s.status = 'read';
        } else if (row.top < viewBottom && row.top + row.height > viewTop) {
          s.status = Math.max(now, this.nextReadAt);
          this.nextReadAt = s.status + STAGGER_MS;
        }
      } else if (typeof s.status === 'number' && now >= s.status + READ_MS) {
        s.status = 'read';
      }
      moving ||= s.y !== row.top || now < s.enterAt + ENTER_MS || typeof s.status === 'number';
    }

    this.placeCanvas(width, viewTop);
    this.draw(this.ctx, rows, palette, width, now);
    if (moving) this.schedule();
  }

  /** Moves the canvas only when the screen leaves it: in between it scrolls with the page. */
  private placeCanvas(width: number, viewTop: number): void {
    const canvas = this.canvas().nativeElement;
    const dpr = window.devicePixelRatio || 1;
    const screen = window.innerHeight;
    const total = this.height();
    const height = Math.min(total, screen * 2);
    const from = clamp(viewTop, 0, total);
    const to = clamp(viewTop + screen, 0, total);
    if (from < this.offset || to > this.offset + height || this.offset + height > total) {
      this.offset = Math.round(clamp(viewTop - screen / 2, 0, total - height));
      canvas.style.transform = `translateY(${this.offset}px)`;
    }
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    this.canvasHeight = height;
    this.ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---- drawing ----

  private draw(ctx: CanvasRenderingContext2D, rows: Row[], c: Palette, width: number, now: number): void {
    ctx.clearRect(0, 0, width, this.canvasHeight);
    for (const row of rows) {
      const s = this.shown.get(row.n.id)!;
      const y = s.y - this.offset;
      if (y > this.canvasHeight || y + row.height < 0) continue;
      const enter = part(now, s.enterAt, s.enterAt + ENTER_MS);
      const read = s.status === 'unread' ? 0 : s.status === 'read' ? 1 : clamp((now - s.status) / READ_MS, 0, 1);

      ctx.save();
      ctx.globalAlpha = enter;
      ctx.translate(0, y - (1 - enter) * 16);
      this.drawHighlight(ctx, row, c, width, read);
      this.drawAvatar(ctx, row, c, read);
      this.drawText(ctx, row, c, width);
      this.drawStatus(ctx, row, c, width, read);
      ctx.restore();
    }
  }

  /** Accent tint and bar of an unread row; on read, a band of light wipes the tint away. */
  private drawHighlight(ctx: CanvasRenderingContext2D, row: Row, c: Palette, width: number, read: number): void {
    const alpha = ctx.globalAlpha;
    if (read < 1) {
      const band = 160;
      const edge = part(read, 0, 0.75) * (width + band) - band;
      ctx.fillStyle = c.accent;
      ctx.globalAlpha = alpha * 0.1;
      const from = Math.max(edge + band, 0);
      if (from < width) ctx.fillRect(from, 0, width - from, row.height);
      if (read > 0) {
        const light = ctx.createLinearGradient(edge, 0, edge + band, 0);
        light.addColorStop(0, `${c.accent}00`); // accents are #rrggbb
        light.addColorStop(1, c.accent);
        ctx.globalAlpha = alpha * 0.35 * (1 - part(read, 0.5, 0.9));
        ctx.fillStyle = light;
        ctx.fillRect(edge, 0, band, row.height);
      }
      const bar = row.height * (1 - part(read, 0, 0.5));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = c.accent;
      ctx.fillRect(0, (row.height - bar) / 2, 3, bar);
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = c.border;
    ctx.fillRect(0, row.height - 1, width, 1);
  }

  private drawAvatar(ctx: CanvasRenderingContext2D, row: Row, c: Palette, read: number): void {
    const r = AVATAR / 2;
    const x = PAD + r;
    const y = PAD_Y + r;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    disc(ctx, x, y, r, avatarColor(row.n.actor.id));
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 18px ${c.font}`;
    ctx.fillText([...displayName(row.n.actor)][0]?.toUpperCase() ?? '?', x, y + 1);

    // The kind of notification, on the avatar's corner; it hops when the row becomes read.
    ctx.save();
    ctx.translate(x + 16, y + 15);
    const hop = 1 + Math.sin(Math.PI * clamp(read / 0.45, 0, 1)) * 0.3;
    ctx.scale(hop, hop);
    disc(ctx, 0, 0, 12, c.bg);
    disc(ctx, 0, 0, 10, c.kinds[row.n.kind] ?? c.accent);
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px primeicons';
    ctx.fillText(GLYPH[row.n.kind] ?? '', 0, 0.5);
    ctx.restore();
  }

  private drawText(ctx: CanvasRenderingContext2D, row: Row, c: Palette, width: number): void {
    // Centre a row without a snippet on its avatar.
    const y = PAD_Y + (row.lines.length ? LINE / 2 : AVATAR / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.text;
    ctx.font = `700 15px ${c.font}`;
    ctx.fillText(row.name, TEXT_X, y);
    ctx.font = `400 15px ${c.font}`;
    ctx.fillText(` ${row.verb}`, TEXT_X + row.nameWidth, y);
    ctx.fillStyle = c.muted;
    row.lines.forEach((line, i) => ctx.fillText(line, TEXT_X, y + 2 + (i + 1) * LINE));
    ctx.font = `400 13px ${c.font}`;
    ctx.textAlign = 'right';
    ctx.fillText(row.time, width - PAD, y);
  }

  /** The unread dot; on read it swells and bursts, a check mark is drawn, then fades. */
  private drawStatus(ctx: CanvasRenderingContext2D, row: Row, c: Palette, width: number, read: number): void {
    if (read >= 1) return;
    const alpha = ctx.globalAlpha;
    const x = width - PAD - 6;
    const y = PAD_Y + (row.lines.length ? LINE * 1.5 + 4 : AVATAR / 2 + LINE - 2);
    const swell = 1 + Math.sin(Math.PI * clamp(read / 0.3, 0, 1)) * 0.6;
    const dot = 5 * swell * (1 - part(read, 0.15, 0.35));
    if (dot > 0) disc(ctx, x, y, dot, c.accent);
    if (read <= 0.15) return;

    const burst = part(read, 0.15, 0.6);
    ctx.strokeStyle = c.accent;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (burst < 1) {
      ctx.globalAlpha = alpha * (1 - burst);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 5 + burst * 9, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        disc(ctx, x + Math.cos(a) * burst * 17, y + Math.sin(a) * burst * 17, 1.8 * (1 - burst), c.accent);
      }
    }
    const check = part(read, 0.25, 0.6);
    ctx.globalAlpha = alpha * (1 - part(read, 0.75, 1));
    ctx.lineWidth = 2;
    ctx.setLineDash([check * 14, 14]);
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x - 1.5, y + 3.5);
    ctx.lineTo(x + 5, y - 4);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = alpha;
  }
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const accent = v('--x-accent', '#1d9bf0');
  return {
    text: v('--x-text', '#0f1419'),
    muted: v('--x-muted', '#536471'),
    border: v('--x-border', '#eff3f4'),
    bg: v('--x-bg', '#ffffff'),
    accent,
    font: v('--x-font', 'system-ui, sans-serif'),
    kinds: {
      like: v('--x-like', '#f91880'),
      repost: v('--x-repost', '#00ba7c'),
      reply: '#1d9bf0',
      mention: '#7856ff',
      follow: '#ff7a00',
    },
  };
}
