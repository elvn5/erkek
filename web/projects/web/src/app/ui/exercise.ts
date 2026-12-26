/**
 * What the exercises of the body training share: bones, their movement and the pace. ExerciseCanvas draws an
 * exercise, scripts/exercise-models.mts builds its model. Mobile has a port, Exercise.kt.
 *
 * Centimetres: x ahead of the man, y up from the floor, z towards the viewer of the side view.
 */
export type Vec = readonly [number, number, number];

/** A bone's place: where it starts and its three axes, `x` along the bone. */
export interface Frame {
  o: Vec;
  x: Vec;
  y: Vec;
  z: Vec;
}

export type Projection = 'side' | 'front' | 'top';

/** What a view shows, in centimetres of its own axes: `left` and `top` are the coordinates of its corner. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Exercise {
  /** The model file in public/. */
  model: string;
  /** The depth at which the model was built. */
  restDepth: number;
  /** A position to hold: seconds count instead of repetitions, and the movement is only breathing. */
  hold?: boolean;
  /** The bones, in the order the model numbers them, at `depth`: 0 is the top of the movement, 1 its bottom. */
  frames(depth: number): Frame[];
  boxes: Record<Projection, Box>;
  /** The mat: from `back` to `front` along x, and `side` to each side. */
  mat: { back: number; front: number; side: number };
  /** How far a centimetre of height throws the shadow that is seen from above: back and up the screen. */
  shadow: readonly [number, number];
  /** The line that has to stay straight: along the body (bone 1) from `from` to `to`, `behind` its back. */
  line: { from: number; to: number; behind: number };
}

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

export const FLOOR: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/**
 * The joint between two bones of lengths `a` and `b` that reach from `from` to `to`, bent towards `pole`;
 * `along` and `out` are the directions to `to` and to the joint.
 */
export function bend(from: Vec, to: Vec, a: number, b: number, pole: Vec): { joint: Vec; along: Vec; out: Vec } {
  const line = sub(to, from);
  const reach = Math.hypot(...line);
  const along = unit(line);
  const out = unit(add(pole, along, -dot(pole, along)));
  const d = (reach * reach + a * a - b * b) / (2 * reach);
  return { joint: add(add(from, along, d), out, Math.sqrt(a * a - d * d)), along, out };
}

/** For every bone, the 4×4 matrix (columns first, as WebGL wants) that takes the model from its rest to `depth`. */
export function matrices(exercise: Exercise, depth: number, out?: Float32Array): Float32Array {
  const rest = exercise.frames(exercise.restDepth);
  const now = exercise.frames(depth);
  const m = out ?? new Float32Array(now.length * 16);
  now.forEach((to, bone) => {
    const from = rest[bone];
    const at = bone * 16;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        m[at + col * 4 + row] = to.x[row] * from.x[col] + to.y[row] * from.y[col] + to.z[row] * from.z[col];
      }
      m[at + 12 + row] =
        to.o[row] - m[at + row] * from.o[0] - m[at + 4 + row] * from.o[1] - m[at + 8 + row] * from.o[2];
    }
    m[at + 15] = 1;
  });
  return m;
}

/** Seconds: down slowly, a moment at the bottom, up faster, a moment at the top. */
const DOWN = 1.8;
const BOTTOM = 0.3;
const UP = 1.2;
const TOP = 0.6;
const CYCLE = DOWN + BOTTOM + UP + TOP;

/** One breath while holding a position. */
const BREATH = 4;
/** Seconds to get into a position before its time counts. */
export const GET_READY = 5;

/** The endless exercise at `seconds` from its start; while holding, `down` is breathing in. */
export function momentAt(seconds: number, hold = false): { depth: number; phase: 'down' | 'up' } {
  if (hold) {
    const b = (((seconds % BREATH) + BREATH) % BREATH) / BREATH;
    return { depth: ease(2 * b), phase: b < 0.5 ? 'down' : 'up' };
  }
  const t = seconds % CYCLE;
  if (t < DOWN + BOTTOM) return { depth: ease(Math.min(1, t / DOWN)), phase: 'down' };
  return { depth: 1 - ease(Math.min(1, (t - DOWN - BOTTOM) / UP)), phase: 'up' };
}

/** How many repetitions are finished `seconds` from the start: one counts as soon as he is at the top again. */
export const repsDone = (seconds: number) => Math.floor((seconds + TOP) / CYCLE);

const ease = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;
