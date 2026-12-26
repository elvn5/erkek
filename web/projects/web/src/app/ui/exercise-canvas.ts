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
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { TPipe } from '../core/i18n/i18n';
import { Message } from '../core/i18n/messages';
import { Exercise, GET_READY, momentAt, repsDone } from './exercise';
import { ManRenderer, Scene } from './man-renderer';
import { Area, Orbit, VIEWS, View, camera } from './orbit';

const TILES: { view: View; label: Message }[] = [
  { view: 'side', label: 'From the side' },
  { view: 'front', label: 'From the front' },
  { view: 'top', label: 'From above' },
];

/**
 * A man doing an exercise in 3D: dragging goes round him, the wheel or two fingers come closer. The small views show
 * him from the side, the front and above, and bring the camera there. The working muscles redden with the effort.
 *
 * The scene stays clear of --stage-top, --stage-right and --stage-bottom.
 */
@Component({
  selector: 'app-exercise-canvas',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas
      #canvas
      role="img"
      [attr.aria-label]="label() | t"
      (pointerdown)="down($event)"
      (pointermove)="move($event)"
      (pointerup)="up($event)"
      (pointercancel)="up($event)"
      (wheel)="wheel($event)"
    ></canvas>
    <div class="stage">
      <div #scene class="scene">
        @if (failed()) {
          <p class="hint">{{ 'This browser can’t show the 3D model' | t }}</p>
        } @else if (free()) {
          <p class="hint">{{ 'Drag to turn' | t }}</p>
        } @else {
          <button type="button" class="back" [attr.aria-label]="'Back to the 3D view' | t" (click)="show()">3D</button>
        }
      </div>
      <div class="tiles">
        @for (tile of tiles; track tile.view) {
          <button #tile type="button" (click)="show(tile.view)">{{ tile.label | t }}</button>
        }
      </div>
    </div>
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
      cursor: grab;
      touch-action: none;
    }
    canvas:active {
      cursor: grabbing;
    }
    .stage {
      position: absolute;
      inset: var(--stage-top, 0) var(--stage-right, 0) var(--stage-bottom, 0) 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
      pointer-events: none;
    }
    .scene {
      position: relative;
      flex: 1;
      min-width: 0;
      min-height: 0;
    }
    .hint {
      position: absolute;
      inset: auto 0 0;
      margin: 0;
      color: var(--x-muted);
      font-size: 13px;
      text-align: center;
    }
    button {
      border: 1px solid var(--x-border-strong);
      background: none;
      color: var(--x-muted);
      font: inherit;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      pointer-events: auto;
    }
    button:hover {
      border-color: var(--x-accent);
    }
    .back {
      position: absolute;
      top: 0;
      right: 16px;
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      padding: 0;
      border-radius: 50%;
      color: var(--x-text);
      font-size: 14px;
    }
    .tiles {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      width: 100%;
      max-width: 620px;
      height: clamp(84px, 20%, 130px);
      margin: 0 auto;
      padding: 0 16px;
      box-sizing: border-box;
    }
    .tiles button {
      display: flex;
      align-items: flex-start;
      padding: 5px 8px;
      border-radius: 10px;
    }
    @media (max-height: 520px) and (orientation: landscape) {
      .stage {
        flex-direction: row-reverse;
      }
      .tiles {
        grid-template-columns: none;
        grid-template-rows: repeat(3, 1fr);
        width: 130px;
        height: 100%;
        padding: 0 0 0 16px;
      }
    }
  `,
})
export class ExerciseCanvas {
  readonly exercise = input.required<Exercise>();
  /** What the animation shows, for those who do not see it. */
  readonly label = input.required<Message>();
  /**
   * Turning it on starts the exercise again from the top; then every finished repetition is reported. A position to
   * hold reports its seconds instead, from -GET_READY while he gets ready.
   */
  readonly counting = input(false);
  /** Repetitions finished since counting started, or seconds held. */
  readonly count = output<number>();
  readonly phase = output<'down' | 'up'>();

  protected readonly tiles = TILES;
  /** The camera swings by itself, as nobody has turned it. */
  protected readonly free = signal(true);
  protected readonly failed = signal(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly scene = viewChild<ElementRef<HTMLElement>>('scene');
  private readonly tileButtons = viewChildren<ElementRef<HTMLElement>>('tile');
  private readonly orbit = new Orbit();
  /** The fingers on the canvas. */
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private man: ManRenderer | null = null;
  private seconds = 0;
  private reported = 0;
  private lastPhase = '';
  private accent = '';

  constructor() {
    const destroy = inject(DestroyRef);
    effect(() => {
      if (!this.counting()) return;
      this.seconds = this.exercise().hold ? -GET_READY : 0;
      this.reported = -Infinity;
    });
    afterNextRender(() => {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let frame = 0;
      let last = performance.now();
      const tick = (now: number) => {
        // A page in the background gets no frames: the exercise waits for it.
        const elapsed = Math.min(0.5, Math.max(0, now - last) / 1000);
        last = now;
        this.seconds += elapsed;
        this.report();
        this.orbit.step(elapsed, still);
        // Without motion: the bottom of the movement, the position that says most.
        this.draw(still ? 1 : momentAt(this.seconds, this.exercise().hold).depth);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);

      const theme = new MutationObserver(() => this.readAccent());
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });
      this.readAccent();

      const canvas = this.canvas().nativeElement;
      const gl = ManRenderer.context(canvas);
      const load = () => {
        if (!gl) return this.failed.set(true);
        ManRenderer.load(this.exercise(), gl).then(
          (man) => (this.man = man),
          (err) => {
            // The context may go while the model loads; then it is loaded again.
            if (gl.isContextLost()) return;
            console.error('exercise model', err);
            this.failed.set(true);
          },
        );
      };
      // The system may take the graphics away, above all from a page in the background.
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.man = null;
      });
      canvas.addEventListener('webglcontextrestored', load);
      load();

      destroy.onDestroy(() => {
        cancelAnimationFrame(frame);
        theme.disconnect();
        canvas.removeEventListener('webglcontextrestored', load);
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
        this.man = null;
      });
    });
  }

  protected show(view?: View): void {
    this.orbit.show(view);
    this.free.set(!view);
  }

  protected down(e: PointerEvent): void {
    this.canvas().nativeElement.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  protected move(e: PointerEvent): void {
    const before = this.pointers.get(e.pointerId);
    if (!before) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...this.pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const apart = (p: typeof now) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
      this.orbit.zoom(apart(now) / apart(before));
    } else {
      this.orbit.turn((before.x - now.x) * 0.008, (now.y - before.y) * 0.008);
    }
    this.pointers.set(e.pointerId, now);
    this.free.set(this.orbit.free);
  }

  protected up(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
  }

  protected wheel(e: WheelEvent): void {
    e.preventDefault();
    this.orbit.zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.002)));
  }

  private report(): void {
    const { phase } = momentAt(this.seconds, this.exercise().hold);
    if (phase !== this.lastPhase) this.phase.emit((this.lastPhase = phase) as 'down' | 'up');
    const done = this.exercise().hold ? Math.floor(this.seconds) : repsDone(this.seconds);
    if (this.counting() && done > this.reported) this.count.emit((this.reported = done));
  }

  private readAccent(): void {
    this.accent = getComputedStyle(document.documentElement).getPropertyValue('--x-accent').trim();
  }

  private draw(depth: number): void {
    const canvas = this.canvas().nativeElement;
    const scene = this.scene()?.nativeElement;
    if (!this.man || !scene) return;
    const all = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(all.width * dpr);
    const height = Math.round(all.height * dpr);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    /** Where an element is on the canvas, without `margins` in CSS pixels: at the sides, above and below. */
    const area = (el: HTMLElement, [sides, above, below] = [0, 0, 0]): Area => {
      const r = el.getBoundingClientRect();
      return {
        left: (r.left - all.left + sides) * dpr,
        top: (r.top - all.top + above) * dpr,
        width: Math.max(1, r.width - 2 * sides) * dpr,
        height: Math.max(1, r.height - above - below) * dpr,
      };
    };
    const exercise = this.exercise();
    const scenes: Scene[] = [
      { clip: area(scene), camera: camera(exercise, this.orbit.shot, area(scene, [12, 8, 24]), width, height) },
      ...this.tileButtons().map(({ nativeElement: tile }, i) => ({
        small: true,
        clip: area(tile, [1, 1, 1]),
        camera: camera(exercise, VIEWS[TILES[i].view], area(tile, [6, 22, 6]), width, height),
      })),
    ];
    this.man.render(scenes, depth, this.accent);
  }
}
