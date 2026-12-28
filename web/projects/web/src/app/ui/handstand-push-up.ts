import type { Exercise, Frame, Vec } from './exercise';
import { FLOOR, add, bend, cross, sub, unit } from './exercise';

/** The handstand push-up: upside down over the hands, x goes where he looks. Mobile has a port, HandstandPushUp.kt. */

/** The hand on the side of the viewer; the other side mirrors it. */
const WRIST: Vec = [0, 5, 24];
const SHIN = 44;
const THIGH = 42;
/** Along the body from where its line starts, as in the push-up, to the hips, the shoulders and the neck. */
const HIPS = 90;
const SHOULDERS = 140;
const NECK = 147;
const HIP_WIDTH = 8.8;
/** The feet are closer to each other than the hips. */
const ANKLE_WIDTH = 6;
const SHOULDER_WIDTH = 18.5;
const UPPER_ARM = 30;
const FOREARM = 29;
/** Where the shoulders are at the top and at the bottom: down and over the fingers, until the head almost touches the floor. */
const TOP: Vec = [-3, 63, 0];
const BOTTOM: Vec = [-14, 41, 0];
/** The middle of his weight, along the body: it stays over the palms, at this x, so the legs lean one way as the shoulders go the other. */
const WEIGHT = 95;
const BALANCE = -5;
/** Where the elbows point. */
const ELBOW_OUT: Vec = [0.6, 0, 0.75];
/** He looks at the floor between his hands: the head is a little back. */
const LOOK = 0.15;

const mirror = (v: Vec): Vec => [v[0], v[1], -v[2]];

/** The floor, the body, the head, then the thigh, the shin, the upper arm and the forearm of each side. */
function frames(depth: number): Frame[] {
  const shoulders = add(TOP, sub(BOTTOM, TOP), depth);
  const lean = (shoulders[0] - BALANCE) / (SHOULDERS - WEIGHT);
  const down: Vec = [lean, -Math.sqrt(1 - lean * lean), 0];
  const body: Frame = {
    o: add(shoulders, down, -SHOULDERS),
    x: down,
    y: [down[1], -down[0], 0],
    z: [0, 0, 1],
  };
  const [sin, cos] = [Math.sin(LOOK), Math.cos(LOOK)];
  const head: Frame = {
    o: add(add(body.o, body.x, NECK), body.y, 1.2),
    x: unit(add(add([0, 0, 0], body.x, cos), body.y, sin)),
    y: unit(add(add([0, 0, 0], body.x, -sin), body.y, cos)),
    z: body.z,
  };

  // The legs go on along the body and come together at the feet.
  const hip = add(add(body.o, body.x, HIPS), body.z, HIP_WIDTH);
  const inwards = (HIP_WIDTH - ANKLE_WIDTH) / (SHIN + THIGH);
  const toHip = add(add([0, 0, 0], body.x, Math.sqrt(1 - inwards * inwards)), body.z, inwards);
  const thigh: Frame = { o: add(hip, toHip, -THIGH), x: toHip, y: body.y, z: cross(body.y, toHip) };
  const shin: Frame = { ...thigh, o: add(hip, toHip, -THIGH - SHIN) };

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

export const HANDSTAND_PUSH_UP: Exercise = {
  model: 'handstand-push-up-man.bin',
  restDepth: 0.5,
  frames,
  height: 220,
  mat: { back: -48, front: 48, side: 46 },
  shadow: [0.1, 0.16],
  line: { from: 4, to: 136, behind: 19 },
};
