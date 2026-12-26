import type { Exercise, Frame, Vec } from './exercise';
import { FLOOR, add, bend, cross, sub, unit } from './exercise';

/** Raising the head on all fours: x goes from the feet towards the head. Mobile has a port, NeckExtension.kt. */

/** The ankle, the knee, the hip and the hand on the side of the viewer; the other side mirrors them. */
const ANKLE: Vec = [16, 8, 8.8];
const KNEE: Vec = [60, 6.5, 8.8];
const HIP: Vec = [60, 48.5, 8.8];
const WRIST: Vec = [111, 5, 21];
/** Along the body from where its line starts, as in the push-up, to the hips, the shoulders and the neck. */
const HIPS = 90;
const SHOULDERS = 140;
const NECK = 147;
const SHOULDER_WIDTH = 18.5;
const UPPER_ARM = 30;
const FOREARM = 29;
/** The body rises a little towards the shoulders and does not move. */
const SLOPE = 0.25;
const BODY_X: Vec = [Math.sqrt(1 - SLOPE * SLOPE), SLOPE, 0];
const BODY: Frame = {
  o: add([HIP[0], HIP[1], 0], BODY_X, -HIPS),
  x: BODY_X,
  y: [-BODY_X[1], BODY_X[0], 0],
  z: [0, 0, 1],
};
/** How far he looks up at the top, and how far the chin is at the chest at the bottom. */
const TOP = 0.28;
const BOTTOM = -0.72;

const mirror = (v: Vec): Vec => [v[0], v[1], -v[2]];
const bone = (o: Vec, x: Vec, z: Vec): Frame => ({ o, x, y: cross(z, x), z });

/** The floor, the body, the head, then the thigh, the shin, the upper arm and the forearm of each side. */
function frames(depth: number): Frame[] {
  const tilt = TOP + (BOTTOM - TOP) * depth;
  const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
  const head: Frame = {
    o: add(add(BODY.o, BODY.x, NECK), BODY.y, 1.2),
    x: add(add([0, 0, 0], BODY.x, cos), BODY.y, sin),
    y: add(add([0, 0, 0], BODY.y, cos), BODY.x, -sin),
    z: BODY.z,
  };

  const side: Vec = [0, 0, 1];
  const shoulder = add(add(BODY.o, BODY.x, SHOULDERS), BODY.z, SHOULDER_WIDTH);
  const { joint: elbow, along, out } = bend(shoulder, WRIST, UPPER_ARM, FOREARM, [-0.8, 0, 0.6]);
  const across = cross(along, out);
  const near = [
    bone(KNEE, unit(sub(HIP, KNEE)), side),
    bone(ANKLE, unit(sub(KNEE, ANKLE)), side),
    bone(shoulder, unit(sub(elbow, shoulder)), across),
    bone(elbow, unit(sub(WRIST, elbow)), across),
  ];
  const far = near.map((f) => ({ o: mirror(f.o), x: mirror(f.x), y: mirror(f.y), z: mirror(f.z) }));
  return [FLOOR, BODY, head, ...near, ...far];
}

export const NECK_EXTENSION: Exercise = {
  model: 'neck-extension-man.bin',
  restDepth: 0.5,
  frames,
  height: 96,
  mat: { back: -14, front: 152, side: 42 },
  shadow: [0.12, 0.2],
};
