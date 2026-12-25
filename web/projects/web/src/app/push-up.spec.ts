import { Point, pushUpAt, pushUpPose } from './ui/push-up';

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

describe('push-up', () => {
  it('keeps the bones their length and the body straight all the way', () => {
    for (let depth = 0; depth <= 1; depth += 0.05) {
      const p = pushUpPose(depth);
      expect(distance(p.shoulder, p.elbow)).toBeCloseTo(30);
      expect(distance(p.elbow, p.wrist)).toBeCloseTo(29);
      expect(distance(p.ankle, p.hip) + distance(p.hip, p.shoulder)).toBeCloseTo(distance(p.ankle, p.shoulder));
    }
  });

  it('straightens the arms at the top and bends them back at the bottom', () => {
    const top = pushUpPose(0);
    expect(distance(top.shoulder, top.wrist)).toBeGreaterThan(58);
    const bottom = pushUpPose(1);
    expect(bottom.shoulder.y).toBeCloseTo(22);
    expect(bottom.elbow.x).toBeLessThan(bottom.wrist.x);
    expect(bottom.elbow.y).toBeGreaterThan(bottom.shoulder.y);
  });

  it('goes down, then up, and repeats', () => {
    expect(pushUpAt(0)).toEqual({ depth: 0, phase: 'down' });
    expect(pushUpAt(2)).toEqual({ depth: 1, phase: 'down' });
    expect(pushUpAt(2.7).phase).toBe('up');
    expect(pushUpAt(3.5).depth).toBeCloseTo(0);
    expect(pushUpAt(3.9 + 0.9).depth).toBeCloseTo(0.5);
  });
});
