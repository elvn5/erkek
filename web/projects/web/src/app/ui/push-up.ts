/**
 * The push-up as numbers: where the bones are at every moment. PushUpCanvas moves the model with them, and
 * scripts/push-up-model.mts builds the model around them. Mobile has a port, PushUp.kt.
 *
 * Centimetres: x from the toes towards the head, y up from the floor, z towards the viewer of the side view.
 */
export type Vec = readonly [number, number, number];

/** A bone's place: where it starts and its three axes, `x` along the bone. */
export interface Frame {
  o: Vec;
  x: Vec;
  y: Vec;
  z: Vec;
}

/** The bones of the model, in the order the model file numbers them. */
export const BONES = ['floor', 'body', 'upperArm+', 'forearm+', 'upperArm-', 'forearm-'] as const;

const ANKLE: Vec = [0, 14, 0];
/** The hand on the side of the viewer; the other one mirrors it. */
const WRIST: Vec = [124, 5, 26];
/** Ankle to shoulder: the body stays one straight line that turns around the feet. */
const BODY = 140;
const SHOULDER_WIDTH = 18.5;
const UPPER_ARM = 30;
const FOREARM = 29;
const SHOULDER_TOP = 62;
const SHOULDER_BOTTOM = 22;
/** Where the elbows point: back and out, at about 45° to the body. */
const ELBOW_OUT: Vec = [-0.7, 0.15, 0.7];

export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** a + b·k */
export const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a: Vec): Vec => add([0, 0, 0], a, 1 / Math.hypot(...a));

/** The bones at `depth`: 0 is the top with straight arms, 1 the bottom with the chest just above the floor. */
export function pushUpFrames(depth: number): Frame[] {
  const sin = (SHOULDER_TOP + (SHOULDER_BOTTOM - SHOULDER_TOP) * depth - ANKLE[1]) / BODY;
  const cos = Math.sqrt(1 - sin * sin);
  const body: Frame = { o: ANKLE, x: [cos, sin, 0], y: [-sin, cos, 0], z: [0, 0, 1] };
  const floor: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const arm = [1, -1].flatMap((side) => {
    const flip = (v: Vec): Vec => [v[0], v[1], v[2] * side];
    const shoulder = add(add(body.o, body.x, BODY), body.z, SHOULDER_WIDTH * side);
    const wrist = flip(WRIST);
    // The elbow is where the two halves of the arm meet, in the plane of the shoulder, the wrist and ELBOW_OUT.
    const line = sub(wrist, shoulder);
    const reach = Math.hypot(...line);
    const along = unit(line);
    const pole = flip(ELBOW_OUT);
    const out = unit(add(pole, along, -dot(pole, along)));
    const a = (reach * reach + UPPER_ARM * UPPER_ARM - FOREARM * FOREARM) / (2 * reach);
    const elbow = add(add(shoulder, along, a), out, Math.sqrt(UPPER_ARM * UPPER_ARM - a * a));
    const z = cross(along, out);
    const bone = (from: Vec, to: Vec): Frame => {
      const x = unit(sub(to, from));
      return { o: from, x, y: cross(z, x), z };
    };
    return [bone(shoulder, elbow), bone(elbow, wrist)];
  });
  return [floor, body, ...arm];
}

/** The depth at which the model was built. */
export const REST_DEPTH = 0.5;
const REST = pushUpFrames(REST_DEPTH);

/** For every bone, the 4×4 matrix (columns first, as WebGL wants) that takes the model from REST_DEPTH to `depth`. */
export function pushUpMatrices(depth: number, out = new Float32Array(BONES.length * 16)): Float32Array {
  pushUpFrames(depth).forEach((to, bone) => {
    const from = REST[bone];
    for (let col = 0; col < 3; col++) {
      for (let row = 0; row < 3; row++) {
        out[bone * 16 + col * 4 + row] = to.x[row] * from.x[col] + to.y[row] * from.y[col] + to.z[row] * from.z[col];
      }
    }
    for (let row = 0; row < 3; row++) {
      const m = (col: number) => out[bone * 16 + col * 4 + row];
      out[bone * 16 + 12 + row] = to.o[row] - m(0) * from.o[0] - m(1) * from.o[1] - m(2) * from.o[2];
    }
    out[bone * 16 + 15] = 1;
  });
  return out;
}

/** Seconds: down slowly, a moment at the bottom, up faster, a moment at the top. */
const DOWN = 1.8;
const BOTTOM = 0.3;
const UP = 1.2;
const TOP = 0.6;
const CYCLE = DOWN + BOTTOM + UP + TOP;

/** The endless exercise at `seconds` from its start. */
export function pushUpAt(seconds: number): { depth: number; phase: 'down' | 'up' } {
  const t = seconds % CYCLE;
  if (t < DOWN + BOTTOM) return { depth: ease(Math.min(1, t / DOWN)), phase: 'down' };
  return { depth: 1 - ease(Math.min(1, (t - DOWN - BOTTOM) / UP)), phase: 'up' };
}

/** How many push-ups are finished `seconds` from the start: one counts as soon as the arms are straight again. */
export const pushUpsDone = (seconds: number) => Math.floor((seconds + TOP) / CYCLE);

const ease = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;
