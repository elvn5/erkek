import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Level } from '@erkek/shared';
import { MessageService } from 'primeng/api';
import { setLang } from './core/i18n/i18n';
import { BodyTrainingPage } from './pages/body-training';
import { EXERCISES, ExerciseId } from './pages/exercises';
import { Vec, add, dot, matrices, momentAt, sub } from './ui/exercise';
import { ExerciseCanvas } from './ui/exercise-canvas';
import { Orbit, VIEWS, camera } from './ui/orbit';
import { HANDSTAND_PUSH_UP } from './ui/handstand-push-up';
import { NECK_CURL } from './ui/neck-curl';
import { NECK_EXTENSION } from './ui/neck-extension';
import { PIKE_PUSH_UP } from './ui/pike-push-up';
import { PLANK } from './ui/plank';
import { PUSH_UP } from './ui/push-up';
import { SIDE_PLANK_RAISE } from './ui/side-plank-raise';
import { SQUAT } from './ui/squat';

const ALL = [PUSH_UP, SQUAT, PLANK, PIKE_PUSH_UP, HANDSTAND_PUSH_UP, SIDE_PLANK_RAISE, NECK_CURL, NECK_EXTENSION];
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
    pikePushUps: 0,
    pikePushUpsPerLevel: 100,
    handstandPushUps: 0,
    handstandPushUpsPerLevel: 100,
    sidePlankRaises: 0,
    sidePlankRaisesPerLevel: 100,
    neckCurls: 0,
    neckCurlsPerLevel: 100,
    neckExtensions: 0,
    neckExtensionsPerLevel: 100,
  };
  setLang('en');
  // The canvas needs a browser that draws; here its events are enough.
  TestBed.overrideComponent(ExerciseCanvas, { set: { template: '<canvas #canvas></canvas>' } });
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
  const type = async (text: string) => {
    const field = el.querySelector<HTMLInputElement>('input.reps')!;
    field.value = text;
    field.dispatchEvent(new Event('input'));
    await settle();
    return field.value;
  };
  return { http, el, click, count, type, settle, toast, level };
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

  it('pike push-up: keeps the legs straight, the hips up and the hands in place', () => {
    for (const depth of [0, 0.5, 1]) {
      const [, body, , thigh, shin, upper, fore] = PIKE_PUSH_UP.frames(depth);
      const hips = add(body.o, body.x, 90);
      const shoulders = add(body.o, body.x, 140);
      expect(dot(thigh.x, shin.x)).toBeCloseTo(1);
      expect(distance(add(shin.o, shin.x, 86), add(hips, [0, 0, 1], 8.8))).toBeCloseTo(0);
      expect(hips[1]).toBeGreaterThan(shoulders[1] + 35);
      expect(distance(add(upper.o, upper.x, 30), fore.o)).toBeCloseTo(0);
      expect(distance(add(fore.o, fore.x, 29), [106, 5, 24])).toBeCloseTo(0);
    }
  });

  it('handstand push-up: goes down in one line, balanced over the hands, and the head stays off the floor', () => {
    let last = Infinity;
    for (const depth of [0, 0.25, 0.5, 0.75, 1]) {
      const [, body, head, thigh, shin, upper, fore] = HANDSTAND_PUSH_UP.frames(depth);
      const hip = add(add(body.o, body.x, 90), body.z, 8.8);
      expect(dot(thigh.x, shin.x)).toBeCloseTo(1);
      expect(dot(thigh.x, body.x)).toBeGreaterThan(0.999);
      expect(distance(add(shin.o, shin.x, 86), hip)).toBeCloseTo(0);
      expect(add(body.o, body.x, 95)[0]).toBeCloseTo(-5);
      expect(distance(add(upper.o, upper.x, 30), fore.o)).toBeCloseTo(0);
      expect(distance(add(fore.o, fore.x, 29), [0, 5, 24])).toBeCloseTo(0);
      const crown = add(head.o, head.x, 30)[1];
      expect(crown).toBeGreaterThan(1);
      expect(crown).toBeLessThan(last);
      last = crown;
    }
    expect(last).toBeLessThan(8);
  });

  it('side plank: the body is straight at the top, over the elbow that stays where it is', () => {
    const [, top, topLegs, , , topUpper] = SIDE_PLANK_RAISE.frames(0);
    expect(dot(top.x, topLegs.x)).toBeCloseTo(1);
    expect(topUpper.x[1]).toBeCloseTo(-1);
    for (const depth of [0, 0.5, 1]) {
      const [, body, legs, , , upper, fore] = SIDE_PLANK_RAISE.frames(depth);
      expect(distance(add(body.o, body.x, 90), add(legs.o, legs.x, 90))).toBeCloseTo(0);
      expect(distance(upper.o, add(add(body.o, body.x, 140), body.z, -18.5))).toBeCloseTo(0);
      expect(distance(add(upper.o, upper.x, 30), fore.o)).toBeCloseTo(0);
      expect(distance(fore.o, add(topUpper.o, topUpper.x, 30))).toBeCloseTo(0);
    }
  });

  it.each([NECK_CURL, NECK_EXTENSION])(
    '$model: only the head moves, up at the top, and the limbs hold together',
    (e) => {
      const [top, bottom] = [e.frames(0), e.frames(1)];
      top.forEach((bone, i) => {
        if (i !== 2) expect(bone).toEqual(bottom[i]);
      });
      const crown = (f: typeof top) => add(f[2].o, f[2].x, 22)[1];
      expect(crown(top)).toBeGreaterThan(crown(bottom) + 12);
      const [, body, , thigh, shin, upper, fore] = top;
      expect(distance(add(shin.o, shin.x, 44), thigh.o)).toBeLessThan(0.1);
      expect(distance(add(thigh.o, thigh.x, 42), add(add(body.o, body.x, 90), [0, 0, 8.8]))).toBeLessThan(0.3);
      expect(distance(upper.o, add(add(body.o, body.x, 140), body.z, 18.5))).toBeCloseTo(0);
      expect(distance(add(upper.o, upper.x, 30), fore.o)).toBeCloseTo(0);
    },
  );

  it('leaves a model as it is at the depth it was built for, and never deforms a bone', () => {
    for (const exercise of ALL) {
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

  it('breathes evenly while holding, also before the time starts', () => {
    expect(momentAt(1, true)).toEqual({ depth: expect.closeTo(0.5), phase: 'down' });
    expect(momentAt(3, true)).toEqual({ depth: expect.closeTo(0.5), phase: 'up' });
    expect(momentAt(-3, true)).toEqual(momentAt(1, true));
  });

  it('shows all of the scene from anywhere, in its part of the screen', () => {
    const [w, h] = [1000, 800];
    for (const exercise of ALL) {
      for (const area of [
        { left: 100, top: 50, width: 300, height: 600 },
        { left: 0, top: 300, width: 1000, height: 200 },
      ]) {
        for (const shot of [...Object.values(VIEWS), new Orbit().shot, { yaw: 4, pitch: 0.9, zoom: 1 }]) {
          const { matrix: m, eye } = camera(exercise, shot, area, w, h);
          expect(eye[1]).toBeGreaterThan(0);
          const { mat, height } = exercise;
          const xs: number[] = [];
          const ys: number[] = [];
          for (const x of [mat.back, mat.front])
            for (const y of [0, height])
              for (const z of [-mat.side, mat.side]) {
                const [cx, cy, cz, cw] = [0, 1, 2, 3].map((i) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);
                expect(cw).toBeGreaterThan(0);
                expect(Math.abs(cz / cw)).toBeLessThan(1);
                xs.push(((cx / cw + 1) / 2) * w);
                ys.push(((1 - cy / cw) / 2) * h);
              }
          const spare = [
            Math.min(...xs) - area.left,
            area.left + area.width - Math.max(...xs),
            Math.min(...ys) - area.top,
            area.top + area.height - Math.max(...ys),
          ];
          // Nothing sticks out, and it could not be larger.
          expect(Math.min(...spare)).toBeCloseTo(0, 2);
        }
      }
    }
  });

  it('turns the camera with the finger and brings it to a view the short way', () => {
    const orbit = new Orbit();
    const start = { ...orbit.shot };
    orbit.step(1);
    expect(orbit.shot.yaw).not.toBe(start.yaw);
    orbit.turn(6, 9);
    expect(orbit.free).toBe(false);
    expect(orbit.shot.pitch).toBe(Math.PI / 2);
    orbit.turn(0, -9);
    expect(orbit.shot.pitch).toBe(0);
    orbit.zoom(100);
    expect(orbit.shot.zoom).toBe(3);

    orbit.show('side');
    for (let i = 0; i < 100; i++) orbit.step(0.05);
    expect(orbit.shot.yaw).toBeCloseTo(2 * Math.PI);
    expect(orbit.shot.zoom).toBeCloseTo(1);
    orbit.show();
    orbit.step(0, true);
    expect(orbit.free).toBe(true);
    expect(orbit.shot.pitch).toBe(start.pitch);
  });

  it('gives time to get into the plank, then counts its seconds', async () => {
    const { http, el, click, count, toast, level } = await open('plank', { plankSeconds: 280 });
    expect(el.textContent).toContain('Plank left until body level 2: 0:20');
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
    expect(saved.request.body).toEqual({ count: 63, day: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
    saved.flush({ ...level, level: 2, plankSeconds: 343 });
    expect(toast.add).toHaveBeenLastCalledWith(
      expect.objectContaining({ summary: 'Your body reached level 2!', detail: '+1:03' }),
    );
    vi.restoreAllMocks();
  });

  it.each([
    { id: 'push-ups', plural: 'Push-ups', reps: 'pushUps' },
    { id: 'squats', plural: 'Squats', reps: 'squats' },
    { id: 'pike-push-ups', plural: 'Pike push-ups', reps: 'pikePushUps' },
    { id: 'handstand-push-ups', plural: 'Handstand push-ups', reps: 'handstandPushUps' },
    { id: 'side-plank-raises', plural: 'Side plank raises', reps: 'sidePlankRaises' },
    { id: 'neck-curls', plural: 'Neck curls', reps: 'neckCurls' },
    { id: 'neck-extensions', plural: 'Neck extensions', reps: 'neckExtensions' },
  ] as const)('asks how many of $id he did in a set and saves it once', async ({ id, plural, reps }) => {
    const { http, el, click, type, settle, toast, level } = await open(id, { [reps]: 95 });
    expect(el.textContent).toContain(`${plural} left until body level 2: 5`);
    const why = el.querySelector('.why')!.textContent;
    expect(why).toContain(EXERCISES[id].why);
    expect(why).toContain(EXERCISES[id].muscles);

    await click('Start a set');
    // Nothing is counted for him.
    expect(el.querySelector('.reps')).toBeNull();
    await click('Finish');
    expect(el.querySelector<HTMLInputElement>('input.reps')!.value).toBe('');
    await click('Save');
    http.expectNone((r) => r.method === 'PUT');
    expect(await type('abc')).toBe('');
    expect(await type('5000')).toBe('1000');
    expect(await type('6')).toBe('6');
    await click('One less');
    await click('Save');
    const failed = http.expectOne((r) => r.method === 'PUT');
    expect(failed.request.url).toContain(`/api/v1/me/${id}/`);
    expect(failed.request.body).toEqual({ count: 5, day: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
    failed.flush({ error: 'internal error' }, { status: 500, statusText: '' });
    await settle();

    // The second try sends the same set.
    await click('Save');
    const saved = http.expectOne((r) => r.method === 'PUT');
    expect(saved.request.url).toBe(failed.request.url);
    saved.flush({ ...level, level: 2, [reps]: 100 });
    await settle();
    expect(toast.add).toHaveBeenLastCalledWith(expect.objectContaining({ summary: 'Your body reached level 2!' }));
    expect(el.textContent).toContain(`${plural} left until body level 3: 100`);
    vi.restoreAllMocks();
  });
});
