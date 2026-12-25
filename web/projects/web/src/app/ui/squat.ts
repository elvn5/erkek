import type { Exercise, Frame, Vec } from './exercise';
import { FLOOR, add, bend, cross, sub, unit } from './exercise';

/** The squat: he looks along x, his feet stand around its zero. Mobile has a port, Squat.kt. */

/** The ankle, the hip joint and the shoulder on the side of the viewer; the other side mirrors them. */
const ANKLE: Vec = [0, 9, 14];
const HIP_WIDTH = 8.8;
const SHOULDER_WIDTH = 18.5;
const SHIN = 44;
const THIGH = 44;
/** Along the body from where its line starts, as in the push-up, to the hips, the shoulders and the neck. */
const HIPS = 90;
const SHOULDERS = 140;
const NECK = 147;
/** The knees go where the toes point: ahead and a little out. */
export const TOES_OUT = 0.3;
const KNEE: Vec = [1, 0, TOES_OUT];

const mix = (from: number, to: number, k: number) => from + (to - from) * k;
const degrees = (d: number) => (d * Math.PI) / 180;
const mirror = (v: Vec): Vec => [v[0], v[1], -v[2]];

/** The floor, the body, the head, then the thigh, the shin, the upper arm and the forearm of each side. */
function frames(depth: number): Frame[] {
  /** Something that leans ahead by an angle, like the body: x up along it, y to its back. */
  const leaning = (o: Vec, angle: number): Frame => {
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    return { o, x: [sin, cos, 0], y: [-cos, sin, 0], z: [0, 0, 1] };
  };
  // The hips go back and down until the thighs are level; the body leans to keep the balance over the feet.
  const hips: Vec = [mix(1, -23, depth), mix(96, 49, depth), 0];
  const lean = degrees(mix(3, 38, depth));
  const body = leaning(add(hips, leaning(hips, lean).x, -HIPS), lean);
  const head = leaning(add(add(body.o, body.x, NECK), body.y, 1.2), lean * 0.2);

  const hip = add(hips, [0, 0, HIP_WIDTH]);
  const { joint: knee, along, out } = bend(ANKLE, hip, SHIN, THIGH, KNEE);
  const hinge = cross(out, along);
  const leg = (from: Vec, to: Vec): Frame => {
    const x = unit(sub(to, from));
    return { o: from, x, y: cross(hinge, x), z: hinge };
  };

  // The arms hang at the top and reach ahead at the bottom, as a counterweight.
  const shoulder = add(add(body.o, body.x, SHOULDERS), body.z, SHOULDER_WIDTH);
  const raised = mix(4, 80, depth);
  const arm = (from: Vec, angle: number, aside: number): Frame => {
    const [sin, cos] = [Math.sin(degrees(angle)), Math.cos(degrees(angle))];
    const x = unit([sin, -cos, aside]);
    const z = unit(cross(x, [-cos, -sin, 0]));
    return { o: from, x, y: cross(z, x), z };
  };
  const upper = arm(shoulder, raised, mix(0.16, 0.02, depth));
  const fore = arm(add(upper.o, upper.x, 30), raised + 12, mix(0.04, -0.06, depth));

  const near = [leg(knee, hip), leg(ANKLE, knee), upper, fore];
  const far = near.map((f) => ({ o: mirror(f.o), x: mirror(f.x), y: mirror(f.y), z: mirror(f.z) }));
  return [FLOOR, body, head, ...near, ...far];
}

export const SQUAT: Exercise = {
  model: 'squat-man.bin',
  restDepth: 0.5,
  frames,
  boxes: {
    side: { left: -54, top: 202, width: 150, height: 208 },
    front: { left: -48, top: 202, width: 96, height: 208 },
    top: { left: -54, top: 52, width: 150, height: 100 },
  },
  mat: { back: -48, front: 90, side: 42 },
  shadow: [0.05, 0.07],
  line: { from: 88, to: 146, behind: 21 },
};
