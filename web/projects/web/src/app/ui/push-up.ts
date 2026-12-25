import type { Exercise, Frame, Vec } from './exercise';
import { FLOOR, add, bend, cross, sub, unit } from './exercise';

/** The push-up: x goes from the toes towards the head. Mobile has a port, PushUp.kt. */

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

/** The floor, the body, then the upper arm and the forearm of each side. */
function frames(depth: number): Frame[] {
  const sin = (SHOULDER_TOP + (SHOULDER_BOTTOM - SHOULDER_TOP) * depth - ANKLE[1]) / BODY;
  const cos = Math.sqrt(1 - sin * sin);
  const body: Frame = { o: ANKLE, x: [cos, sin, 0], y: [-sin, cos, 0], z: [0, 0, 1] };
  const arms = [1, -1].flatMap((side) => {
    const flip = (v: Vec): Vec => [v[0], v[1], v[2] * side];
    const shoulder = add(add(body.o, body.x, BODY), body.z, SHOULDER_WIDTH * side);
    const wrist = flip(WRIST);
    const { joint: elbow, along, out } = bend(shoulder, wrist, UPPER_ARM, FOREARM, flip(ELBOW_OUT));
    const z = cross(along, out);
    const bone = (from: Vec, to: Vec): Frame => {
      const x = unit(sub(to, from));
      return { o: from, x, y: cross(z, x), z };
    };
    return [bone(shoulder, elbow), bone(elbow, wrist)];
  });
  return [FLOOR, body, ...arms];
}

export const PUSH_UP: Exercise = {
  model: 'push-up-man.bin',
  restDepth: 0.5,
  frames,
  boxes: {
    side: { left: -20, top: 96, width: 204, height: 102 },
    front: { left: -58, top: 96, width: 116, height: 102 },
    top: { left: -20, top: 60, width: 204, height: 120 },
  },
  mat: { back: -14, front: 180, side: 42 },
  shadow: [0.12, 0.2],
  line: { from: 2, to: 146, behind: 19 },
};
