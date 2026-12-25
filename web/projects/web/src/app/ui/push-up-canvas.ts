import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TPipe, t } from '../core/i18n/i18n';
import { Message } from '../core/i18n/messages';
import { PushUpRenderer } from './push-up-renderer';
import { Projection, arrange } from './push-up-views';
import { pushUpAt, pushUpFrames, pushUpsDone } from './push-up';

const LABELS: Record<Projection, Message> = {
  side: 'From the side',
  front: 'From the front',
  top: 'From above',
};

/**
 * A man doing push-ups on a canvas as large as the component, seen from the side, the front and above.
 * The working muscles redden as he goes down. The views stay clear of the insets --stage-top, --stage-right
 * and --stage-bottom, which are for controls over the canvas.
 */
@Component({
  selector: 'app-push-up-canvas',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas role="img" [attr.aria-label]="'Animation: how to do a push-up' | t"></canvas>
    <div #stage class="stage"></div>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      overflow: hidden;
      background: radial-gradient(circle at 50% 35%, var(--x-surface), var(--x-hover));
    }
    canvas {
      display: block;
      position: absolute;
      width: 100%;
      height: 100%;
    }
    .stage {
      position: absolute;
      inset: var(--stage-top, 0) var(--stage-right, 0) var(--stage-bottom, 0) 0;
      pointer-events: none;
    }
  `,
})
export class PushUpCanvas {
  /** Turning it on starts the exercise again from the top; then every finished push-up is reported. */
  readonly counting = input(false);
  /** Push-ups finished since counting started. */
  readonly count = output<number>();
  readonly phase = output<'down' | 'up'>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private ctx!: CanvasRenderingContext2D;
  private man: PushUpRenderer | null = null;
  private seconds = 0;
  private reported = 0;
  private lastPhase = '';
  private colors = { text: '', muted: '', line: '', accent: '', font: '' };

  constructor() {
    const destroy = inject(DestroyRef);
    effect(() => {
      if (this.counting()) this.seconds = this.reported = 0;
    });
    afterNextRender(() => {
      const ctx = this.canvas().nativeElement.getContext('2d');
      if (!ctx) return;
      this.ctx = ctx;
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let frame = 0;
      let last = performance.now();
      const tick = (now: number) => {
        // A page in the background gets no frames: the exercise waits for it.
        this.seconds += Math.min(0.5, Math.max(0, now - last) / 1000);
        last = now;
        this.report();
        // Without motion: the bottom of the push-up, the position that says most.
        this.draw(still ? 1 : pushUpAt(this.seconds).depth);
        frame = requestAnimationFrame(tick);
      };

      PushUpRenderer.load().then(
        (man) => (this.man = man),
        (err) => console.error('push-up model', err),
      );
      const theme = new MutationObserver(() => this.readColors());
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });
      this.readColors();
      frame = requestAnimationFrame(tick);
      destroy.onDestroy(() => {
        cancelAnimationFrame(frame);
        theme.disconnect();
        this.man?.dispose();
        this.man = null;
      });
    });
  }

  private report(): void {
    const { phase } = pushUpAt(this.seconds);
    if (phase !== this.lastPhase) this.phase.emit((this.lastPhase = phase) as 'down' | 'up');
    const done = pushUpsDone(this.seconds);
    if (this.counting() && done > this.reported) this.count.emit((this.reported = done));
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

  private draw(depth: number): void {
    const { ctx, colors } = this;
    const canvas = this.canvas().nativeElement;
    const stage = this.stage().nativeElement;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(canvas.clientWidth * dpr);
    const height = Math.round(canvas.clientHeight * dpr);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);

    const { scale, views } = arrange(stage.offsetLeft, stage.offsetTop, stage.clientWidth, stage.clientHeight);
    for (const view of views) {
      const x = (cm: number) => view.x + (cm - view.box.left) * scale;
      const y = (cm: number) => view.y + (view.box.top - cm) * scale;

      // The mat: its edge, or the whole of it from above.
      ctx.fillStyle = colors.accent;
      ctx.beginPath();
      if (view.projection === 'top') {
        ctx.globalAlpha = 0.16;
        ctx.roundRect(x(-14), y(42), 194 * scale, 84 * scale, 5 * scale);
      } else {
        const from = view.projection === 'side' ? -14 : -42;
        ctx.globalAlpha = 0.45;
        ctx.roundRect(x(from), y(0), (view.projection === 'side' ? 194 : 84) * scale, 2.2 * scale, 1.1 * scale);
      }
      ctx.fill();
      ctx.globalAlpha = 1;

      if (view.projection === 'side') {
        // The straight line the body keeps.
        const body = pushUpFrames(depth)[1];
        const above = (along: number): [number, number] => [
          x(body.o[0] + body.x[0] * along + body.y[0] * 19),
          y(body.o[1] + body.x[1] * along + body.y[1] * 19),
        ];
        ctx.strokeStyle = colors.accent;
        ctx.lineWidth = Math.max(1.5, 0.8 * scale);
        ctx.lineCap = 'round';
        ctx.setLineDash([5 * scale, 4 * scale]);
        ctx.beginPath();
        ctx.moveTo(...above(2));
        ctx.lineTo(...above(146));
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = colors.muted;
      ctx.font = `700 ${Math.max(11, Math.min(16, 7 * scale))}px ${colors.font}`;
      ctx.textBaseline = 'top';
      ctx.fillText(t(LABELS[view.projection]), view.x + 12, view.y);
    }

    if (this.man) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.man.render(width, height, dpr, scale, views, depth, colors.accent), 0, 0);
    }
  }
}
