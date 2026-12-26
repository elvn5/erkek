import type { Exercise, Frame, Vec } from './exercise';
import { FLOOR, add, bend, cross, sub, unit } from './exercise';

/** The pike push-up: hips up, legs straight, x goes from the toes towards the hands. Mobile has a port, PikePushUp.kt. */

/** The ankle and the hand on the side of the viewer; the other side mirrors them. */
const ANKLE: Vec = [0, 14, 8.8];
const WRIST: Vec = [106, 5, 24];
const SHIN = 44;
const THIGH = 42;
/** Along the body from where its line starts, as in the push-up, to the hips, the shoulders and the neck. */
const HIPS = 90;
const SHOULDERS = 140;
const NECK = 147;
const SHOULDER_WIDTH = 18.5;
const UPPER_ARM = 30;
const FOREARM = 29;
/** Where the shoulders are at the top and at the bottom: down and ahead, until the head almost touches the floor. */
const TOP: Vec = [73, 52, 0];
const BOTTOM: Vec = [87, 35, 0];
/** Where the elbows point. */
const ELBOW_OUT: Vec = [-0.6, 0.2, 0.75];

const mirror = (v: Vec): Vec => [v[0], v[1], -v[2]];

/** The floor, the body, the head, then the thigh, the shin, the upper arm and the forearm of each side. */
function frames(depth: number): Frame[] {
  const shoulders = add(TOP, sub(BOTTOM, TOP), depth);
  const feet: Vec = [ANKLE[0], ANKLE[1], 0];
  // The legs and the back stay straight, so the hips follow the shoulders.
  const hips = bend(feet, shoulders, SHIN + THIGH, SHOULDERS - HIPS, [0, 1, 0]).joint;
  /** A bone from one place to another in the plane of the side view, y to the back of the body. */
  const flat = (from: Vec, to: Vec): Frame => {
    const x = unit(sub(to, from));
    return { o: from, x, y: [-x[1], x[0], 0], z: [0, 0, 1] };
  };
  const trunk = flat(hips, shoulders);
  const body: Frame = { ...trunk, o: add(hips, trunk.x, -HIPS) };
  // He looks at his feet: the head goes on along the back, the chin a little to the chest.
  const chin = -0.15;
  const [sin, cos] = [Math.sin(chin), Math.cos(chin)];
  const head: Frame = {
    o: add(add(body.o, body.x, NECK), body.y, 1.2),
    x: unit(add(add([0, 0, 0], body.x, cos), body.y, sin)),
    y: unit(add(add([0, 0, 0], body.x, -sin), body.y, cos)),
    z: body.z,
  };

  const leg = flat(feet, hips);
  const shin: Frame = { ...leg, o: ANKLE };
  const thigh: Frame = { ...leg, o: add(ANKLE, leg.x, SHIN) };

  const shoulder = add(shoulders, body.z, SHOULDER_WIDTH);
  const { joint: elbow, along, out } = bend(shoulder, WRIST, UPPER_ARM, FOREARM, ELBOW_OUT);
  const z = cross(along, out);
  const arm = (from: Vec, to: Vec): Frame => {
    const x = unit(sub(to, from));
    return { o: from, x, y: cross(z, x), z };
  };

  const near = [thigh, shin, arm(shoulder, elbow), arm(elbow, WRIST)];
  const far = near.map((f) => ({ o: mirror(f.o), x: mirror(f.x), y: mirror(f.y), z: mirror(f.z) }));
  return [FLOOR, body, head, ...near, ...far];
}

export const PIKE_PUSH_UP: Exercise = {
  model: 'pike-push-up-man.bin',
  restDepth: 0.5,
  frames,
  height: 112,
  mat: { back: -18, front: 140, side: 44 },
  shadow: [0.1, 0.16],
  line: { from: 88, to: 146, behind: 19 },
};
