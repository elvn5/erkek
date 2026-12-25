import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { setLang } from './core/i18n/i18n';
import { BodyTrainingPage } from './pages/body-training';
import { REST_DEPTH, Vec, pushUpAt, pushUpFrames, pushUpMatrices, pushUpsDone, sub } from './ui/push-up';
import { PushUpCanvas } from './ui/push-up-canvas';
import { arrange } from './ui/push-up-views';

const distance = (a: Vec, b: Vec) => Math.hypot(...sub(a, b));

describe('push-up', () => {
  it('bends the arms from straight to 90° with the elbows out and back', () => {
    for (let depth = 0; depth <= 1; depth += 0.05) {
      const [, , upper, fore, upper2] = pushUpFrames(depth);
      expect(distance(upper.o, fore.o)).toBeCloseTo(30);
      // The forearm always reaches the hand, which stays on the floor.
      expect(fore.o.map((v, i) => v + fore.x[i] * 29)[1]).toBeCloseTo(5);
      expect(upper2.o[2]).toBeCloseTo(-upper.o[2]);
    }
    const [, , top, topFore] = pushUpFrames(0);
    expect(distance(top.o, [124, 5, 26])).toBeGreaterThan(57);
    expect(topFore.o[2]).toBeGreaterThan(top.o[2]);
    const [, , bottom, bottomFore] = pushUpFrames(1);
    expect(bottom.o[1]).toBeCloseTo(22);
    expect(bottomFore.o[0]).toBeLessThan(bottom.o[0]);
    expect(bottomFore.o[2]).toBeGreaterThan(bottom.o[2] + 10);
  });

  it('leaves the model as it is at the depth it was built for', () => {
    const m = pushUpMatrices(REST_DEPTH);
    m.forEach((v, i) => expect(v).toBeCloseTo((i % 16) % 5 === 0 ? 1 : 0, 3));
  });

  it('goes down, then up, and repeats', () => {
    expect(pushUpAt(0)).toEqual({ depth: 0, phase: 'down' });
    expect(pushUpAt(2)).toEqual({ depth: 1, phase: 'down' });
    expect(pushUpAt(2.7).phase).toBe('up');
    expect(pushUpAt(3.5).depth).toBeCloseTo(0);
    expect(pushUpAt(3.9 + 0.9).depth).toBeCloseTo(0.5);
  });

  it('counts a push-up when the arms are straight again', () => {
    expect([0, 3.2, 3.4, 7.1, 7.3].map(pushUpsDone)).toEqual([0, 0, 1, 1, 2]);
  });

  it('fits the three views into any screen without overlaps', () => {
    for (const [w, h] of [
      [375, 540],
      [1280, 500],
      [560, 300],
      [1000, 1100],
    ]) {
      const { scale, views } = arrange(10, 20, w, h);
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
  });

  it('counts a set, lets it be corrected and saves it once', async () => {
    setLang('en');
    // The canvas needs a browser that draws; here its events are enough.
    TestBed.overrideComponent(PushUpCanvas, { set: { template: '<canvas #canvas></canvas><div #stage></div>' } });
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
    http.expectOne('/api/v1/me/level').flush({ level: 1, questsCompleted: 0, pushUps: 95, pushUpsPerLevel: 100 });
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const click = async (text: string) => {
      const all = [...el.querySelectorAll<HTMLElement>('.panel button')];
      all.find((b) => b.textContent!.trim() === text || b.getAttribute('aria-label') === text)!.click();
      await fixture.whenStable();
    };
    expect(el.textContent).toContain('Push-ups left until level 2: 5');

    await click('Start a set');
    const canvas = fixture.debugElement.children.find((c) => c.componentInstance instanceof PushUpCanvas)!;
    canvas.componentInstance.count.emit(6);
    await fixture.whenStable();
    expect(el.querySelector('.reps')!.textContent).toBe('6');
    await click('Finish');
    await click('One less');
    await click('Save');
    const failed = http.expectOne((r) => r.method === 'PUT');
    expect(failed.request.body).toEqual({ count: 5 });
    failed.flush({ error: 'internal error' }, { status: 500, statusText: '' });
    await fixture.whenStable();

    // The second try sends the same set.
    await click('Save');
    const saved = http.expectOne((r) => r.method === 'PUT');
    expect(saved.request.url).toBe(failed.request.url);
    saved.flush({ level: 2, questsCompleted: 0, pushUps: 100, pushUpsPerLevel: 100 });
    await fixture.whenStable();
    expect(toast.add).toHaveBeenLastCalledWith(expect.objectContaining({ summary: 'You reached level 2!' }));
    expect(el.textContent).toContain('Push-ups left until level 3: 100');
    vi.restoreAllMocks();
  });
});
