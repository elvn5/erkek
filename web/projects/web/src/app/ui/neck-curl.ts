import type { Exercise, Frame, Vec } from './exercise';
import { FLOOR, add, bend, cross, sub, unit } from './exercise';

/**
 * Raising the head while lying on the back with bent knees: x goes from the feet towards the head. Mobile has a port,
 * NeckCurl.kt.
 */

/** The ankle, the hip and the hand on the side of the viewer; the other side mirrors them. */
const ANKLE: Vec = [40, 10, 8.8];
const HIP: Vec = [90, 13, 8.8];
const WRIST: Vec = [84.5, 5, 28];
const SHIN = 44;
const THIGH = 42;
/** His back lies on the floor and does not move. Its back side looks down; as he is symmetric, z can stay with the viewer. */
const BODY: Frame = { o: [0, 13, 0], x: [1, 0, 0], y: [0, -1, 0], z: [0, 0, 1] };
const SHOULDERS = 140;
const NECK = 147;
const SHOULDER_WIDTH = 18.5;
const UPPER_ARM = 30;
const FOREARM = 29;
/** How far the chin is brought to the chest at the top, and at the bottom, where the head almost touches the floor. */
const TOP = 0.78;
const BOTTOM = 0.06;

const mirror = (v: Vec): Vec => [v[0], v[1], -v[2]];

/** A bone of a leg; the back of the leg looks down. */
const leg = (from: Vec, to: Vec): Frame => {
  const x = unit(sub(to, from));
  return { o: from, x, y: unit([x[1], -x[0], 0]), z: [0, 0, 1] };
};

/** The floor, the body, the head, then the thigh, the shin, the upper arm and the forearm of each side. */
function frames(depth: number): Frame[] {
  const nod = TOP + (BOTTOM - TOP) * depth;
  const [sin, cos] = [Math.sin(nod), Math.cos(nod)];
  const head: Frame = {
    o: add(add(BODY.o, BODY.x, NECK), BODY.y, 1.2),
    x: [cos, sin, 0],
    y: [sin, -cos, 0],
    z: BODY.z,
  };

  const { joint: knee } = bend(ANKLE, HIP, SHIN, THIGH, [0, 1, 0]);
  const shoulder = add(add(BODY.o, BODY.x, SHOULDERS), BODY.z, SHOULDER_WIDTH);
  const { joint: elbow, along, out } = bend(shoulder, WRIST, UPPER_ARM, FOREARM, [0, -0.3, 1]);
  const z = cross(along, out);
  const arm = (from: Vec, to: Vec): Frame => {
    const x = unit(sub(to, from));
    return { o: from, x, y: cross(z, x), z };
  };
  const near = [leg(knee, HIP), leg(ANKLE, knee), arm(shoulder, elbow), arm(elbow, WRIST)];
  const far = near.map((f) => ({ o: mirror(f.o), x: mirror(f.x), y: mirror(f.y), z: mirror(f.z) }));
  return [FLOOR, BODY, head, ...near, ...far];
}

export const NECK_CURL: Exercise = {
  model: 'neck-curl-man.bin',
  restDepth: 0.5,
  frames,
  height: 62,
  mat: { back: 10, front: 188, side: 42 },
  shadow: [0.12, 0.2],
};
