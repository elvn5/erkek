import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Level } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { setLang } from './core/i18n/i18n';
import { BodyTrainingPage } from './pages/body-training';
import { ExerciseId } from './pages/exercises';
import { Vec, add, dot, matrices, momentAt, repsDone, sub } from './ui/exercise';
import { ExerciseCanvas } from './ui/exercise-canvas';
import { arrange } from './ui/exercise-views';
import { PLANK } from './ui/plank';
import { PUSH_UP } from './ui/push-up';
import { SQUAT } from './ui/squat';

const distance = (a: Vec, b: Vec) => Math.hypot(...sub(a, b));

/** Opens the training page with a level that has `done`. */
async function open(id: ExerciseId, done: Partial<Level>) {
  const level = {
    level: 1,
    questsCompleted: 0,
    pushUps: 0,
    pushUpsPerLevel: 100,
    squats: 0,
    squatsPerLevel: 100,
    plankSeconds: 0,
    plankSecondsPerLevel: 300,
  };
  setLang('en');
  // The canvas needs a browser that draws; here its events are enough.
  TestBed.overrideComponent(ExerciseCanvas, { set: { template: '<canvas #canvas></canvas><div #stage></div>' } });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const toast = { add: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: MessageService, useValue: toast },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(BodyTrainingPage);
  fixture.componentRef.setInput('exercise', id);
  http.expectOne('/api/v1/me/level').flush({ ...level, ...done });
  await fixture.whenStable();
  const el: HTMLElement = fixture.nativeElement;
  const click = async (text: string) => {
    const all = [...el.querySelectorAll<HTMLElement>('.panel button')];
    all.find((b) => b.textContent!.trim() === text || b.getAttribute('aria-label') === text)!.click();
    await fixture.whenStable();
  };
  const canvas = fixture.debugElement.children.find((c) => c.componentInstance instanceof ExerciseCanvas)!;
  const settle = () => fixture.whenStable();
  const count = async (n: number) => {
    canvas.componentInstance.count.emit(n);
    await settle();
  };
  return { http, el, click, count, settle, toast, level };
}

describe('exercises', () => {
  it('push-up: bends the arms from straight to 90° with the elbows out and back', () => {
    for (let depth = 0; depth <= 1; depth += 0.05) {
      const [, , upper, fore, upper2] = PUSH_UP.frames(depth);
      expect(distance(upper.o, fore.o)).toBeCloseTo(30);
      // The forearm always reaches the hand, which stays on the floor.
      expect(fore.o.map((v, i) => v + fore.x[i] * 29)[1]).toBeCloseTo(5);
      expect(upper2.o[2]).toBeCloseTo(-upper.o[2]);
    }
    const [, , top, topFore] = PUSH_UP.frames(0);
    expect(distance(top.o, [124, 5, 26])).toBeGreaterThan(57);
    expect(topFore.o[2]).toBeGreaterThan(top.o[2]);
    const [, , bottom, bottomFore] = PUSH_UP.frames(1);
    expect(bottom.o[1]).toBeCloseTo(22);
    expect(bottomFore.o[0]).toBeLessThan(bottom.o[0]);
    expect(bottomFore.o[2]).toBeGreaterThan(bottom.o[2] + 10);
  });

  it('squat: goes down until the thighs are level, with the feet on the floor and the balance over them', () => {
    let last = Infinity;
    for (let depth = 0; depth <= 1.001; depth += 0.05) {
      const [, body, , thigh, shin, upper, , thigh2] = SQUAT.frames(depth);
      const hip = add(thigh.o, thigh.x, 44);
      // The shin stands on the ankle and meets the thigh at the knee; the thigh reaches the hip of the body.
      expect(distance(shin.o, [0, 9, 14])).toBeCloseTo(0);
      expect(distance(add(shin.o, shin.x, 44), thigh.o)).toBeCloseTo(0);
      expect(distance(hip, add(add(body.o, body.x, 90), [0, 0, 8.8]))).toBeCloseTo(0);
      expect(thigh2.o[2]).toBeCloseTo(-thigh.o[2]);
      expect(hip[1]).toBeLessThan(last);
      last = hip[1];
      // The shoulders stay over the feet, the knees go ahead and out, not in.
      expect(upper.o[0]).toBeGreaterThan(-5);
      expect(upper.o[0]).toBeLessThan(15);
      expect(thigh.o[2]).toBeGreaterThan(10);
    }
    const [, , , standing] = SQUAT.frames(0);
    expect(standing.x[1]).toBeGreaterThan(0.98);
    const [, , , sitting] = SQUAT.frames(1);
    expect(Math.abs(sitting.x[1])).toBeLessThan(0.05);
  });

  it('plank: keeps the body straight and the elbows on the floor under the shoulders', () => {
    for (const depth of [0, 0.5, 1]) {
      const [, body, upper, fore, upper2] = PLANK.frames(depth);
      expect(distance(upper.o, fore.o)).toBeCloseTo(30);
      expect(distance(fore.o, [138.5, 4.8, 18.5])).toBeCloseTo(0);
      expect(Math.abs(upper.o[0] - fore.o[0])).toBeLessThan(1.5);
      expect(upper2.o[2]).toBeCloseTo(-upper.o[2]);
      // The ankles stay in the shoes.
      expect(distance(body.o, [0, 14, 0])).toBeLessThan(1.5);
    }
  });

  it('leaves a model as it is at the depth it was built for, and never deforms a bone', () => {
    for (const exercise of [PUSH_UP, SQUAT, PLANK]) {
      const m = matrices(exercise, exercise.restDepth);
      m.forEach((v, i) => expect(v).toBeCloseTo((i % 16) % 5 === 0 ? 1 : 0, 3));
      for (const f of exercise.frames(0.8)) {
        expect([dot(f.x, f.y), dot(f.y, f.z), dot(f.x, f.z)].every((v) => Math.abs(v) < 1e-9)).toBe(true);
        for (const axis of [f.x, f.y, f.z]) expect(Math.hypot(...axis)).toBeCloseTo(1);
      }
    }
  });

  it('goes down, then up, and repeats', () => {
    expect(momentAt(0)).toEqual({ depth: 0, phase: 'down' });
    expect(momentAt(2)).toEqual({ depth: 1, phase: 'down' });
    expect(momentAt(2.7).phase).toBe('up');
    expect(momentAt(3.5).depth).toBeCloseTo(0);
    expect(momentAt(3.9 + 0.9).depth).toBeCloseTo(0.5);
  });

  it('counts a repetition when he is at the top again', () => {
    expect([0, 3.2, 3.4, 7.1, 7.3].map(repsDone)).toEqual([0, 0, 1, 1, 2]);
  });

  it('breathes evenly while holding, also before the time starts', () => {
    expect(momentAt(1, true)).toEqual({ depth: expect.closeTo(0.5), phase: 'down' });
    expect(momentAt(3, true)).toEqual({ depth: expect.closeTo(0.5), phase: 'up' });
    expect(momentAt(-3, true)).toEqual(momentAt(1, true));
  });

  it('fits the three views into any screen without overlaps', () => {
    for (const [w, h] of [
      [375, 540],
      [1280, 500],
      [560, 300],
      [1000, 1100],
    ]) {
      for (const { boxes } of [PUSH_UP, SQUAT, PLANK]) {
        const { scale, views } = arrange(boxes, 10, 20, w, h);
        const rects = views.map((v) => [v.x, v.y, v.x + v.box.width * scale, v.y + v.box.height * scale]);
        expect(rects).toHaveLength(3);
        rects.forEach(([l, t, r, b], i) => {
          expect(l).toBeGreaterThan(9.99);
          expect(t).toBeGreaterThan(19.99);
          expect(r).toBeLessThan(10.01 + w);
          expect(b).toBeLessThan(20.01 + h);
          rects.slice(i + 1).forEach(([l2, t2, r2, b2]) => expect(l < r2 && l2 < r && t < b2 && t2 < b).toBe(false));
        });
      }
    }
  });

  it('gives time to get into the plank, then counts its seconds', async () => {
    const { http, el, click, count, toast, level } = await open('plank', { plankSeconds: 280 });
    expect(el.textContent).toContain('Plank left until level 2: 0:20');
    await click('Start a set');
    expect(el.textContent).toContain('Get into position');
    expect(el.querySelector('.reps')!.textContent).toBe('5');
    await click('Finish');
    expect(el.textContent).toContain('Start a set');

    await click('Start a set');
    await count(-1);
    expect(el.querySelector('.reps')!.textContent).toBe('1');
    await count(68);
    expect(el.querySelector('.reps')!.textContent).toBe('1:08');
    await click('Finish');
    await click('5 seconds less');
    await click('Save');
    const saved = http.expectOne((r) => r.method === 'PUT');
    expect(saved.request.url).toContain('/api/v1/me/plank/');
    expect(saved.request.body).toEqual({ count: 63 });
    saved.flush({ ...level, level: 2, plankSeconds: 343 });
    expect(toast.add).toHaveBeenLastCalledWith(
      expect.objectContaining({ summary: 'You reached level 2!', detail: '+1:03' }),
    );
    vi.restoreAllMocks();
  });

  it.each([
    { id: 'push-ups', plural: 'Push-ups', reps: 'pushUps' },
    { id: 'squats', plural: 'Squats', reps: 'squats' },
  ] as const)('counts a set of $id, lets it be corrected and saves it once', async ({ id, plural, reps }) => {
    const { http, el, click, count, settle, toast, level } = await open(id, { [reps]: 95 });
    expect(el.textContent).toContain(`${plural} left until level 2: 5`);

    await click('Start a set');
    await count(6);
    expect(el.querySelector('.reps')!.textContent).toBe('6');
    await click('Finish');
    await click('One less');
    await click('Save');
    const failed = http.expectOne((r) => r.method === 'PUT');
    expect(failed.request.url).toContain(`/api/v1/me/${id}/`);
    expect(failed.request.body).toEqual({ count: 5 });
    failed.flush({ error: 'internal error' }, { status: 500, statusText: '' });
    await settle();

    // The second try sends the same set.
    await click('Save');
    const saved = http.expectOne((r) => r.method === 'PUT');
    expect(saved.request.url).toBe(failed.request.url);
    saved.flush({ ...level, level: 2, [reps]: 100 });
    await settle();
    expect(toast.add).toHaveBeenLastCalledWith(expect.objectContaining({ summary: 'You reached level 2!' }));
    expect(el.textContent).toContain(`${plural} left until level 3: 100`);
    vi.restoreAllMocks();
  });
});
