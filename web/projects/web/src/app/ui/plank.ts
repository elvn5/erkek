import type { Exercise, Frame, Vec } from './exercise';
import { FLOOR, add, cross, sub, unit } from './exercise';

/** The plank on the forearms: x goes from the toes towards the head. Mobile has a port, Plank.kt. */

/** The elbow and the wrist on the side of the viewer; the other side mirrors them. */
const ELBOW: Vec = [138.5, 4.8, 18.5];
const WRIST: Vec = [167.2, 3.4, 14.6];
const UPPER_ARM = 30;
/** Ankle to shoulder, and how steep this straight line is: from the ankles at 14 cm to the shoulders above the elbows. */
const BODY = 140;
const SIN = 20.8 / BODY;
const COS = Math.sqrt(1 - SIN * SIN);
/** Nobody is a statue: with every breath he rocks over his elbows by this angle to each side. */
const SWAY = 0.035;

const mirror = (v: Vec): Vec => [v[0], v[1], -v[2]];

/** The floor, the body, then the upper arm and the forearm of each side; the depth is that of the breath. */
function frames(depth: number): Frame[] {
  const sway = SWAY * (2 * depth - 1);
  const shoulder = add(ELBOW, [Math.sin(sway), Math.cos(sway), 0], UPPER_ARM);
  const x: Vec = [COS, SIN, 0];
  const body: Frame = { o: add([shoulder[0], shoulder[1], 0], x, -BODY), x, y: [-SIN, COS, 0], z: [0, 0, 1] };
  /** `outside` is where the outer side of the elbow looks. */
  const bone = (from: Vec, to: Vec, outside: Vec): Frame => {
    const along = unit(sub(to, from));
    const z = unit(cross(along, outside));
    return { o: from, x: along, y: cross(z, along), z };
  };
  const near = [bone(shoulder, ELBOW, [-1, 0, 0]), bone(ELBOW, WRIST, [0, -1, 0])];
  const far = near.map((f) => ({ o: mirror(f.o), x: mirror(f.x), y: mirror(f.y), z: mirror(f.z) }));
  return [FLOOR, body, ...near, ...far];
}

export const PLANK: Exercise = {
  model: 'plank-man.bin',
  restDepth: 0.5,
  hold: true,
  frames,
  boxes: {
    side: { left: -20, top: 80, width: 218, height: 86 },
    front: { left: -46, top: 80, width: 92, height: 86 },
    top: { left: -20, top: 52, width: 218, height: 100 },
  },
  mat: { back: -14, front: 192, side: 38 },
  shadow: [0.12, 0.2],
  line: { from: 2, to: 146, behind: 19 },
};
