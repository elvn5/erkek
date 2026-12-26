import type { Exercise, Frame, Vec } from './exercise';
import { FLOOR, add, bend, cross, sub, unit } from './exercise';

/**
 * Raising the hips in a side plank: he lies on his left side with the chest to the viewer, x goes from the feet towards
 * the head. Mobile has a port, SidePlankRaise.kt.
 */

/** The middle of the feet, one on the other. */
const FEET: Vec = [0, 9, 0];
/** Along the body from the feet to the hips and the shoulders. */
const HIPS = 90;
const SHOULDERS = 140;
const SHOULDER_WIDTH = 18.5;
const UPPER_ARM = 30;
const FOREARM = 29;
/** How steep the straight body is at the top, and how high the hips are at the bottom. */
const SLOPE = 0.31;
const HIPS_BOTTOM = 19;
/** The forearm lies ahead of him on the floor. */
const FOREARM_ALONG = unit([0.12, -0.05, 1]);

/** A part of the body at a place, `x` along it: his back looks away from the viewer, z to his right, which is up. */
const lying = (o: Vec, x: Vec): Frame => ({ o, x, y: [0, 0, -1], z: [-x[1], x[0], 0] });
/** A bone of an arm; `outside` is where the outer side of the elbow looks. */
const bone = (o: Vec, along: Vec, outside: Vec): Frame => {
  const z = unit(cross(along, outside));
  return { o, x: along, y: cross(z, along), z };
};

const STRAIGHT = lying(FEET, [Math.sqrt(1 - SLOPE * SLOPE), SLOPE, 0]);
const HIPS_TOP = add(FEET, STRAIGHT.x, HIPS);
/** At the top the elbow is right under the shoulder. */
const ELBOW = add(add(add(FEET, STRAIGHT.x, SHOULDERS), STRAIGHT.z, -SHOULDER_WIDTH), [0, -UPPER_ARM, 0]);

/** The floor, the body, the legs, then the upper arm and the forearm of the free arm and of the one he stands on. */
function frames(depth: number): Frame[] {
  const rise = (HIPS_TOP[1] + (HIPS_BOTTOM - HIPS_TOP[1]) * depth - FEET[1]) / HIPS;
  const legs = lying(FEET, [Math.sqrt(1 - rise * rise), rise, 0]);
  const hips = add(FEET, legs.x, HIPS);

  // The lower shoulder is as far from the hips as the body has it, and an upper arm away from the elbow.
  const along = SHOULDERS - HIPS;
  const { joint: shoulder } = bend(hips, ELBOW, Math.hypot(along, SHOULDER_WIDTH), UPPER_ARM, [0, 1, 0]);
  const [dx, dy] = sub(shoulder, hips);
  const angle = Math.atan2(dy, dx) + Math.atan2(SHOULDER_WIDTH, along);
  const trunk = lying(hips, [Math.cos(angle), Math.sin(angle), 0]);
  const body: Frame = { ...trunk, o: add(hips, trunk.x, -HIPS) };

  const away: Vec = [0, 0, -1];
  const upper = bone(shoulder, unit(sub(ELBOW, shoulder)), away);
  const fore = bone(ELBOW, FOREARM_ALONG, [0, -1, 0]);
  // The free arm points up.
  const free = add(add(body.o, body.x, SHOULDERS), body.z, SHOULDER_WIDTH);
  const freeUpper = bone(free, unit([0.04, 1, 0.06]), away);
  const freeFore = bone(add(free, freeUpper.x, UPPER_ARM), unit([0.02, 1, 0.12]), away);
  return [FLOOR, body, legs, freeUpper, freeFore, upper, fore];
}

/** The hand he stands on lies flat from here, the fingers along the forearm. */
export const SIDE_PLANK_WRIST = add(ELBOW, FOREARM_ALONG, FOREARM);

export const SIDE_PLANK_RAISE: Exercise = {
  model: 'side-plank-raise-man.bin',
  restDepth: 0.5,
  frames,
  height: 152,
  mat: { back: -18, front: 176, side: 52 },
  shadow: [0.06, 0.12],
};
