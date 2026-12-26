import { Exercise, Vec, add, cross, dot, sub } from './exercise';

/** The camera that goes round an exercise. Mobile has a port, Orbit.kt. */

/**
 * Where the camera stands: `yaw` goes round the man from his right side (0) to his face (π/2), `pitch` rises from the
 * floor to right above him (π/2), and `zoom` 1 shows all of him.
 */
export interface Shot {
  yaw: number;
  pitch: number;
  zoom: number;
}

/** A part of the screen; the unit does not matter as long as it is the same everywhere. */
export interface Area {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type View = 'side' | 'front' | 'top';

/** A little from above, so that the mat is seen. */
export const VIEWS: Record<View, Shot> = {
  side: { yaw: 0, pitch: 0.1, zoom: 1 },
  front: { yaw: Math.PI / 2, pitch: 0.1, zoom: 1 },
  top: { yaw: 0, pitch: Math.PI / 2, zoom: 1 },
};

const START: Shot = { yaw: 0.85, pitch: 0.32, zoom: 1 };
/** Until it is touched, the camera swings by this angle to each side. */
const SWING = 0.4;
const SWING_SPEED = 0.45;

export class Orbit {
  readonly shot: Shot = { ...START };
  /** Nobody has turned the camera yet. */
  free = true;
  private goal: Shot = { ...START };
  private time = 0;

  /** By angles; the man follows the finger. */
  turn(yaw: number, pitch: number): void {
    this.free = false;
    this.goal.yaw = this.shot.yaw = this.shot.yaw + yaw;
    this.goal.pitch = this.shot.pitch = Math.min(Math.PI / 2, Math.max(0, this.shot.pitch + pitch));
  }

  zoom(by: number): void {
    this.goal.zoom = this.shot.zoom = Math.min(3, Math.max(0.6, this.shot.zoom * by));
  }

  /** Goes to a view the short way round; without one, back to where the camera swings. */
  show(view?: View): void {
    this.free = !view;
    this.time = 0;
    const to = view ? VIEWS[view] : START;
    const round = 2 * Math.PI;
    this.goal = { ...to, yaw: to.yaw + round * Math.round((this.shot.yaw - to.yaw) / round) };
  }

  /** `still`: jumps instead of moving. */
  step(seconds: number, still = false): void {
    if (this.free && !still) this.time += seconds;
    const swing = this.free ? SWING * Math.sin(this.time * SWING_SPEED) : 0;
    const k = still ? 1 : 1 - Math.exp(-7 * seconds);
    this.shot.yaw += (this.goal.yaw + swing - this.shot.yaw) * k;
    this.shot.pitch += (this.goal.pitch - this.shot.pitch) * k;
    this.shot.zoom += (this.goal.zoom - this.shot.zoom) * k;
  }
}

export interface Camera {
  eye: Vec;
  /** Takes centimetres to the clip space of the whole screen, columns first. */
  matrix: Float32Array;
}

/** The camera of a shot, at such a focal length that the mat and all above it just fill `area` of the screen. */
export function camera({ mat, height }: Exercise, shot: Shot, area: Area, screenWidth: number, screenHeight: number) {
  const [sinYaw, cosYaw] = [Math.sin(shot.yaw), Math.cos(shot.yaw)];
  const [sinPitch, cosPitch] = [Math.sin(shot.pitch), Math.cos(shot.pitch)];
  const near: Vec = [sinYaw * cosPitch, sinPitch, cosYaw * cosPitch];
  const right: Vec = [cosYaw, 0, -sinYaw];
  const up = cross(near, right);
  const target: Vec = [(mat.back + mat.front) / 2, height / 2, 0];
  const size = Math.hypot(mat.front - mat.back, height, 2 * mat.side);
  const distance = 2 * size;

  // What the corners of the scene take up on the screen, for a focal length of 1.
  const xs: number[] = [];
  const ys: number[] = [];
  for (const x of [mat.back, mat.front]) {
    for (const y of [0, height]) {
      for (const z of [-mat.side, mat.side]) {
        const p = sub([x, y, z], target);
        const away = distance - dot(p, near);
        xs.push(dot(p, right) / away);
        ys.push(dot(p, up) / away);
      }
    }
  }
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const focal = Math.min(area.width / (x2 - x1), area.height / (y2 - y1)) * shot.zoom;

  const eye = add(target, near, distance);
  // The distance from the eye is w; the middle of the scene goes to the middle of the area.
  const cx = (2 * area.left + area.width - focal * (x1 + x2)) / screenWidth - 1;
  const cy = 1 - (2 * area.top + area.height + focal * (y1 + y2)) / screenHeight;
  const [from, to] = [distance - size, distance + size];
  const row = (a: Vec, k: number, w: number, shift = 0) => {
    const v = add([a[0] * k, a[1] * k, a[2] * k], near, -w);
    return [...v, shift - dot(v, eye)];
  };
  const rows = [
    row(right, (2 * focal) / screenWidth, cx),
    row(up, (2 * focal) / screenHeight, cy),
    row(near, 0, (to + from) / (to - from), (-2 * to * from) / (to - from)),
    row(near, 0, 1),
  ];
  const matrix = new Float32Array(16);
  rows.forEach((r, i) => r.forEach((v, j) => (matrix[j * 4 + i] = v)));
  return { eye, matrix } satisfies Camera;
}
