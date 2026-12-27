import { ChangeDetectionStrategy, Component, computed, effect, input } from '@angular/core';
import { money, percent } from '../core/format';
import { lang, t } from '../core/i18n/i18n';
import { INCOME, LiveCanvas, OUTCOME } from './live-canvas';

interface Drop {
  /** From 0 at the left to 1 at the right. */
  at: number;
  /** From -1 at the top to 1 at the bottom. */
  lane: number;
  buys: boolean;
}

/** The people who asked flow in on the left; as large a share of them as bought gets through to the right. */
@Component({
  selector: 'app-funnel-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas role="img" [attr.aria-label]="label()"></canvas>`,
  styles: `
    canvas {
      display: block;
      width: 100%;
      height: 150px;
    }
  `,
})
export class FunnelChart extends LiveCanvas {
  readonly leads = input.required<number>();
  readonly sales = input.required<number>();

  /** Some buy without having asked, so there may be more sales. */
  private readonly share = computed(() => (this.leads() ? Math.min(this.sales() / this.leads(), 1) : 0));
  protected readonly label = computed(
    () => `${t('Leads')}: ${money(this.leads())}. ${t('Sales')}: ${money(this.sales())}.`,
  );
  private shown = 0;
  private drops: Drop[] = [];
  private due = 0;

  constructor() {
    super();
    effect(() => {
      this.share();
      this.label();
      lang();
      this.redraw();
    });
  }

  protected draw(ctx: CanvasRenderingContext2D, dt: number): boolean {
    const { palette, width } = this;
    const [top, mid, half] = [30, 88, 48];
    this.shown = this.ease(this.shown, this.share(), dt, 1);
    // The way out is as wide as the share of those who buy, but never closed to the eye.
    const out = this.leads() ? Math.max(half * this.shown, 3) : 3;
    const wall = (at: number) => {
      const s = Math.min(Math.max((at - 0.3) / 0.4, 0), 1);
      return half + (out - half) * s * s * (3 - 2 * s);
    };
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) ctx.lineTo((width * i) / 40, mid - wall(i / 40));
    for (let i = 40; i >= 0; i--) ctx.lineTo((width * i) / 40, mid + wall(i / 40));
    ctx.closePath();
    ctx.fillStyle = INCOME;
    ctx.globalAlpha = 0.13;
    ctx.fill();
    ctx.globalAlpha = 1;

    if (this.leads() && !this.reducedMotion) {
      this.due -= dt;
      if (this.due <= 0) {
        this.due = 0.07;
        this.drops.push({ at: 0, lane: Math.random() * 1.8 - 0.9, buys: Math.random() < this.share() });
      }
    } else this.drops = [];
    this.drops = this.drops.filter((d) => {
      d.at += dt * 0.28;
      // Those who do not buy turn away at the narrowing.
      const lost = d.buys ? 0 : Math.max(0, (d.at - 0.36) / 0.16);
      if (d.at > 1 || lost > 1) return false;
      const y = mid + d.lane * (d.buys ? wall(d.at) : half + lost * 14);
      ctx.fillStyle = lost ? OUTCOME : INCOME;
      ctx.globalAlpha = Math.min(1, d.at * 12) * (1 - lost);
      ctx.beginPath();
      ctx.arc(d.at * width, y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      return true;
    });

    const bold = { bold: true, color: palette.text, size: 14 };
    this.text(ctx, `${t('Leads')}: ${money(this.leads())}`, 0, top - 16, bold);
    if (this.leads()) {
      this.text(ctx, percent(this.sales() / this.leads()), width / 2, top - 16, { align: 'center', size: 14 });
    }
    this.text(ctx, `${t('Sales')}: ${money(this.sales())}`, width, top - 16, { ...bold, align: 'right' });
    return this.shown !== this.share() || this.drops.length > 0 || (this.leads() > 0 && !this.reducedMotion);
  }
}
