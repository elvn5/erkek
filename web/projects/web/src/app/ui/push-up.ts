/** The push-up as numbers: where the joints are at every moment. Drawn by PushUpCanvas; mobile has a port, PushUp.kt. */

export interface Point {
  x: number;
  y: number;
}

/** Joints from the side in centimetres: x from the toes towards the head, y up from the floor. */
export interface PushUpPose {
  ankle: Point;
  knee: Point;
  hip: Point;
  shoulder: Point;
  elbow: Point;
  wrist: Point;
  head: Point;
}

const ANKLE: Point = { x: 0, y: 10 };
const WRIST: Point = { x: 122, y: 4 };
/** Ankle to shoulder: the body stays one straight line that turns around the feet. */
const BODY = 140;
const UPPER_ARM = 30;
const FOREARM = 29;
const SHOULDER_TOP = 62;
const SHOULDER_BOTTOM = 22;

/** The pose at `depth`: 0 is the top with straight arms, 1 the bottom with the chest just above the floor. */
export function pushUpPose(depth: number): PushUpPose {
  const angle = Math.asin((SHOULDER_TOP + (SHOULDER_BOTTOM - SHOULDER_TOP) * depth - ANKLE.y) / BODY);
  const along = (d: number): Point => ({ x: ANKLE.x + d * Math.cos(angle), y: ANKLE.y + d * Math.sin(angle) });
  const shoulder = along(BODY);

  // The elbow is where the two halves of the arm meet, on the side of the feet.
  const dx = shoulder.x - WRIST.x;
  const dy = shoulder.y - WRIST.y;
  const reach = Math.hypot(dx, dy);
  const a = (reach * reach + FOREARM * FOREARM - UPPER_ARM * UPPER_ARM) / (2 * reach);
  const h = Math.sqrt(Math.max(0, FOREARM * FOREARM - a * a));
  const elbow = { x: WRIST.x + (a * dx - h * dy) / reach, y: WRIST.y + (a * dy + h * dx) / reach };

  return { ankle: ANKLE, knee: along(42), hip: along(86), shoulder, elbow, wrist: WRIST, head: along(BODY + 23) };
}

/** Seconds: down slowly, a moment at the bottom, up faster, a moment at the top. */
const DOWN = 1.8;
const BOTTOM = 0.3;
const UP = 1.2;
const TOP = 0.6;

/** The endless exercise at `seconds` from its start. */
export function pushUpAt(seconds: number): { depth: number; phase: 'down' | 'up' } {
  const t = seconds % (DOWN + BOTTOM + UP + TOP);
  if (t < DOWN + BOTTOM) return { depth: ease(Math.min(1, t / DOWN)), phase: 'down' };
  return { depth: 1 - ease(Math.min(1, (t - DOWN - BOTTOM) / UP)), phase: 'up' };
}

const ease = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;
