// Builds the man of the body training, one model for every exercise: node scripts/exercise-models.mts
// Only some of them: node scripts/exercise-models.mts squat-man.bin plank-man.bin
//
// He is sculpted from smooth shapes (signed distance functions) in the pose of the exercise's restDepth, turned into
// triangles and written to a file that the website and the mobile app both draw:
//
//   uint32 vertices, uint32 indices
//   per vertex, 16 bytes: int16 x, y, z (1/100 cm); uint8 bone A, bone B; int8 normal x, y, z; uint8 weight of B;
//                         uint8 colour (COLOR below); uint8 how much of a working muscle it is; uint8 light that
//                         reaches it past the rest of the body; uint8 0
//   per index: uint16
//
// Numbers are little-endian.
import { writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import type {
  Exercise,
  Frame,
  Vec,
} from "../web/projects/web/src/app/ui/exercise.ts";

// The files of the website import each other without the extension, which Node needs.
registerHooks({
  resolve: (name, context, next) =>
    next(/^\.\/[\w-]+$/.test(name) ? `${name}.ts` : name, context),
});
const ui = "../web/projects/web/src/app/ui";
const { add, dot, sub, unit } = (await import(
  `${ui}/exercise.ts`
)) as typeof import("../web/projects/web/src/app/ui/exercise.ts");
const { PUSH_UP } = (await import(
  `${ui}/push-up.ts`
)) as typeof import("../web/projects/web/src/app/ui/push-up.ts");
const { PLANK } = (await import(
  `${ui}/plank.ts`
)) as typeof import("../web/projects/web/src/app/ui/plank.ts");
const { SQUAT, TOES_OUT } = (await import(
  `${ui}/squat.ts`
)) as typeof import("../web/projects/web/src/app/ui/squat.ts");

const { PIKE_PUSH_UP } = (await import(
  `${ui}/pike-push-up.ts`
)) as typeof import("../web/projects/web/src/app/ui/pike-push-up.ts");
const { HANDSTAND_PUSH_UP } = (await import(
  `${ui}/handstand-push-up.ts`
)) as typeof import("../web/projects/web/src/app/ui/handstand-push-up.ts");
const { SIDE_PLANK_RAISE, SIDE_PLANK_WRIST } = (await import(
  `${ui}/side-plank-raise.ts`
)) as typeof import("../web/projects/web/src/app/ui/side-plank-raise.ts");

const { NECK_CURL } = (await import(
  `${ui}/neck-curl.ts`
)) as typeof import("../web/projects/web/src/app/ui/neck-curl.ts");
const { NECK_EXTENSION } = (await import(
  `${ui}/neck-extension.ts`
)) as typeof import("../web/projects/web/src/app/ui/neck-extension.ts");

type Sdf = (p: Vec) => number;

/** The order of the palettes in man-renderer.ts and ManModel.kt. */
const COLOR = {
  skin: 0,
  shorts: 1,
  band: 2,
  shoe: 3,
  sole: 4,
  hair: 5,
  // 6 was the beard: it stays free, as a browser may still keep a model that has it.
  eye: 7,
  dark: 8,
  lips: 9,
};

/** The bones that every exercise starts with. */
const [FLOOR, BODY] = [0, 1];

// ---- shapes ----

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
/** Joins two shapes with a fillet of about `k`. */
const join = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
const cut = (a: number, b: number, k: number) => -join(-a, -b, k);

const world = (f: Frame, p: Vec): Vec =>
  add(add(add(f.o, f.x, p[0]), f.y, p[1]), f.z, p[2]);
const local = (f: Frame, p: Vec): Vec => {
  const d = sub(p, f.o);
  return [dot(d, f.x), dot(d, f.y), dot(d, f.z)];
};

/** A limb from `a` with radius `ra` to `b` with radius `rb`. */
const limb = (a: Vec, ra: number, b: Vec, rb: number): Sdf => {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  return (p) => {
    const t = clamp(dot(sub(p, a), ab) / len2);
    return Math.hypot(...sub(p, add(a, ab, t))) - (ra + (rb - ra) * t);
  };
};
const ball = (c: Vec, r: Vec, tilt = 0): Sdf => {
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  return (p) => {
    const d = sub(p, c);
    const q: Vec = [
      (d[0] * cos + d[1] * sin) / r[0],
      (d[1] * cos - d[0] * sin) / r[1],
      d[2] / r[2],
    ];
    const k = Math.hypot(...q);
    if (k < 1e-6) return -Math.min(...r);
    return (k * (k - 1)) / Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]);
  };
};
const all =
  (k: number, ...shapes: Sdf[]): Sdf =>
  (p) =>
    shapes.reduce((d, s) => join(d, s(p), k), 1e3);
/** The same shape on both sides. */
const both =
  (s: Sdf): Sdf =>
  (p) =>
    s([p[0], p[1], Math.abs(p[2])]);
const inFrame =
  (f: Frame, s: Sdf): Sdf =>
  (p) =>
    s(local(f, p));

// ---- the body, along its line: x from the ankle to the head, y towards the back, z to the side ----

const legs = both(
  all(
    3,
    limb([88, 0.5, 8.6], 9, [46, 0.6, 8.8], 5.7),
    ball([68, -2.6, 9.2], [15, 6.6, 6.8], -0.05), // the front of the thigh
    ball([66, 3.4, 8.4], [14, 5.4, 6]), // the back of it
    ball([50, -2.6, 7.2], [4.5, 3.4, 3]),
    limb([46, 0.4, 8.8], 5.3, [2, 0.4, 8.6], 3.5),
    ball([32, 3, 7.4], [10, 4.3, 3.7], 0.06), // the calf, inner and outer
    ball([34, 2.8, 10.6], [9, 4, 3.4], 0.06),
  ),
);
/** Round and high, fullest above the middle, with a clear fold over the thigh. */
const glutes = both(
  all(
    3,
    ball([90, 5.4, 7.5], [9.6, 7.9, 7.6], -0.12),
    ball([92.5, 3, 10], [7, 5.8, 5.2], -0.15), // the upper outer part
  ),
);
const hips: Sdf = (p) => join(ball([94, 0, 0], [11, 9, 15])(p), glutes(p), 4);
/** Two flat plates: full at the lower edge, running up to the collarbone and out to the shoulder. */
const pecs = both(
  all(
    3,
    ball([127, -7.4, 8], [6.6, 4.9, 8.4], 0.1),
    ball([132.6, -5.9, 7.8], [7, 4.9, 8.4], 0.2),
    limb([129.5, -6.2, 10.5], 3.6, [134.5, -3.6, 13.5], 3.4),
  ),
);
const abs = both(
  all(
    0.7,
    ball([119, -8.5, 3.3], [3.3, 2.5, 3.1]),
    ball([112.4, -8.3, 3.2], [3.2, 2.3, 3]),
    ball([105.8, -7.8, 3.1], [3.2, 2.2, 2.9]),
    ball([98, -7.4, 2.9], [5, 2, 2.7]),
  ),
);
const lats = both(ball([121, 2.2, 11.6], [15, 7.6, 5.6], 0.05));
const frontTorso = all(
  4,
  hips,
  ball([108, -0.2, 0], [15, 8.6, 13.4]), // the waist
  ball([124, 0.4, 0], [19, 10.6, 15.6]), // the ribs
  lats,
  both(ball([132, 6.4, 8.2], [8, 4.4, 6])), // the shoulder blades
  both(limb([139, 3.4, 13.5], 4.6, [150, 2.6, 2.6], 4.6)), // the trapezius
  both(limb([139, 0, 8], 7, [140, 0, 14], 6.4)),
);
const spine = limb([100, 11.2, 0], 1.1, [138, 13, 0], 1.6);
const torso: Sdf = (p) => {
  let d = frontTorso(p);
  d = join(d, pecs(p), 1.6);
  d = join(d, abs(p), 1.2);
  return cut(d, -spine(p), 3.5);
};
const neck = all(
  2,
  limb([142, 1.2, 0], 6.4, [158, 2.4, 0], 5.7),
  both(limb([143, -4, 3], 1.6, [157, 1.6, 5.2], 1.8)),
);

// The head: x to the crown, y to the back of the head.
const skull = all(
  3,
  ball([13.4, 0.6, 0], [9.6, 9.8, 7.7]),
  ball([9, -4, 0], [8, 5, 6.2]),
);
const face: Sdf = (p) => {
  let d = join(skull(p), ball([3.8, -4.2, 0], [5.6, 5.4, 5.6])(p), 3); // the jaw
  d = join(d, both(limb([1.4, -7.4, 1.4], 1.9, [4.4, -1.2, 4.6], 1.8))(p), 1.6);
  d = join(d, ball([1.5, -8, 0], [2, 1.9, 2.5])(p), 1.8); // the chin
  d = join(d, both(ball([8.6, -6.6, 4], [2, 2.4, 2.2]))(p), 1.6); // the cheekbones
  d = join(d, both(limb([13.4, -8.6, 1.2], 1, [13.2, -7.2, 5], 1))(p), 1.4); // the brows
  d = cut(d, -both(ball([11.3, -10, 3.1], [1.5, 1.6, 1.9]))(p), 1); // the eye sockets
  d = join(d, limb([12.6, -8.9, 0], 0.8, [8.8, -10.7, 0], 1.25)(p), 0.9); // the nose
  d = join(d, both(ball([8.3, -9.4, 1.2], [0.8, 1.1, 0.8]))(p), 0.6);
  d = join(d, ball([5.4, -8.9, 0], [0.8, 1, 2.3])(p), 0.4);
  d = join(d, ball([4.2, -8.8, 0], [0.9, 1.1, 2])(p), 0.4);
  d = join(d, both(ball([9.8, 0.6, 7.7], [3.1, 1.9, 0.9], -0.2))(p), 0.5); // the ears
  return d;
};

// The arms, along the bones. In their frames y points to the outside of the elbow.
const upperArm = all(
  2.4,
  limb([0, 0, 0], 6.2, [30, 0, 0], 4),
  ball([4, 0.6, 0], [9.5, 7.4, 7.2]), // the deltoid
  ball([17, 3, 0], [10, 4, 4.6]), // the triceps
  ball([18, -2.8, 0], [9, 3.7, 4]), // the biceps
);
const forearm = all(
  2,
  limb([0, 0, 0], 4.1, [29, 0, 0], 2.7),
  ball([8, 0.8, 1.6], [8.5, 3.8, 3.4]),
  ball([9, -0.6, -1.8], [8.5, 3.6, 3.2]),
);
const armIn = (upper: Frame, fore: Frame) =>
  all(2.2, inFrame(upper, upperArm), inFrame(fore, forearm));

/** A flat hand with its palm at y = 0: from the wrist `w` the fingers point along x, the thumb is at -z. */
const handFrom = (w: Vec): Sdf => {
  const at = (x: number, y: number, z: number): Vec => [w[0] + x, y, w[2] + z];
  const finger = (z: number, spread: number, len: number): Sdf => {
    const knuckle = at(9, 2.2, z);
    const middle = at(9 + len * 0.5, 2, z + spread * 0.5);
    return all(
      0.5,
      limb(knuckle, 1.05, middle, 0.95),
      limb(middle, 0.95, at(9 + len, 0.95, z + spread), 0.78),
    );
  };
  return all(
    1.1,
    limb(w, 2.8, at(2.5, 2.8, 0), 2.6),
    limb(at(2, 2.4, -1.6), 2, at(8.8, 1.9, -2.6), 1.35),
    limb(at(2, 2.4, 1.6), 2, at(8.4, 1.8, 2.8), 1.25),
    limb(at(2, 2.5, 0), 2.1, at(9, 2, 0), 1.4),
    finger(-2.9, -1.4, 7),
    finger(-0.95, -0.3, 8),
    finger(1, 0.6, 7.4),
    finger(2.9, 1.8, 5.8),
    limb(at(2, 2, -2.2), 1.6, at(6.4, 1.3, -5.8), 1),
    limb(at(6.4, 1.3, -5.8), 1, at(9, 1, -6.6), 0.8),
  );
};

// Short hair: the skull a little larger, down to the hairline.
const hair: Sdf = (p) => {
  const front = 19.2 - p[0] - Math.max(0, p[1] + 6.8) * 1.5;
  const nape = 5.2 - p[0];
  return cut(
    skull(p) - 0.35 - 0.5 * smooth((p[0] - 9) / 9),
    Math.max(front, nape),
    1.2,
  );
};
const lips = all(
  0.2,
  ball([5.5, -9.2, 0], [0.75, 1.05, 2.3]),
  ball([4.2, -9.1, 0], [0.85, 1.15, 2]),
);
const eyes = both(ball([11.4, -7.7, 3.1], [0.95, 1, 1.35]));
const irises = both(ball([11.3, -8.35, 3], [0.6, 0.5, 0.6]));
const brows = both(limb([13.6, -9.5, 1.7], 0.42, [13.5, -8.5, 4.9], 0.34));

// ---- triangles ----

interface Vertex {
  p: Vec;
  n: Vec;
  a: number;
  b: number;
  w: number;
  color: number;
  heat: number;
  light: number;
}
let vertices: Vertex[] = [];
let indices: number[] = [];
/** All of the model being built, with the floor: what keeps light away. */
let everything: Sdf;

const gradient = (s: Sdf, p: Vec, e = 0.15): Vec =>
  unit([
    s([p[0] + e, p[1], p[2]]) - s([p[0] - e, p[1], p[2]]),
    s([p[0], p[1] + e, p[2]]) - s([p[0], p[1] - e, p[2]]),
    s([p[0], p[1], p[2] + e]) - s([p[0], p[1], p[2] - e]),
  ]);

/** Naive surface nets: one vertex in every cell of the grid that the surface crosses. */
function mesh(
  s: Sdf,
  lo: Vec,
  hi: Vec,
  step: number,
  look: (p: Vec) => Omit<Vertex, "p" | "n" | "light">,
) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1);
  const at = (i: number, j: number, k: number) => (k * n[1] + j) * n[0] + i;
  const value = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++)
      for (let i = 0; i < n[0]; i++)
        value[at(i, j, k)] = s([
          lo[0] + i * step,
          lo[1] + j * step,
          lo[2] + k * step,
        ]);

  const cell = new Int32Array(value.length).fill(-1);
  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        const sum = [0, 0, 0];
        let crossings = 0;
        for (let c = 0; c < 8; c++)
          for (let axis = 0; axis < 3; axis++) {
            if (c & (1 << axis)) continue;
            const d = c | (1 << axis);
            const va = value[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
            const vb = value[at(i + (d & 1), j + ((d >> 1) & 1), k + (d >> 2))];
            if (va < 0 === vb < 0) continue;
            const t = va / (va - vb);
            for (let x = 0; x < 3; x++)
              sum[x] += ((c >> x) & 1) + (x === axis ? t : 0);
            crossings++;
          }
        if (!crossings) continue;
        let p: Vec = [
          lo[0] + (i + sum[0] / crossings) * step,
          lo[1] + (j + sum[1] / crossings) * step,
          lo[2] + (k + sum[2] / crossings) * step,
        ];
        // Pull it onto the surface.
        for (let r = 0; r < 3; r++)
          p = add(p, gradient(s, p), -clamp(s(p), -step / 3, step / 3));
        const normal = gradient(s, p);
        // How open the place is: compares the distance to the body with the distance walked away from it.
        let shade = 0;
        for (const h of [1.5, 3, 6, 10])
          shade += Math.max(0, h - everything(add(p, normal, h))) / h / 4;
        cell[at(i, j, k)] = vertices.length;
        vertices.push({ p, n: normal, light: 1 - 0.85 * shade, ...look(p) });
      }

  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++) {
        const here = value[at(i, j, k)] < 0;
        for (let axis = 0; axis < 3; axis++) {
          const o = [0, 0, 0];
          o[axis] = 1;
          if (here === value[at(i + o[0], j + o[1], k + o[2])] < 0) continue;
          const u = [0, 0, 0];
          const v = [0, 0, 0];
          u[(axis + 1) % 3] = 1;
          v[(axis + 2) % 3] = 1;
          const q = [
            cell[at(i, j, k)],
            cell[at(i - u[0], j - u[1], k - u[2])],
            cell[at(i - u[0] - v[0], j - u[1] - v[1], k - u[2] - v[2])],
            cell[at(i - v[0], j - v[1], k - v[2])],
          ];
          if (!here) q.reverse();
          indices.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        }
      }
}

const plain = (bone: number, color: number) => () => ({
  a: bone,
  b: bone,
  w: 0,
  color,
  heat: 0,
});

/** How much a place belongs to a muscle whose shape is `s`. */
const near = (s: Sdf, p: Vec, reach: number) => smooth(1 - s(p) / reach);
const triceps = ball([16, 4.2, 0], [10, 4, 5]);
const frontDelt = ball([4, -3.4, 0], [8, 5, 7]);

/** The man in the pose of an exercise: his shapes in the space of the model and the bones of his arms. */
interface Man {
  frames: Frame[];
  head: Frame;
  /** The bone that carries the head. */
  headBone: number;
  bodyOnly: Sdf;
  man: Sdf;
  arms: Sdf[];
  /** The upper arm and the forearm of each side. */
  armBones: [number, number][];
}

function stand(
  frames: Frame[],
  head: Frame,
  headBone: number,
  trunk: Sdf,
  armBones: [number, number][],
): Man {
  const arms = armBones.map(([upper, fore]) =>
    armIn(frames[upper], frames[fore]),
  );
  const headShape = inFrame(head, face);
  const bodyOnly: Sdf = (p) => join(trunk(p), headShape(p), 2.5);
  const man: Sdf = (p) =>
    join(bodyOnly(p), Math.min(arms[0](p), arms[1](p)), 3.2);
  return { frames, head, headBone, bodyOnly, man, arms, armBones };
}

type Skin = Pick<Vertex, "a" | "b" | "w" | "heat">;

/** The bones that move a place of the skin on the arms and the shoulders; `w` is 0 away from them. */
function armSkin(m: Man, p: Vec): Skin & { onArm: boolean } {
  const side = local(m.frames[BODY], p)[2] >= 0 ? 0 : 1;
  const [upper, fore] = m.armBones[side];
  const inUpper = local(m.frames[upper], p);
  const armD = m.arms[side](p);
  const bodyD = m.bodyOnly(p);
  const heat =
    armD < bodyD + 2
      ? Math.max(
          near(triceps, inUpper, 1.6),
          near(frontDelt, inUpper, 1.4) * 0.8,
        )
      : 0;

  // Around the elbow: by the plane that halves its angle.
  const e = m.frames[fore];
  const middle = unit(add(m.frames[upper].x, e.x));
  const pastElbow = smooth(dot(sub(p, e.o), middle) / 9 + 0.5);
  if (armD < bodyD && inUpper[0] > 14)
    return { a: upper, b: fore, w: pastElbow, heat, onArm: true };
  // Around the shoulder: by how close the body and the arm are.
  const towardsArm =
    smooth((bodyD - armD) / 9 + 0.5) *
    (inUpper[0] > 14 && armD > bodyD ? 0 : 1);
  return { a: BODY, b: upper, w: towardsArm, heat, onArm: false };
}

const headBox = (m: Man, r: number): [Vec, Vec] => {
  const c = world(m.head, [11, -1, 0]);
  // From ear to ear he is narrower, but not along z when he lies on his side.
  const z = Math.abs(m.head.z[2]) > 0.9 ? 11 : r;
  return [add(c, [-r, -r, -z]), add(c, [r, r, z])];
};

/** How much a place belongs to the front and to the middle of the deltoid of the nearest arm. */
function deltoid(m: Man, p: Vec): { front: number; middle: number } {
  const b = m.frames[BODY];
  const onRight = local(b, p)[2] >= 0;
  const upper = m.frames[m.armBones[onRight ? 0 : 1][0]];
  /** An oval on the muscle, shifted from the joint in the direction `to`, square to the arm. */
  const patch = (to: Vec) => {
    const aside = unit(add(to, upper.x, -dot(to, upper.x)));
    const at = add(add(upper.o, upper.x, 3), aside, 4.5);
    const d = sub(p, at);
    const along = dot(d, upper.x);
    const rest = Math.hypot(...add(d, upper.x, -along));
    return smooth((1.25 - Math.hypot(along / 10, rest / 6.2)) / 0.6);
  };
  const out = onRight ? 1 : -1;
  return {
    front: patch(add([0, 0, 0], b.y, -1)),
    middle: patch(add([0, 0, 0], b.z, out)),
  };
}

/** The skin: the head has a finer grid than the body; they overlap inside the neck. */
function meshSkin(
  m: Man,
  shorts: Sdf,
  lo: Vec,
  hi: Vec,
  skin: (p: Vec) => Skin,
  // How far along the body a place is, for the cut through the neck.
  alongBody = (p: Vec) => local(m.frames[BODY], p)[0],
) {
  const cutAt = 150;
  const look = (p: Vec) => ({ ...skin(p), color: COLOR.skin });
  // Towards its end each part sinks a little under the other one, which hides the seam.
  // Arms that reach past the head stay whole.
  const bodyPart: Sdf = (p) => {
    const armD = Math.min(m.arms[0](p), m.arms[1](p));
    if (armD < m.bodyOnly(p)) return m.man(p);
    return cut(
      m.man(p) + 0.6 * smooth((alongBody(p) - cutAt) / 4),
      alongBody(p) - cutAt - 4,
      0.5,
    );
  };
  const headPart: Sdf = (p) =>
    cut(
      m.bodyOnly(p) + 0.6 * smooth((cutAt + 4 - alongBody(p)) / 4),
      cutAt - alongBody(p),
      0.5,
    );
  // Under the shorts there is nothing to see.
  mesh((p) => cut(bodyPart(p), -(shorts(p) + 2.2), 0.4), lo, hi, 2.15, look);
  mesh(headPart, ...headBox(m, 17), 1.15, look);
}

function meshFace(m: Man) {
  const part = (s: Sdf, r: number, step: number, color: number) =>
    mesh(inFrame(m.head, s), ...headBox(m, r), step, plain(m.headBone, color));
  part(hair, 17, 1.5, COLOR.hair);
  part(lips, 15, 0.7, COLOR.lips);
  part(eyes, 15, 0.65, COLOR.eye);
  part(irises, 15, 0.45, COLOR.dark);
  part(brows, 15, 0.5, COLOR.hair);
}

// ---- the push-up and the plank ----

/**
 * The man on his toes and hands. `tilt` is how far he looks ahead, `heat` finds the working muscles by the place in
 * the body, how much the arm there works and whether it is cloth.
 */
function buildProne(
  exercise: Exercise,
  tilt: number,
  heat: (onBody: Vec, arm: number, cloth: boolean) => number,
) {
  const frames = exercise.frames(exercise.restDepth);
  const [UPPER, FORE, UPPER2, FORE2] = [2, 3, 4, 5];
  const b = frames[BODY];
  const head: Frame = {
    o: world(b, [153, 1.6, 0]),
    x: unit(add(add([0, 0, 0], b.x, Math.cos(tilt)), b.y, Math.sin(tilt))),
    y: unit(add(add([0, 0, 0], b.x, -Math.sin(tilt)), b.y, Math.cos(tilt))),
    z: b.z,
  };
  const trunk = inFrame(b, all(3.5, legs, torso, neck));
  const m = stand(frames, head, BODY, trunk, [
    [UPPER, FORE],
    [UPPER2, FORE2],
  ]);

  // Shorts to the middle of the thigh.
  const shorts = inFrame(b, (p) => {
    const cloth = join(
      hips(p) - 1.1,
      both(limb([90, 0.6, 8.8], 11.2, [62, 0.4, 9.6], 9.4))(p),
      2.5,
    );
    const belly = join(cloth, ball([104, -0.2, 0], [15, 9.4, 14.3])(p), 3);
    return cut(cut(belly, p[0] - 102, 1.6), 63 - p[0], 1.6);
  });
  const band = inFrame(b, (p) =>
    cut(
      ball([104, -0.2, 0], [15, 9.8, 14.7])(p),
      Math.abs(p[0] - 101) - 1.7,
      1,
    ),
  );

  // Shoes stand on the toes, with the heels up.
  const shoe = both(
    all(
      2.4,
      limb([1.5, 14.6, 8.6], 4.4, [-2.5, 9.5, 8.7], 4.4),
      limb([-5, 13.6, 8.6], 3.4, [-1.5, 5, 8.9], 4),
      limb([-1, 4.6, 8.2], 3.7, [6, 3.6, 8.2], 2.9),
      limb([-1, 4.6, 10], 3.6, [5, 3.5, 10.2], 2.7),
    ),
  );
  const sole = both((p: Vec) => {
    const d = all(
      1.4,
      limb([-9, 14.4, 8.6], 1.5, [-5.6, 4.4, 8.9], 1.7),
      limb([-5.6, 4.4, 8.9], 1.7, [-1, 1.2, 9], 1.2),
      limb([-1, 1.2, 9], 1.2, [8, 1.2, 9.2], 1.1),
    )([
      p[0],
      p[1],
      8.9 + Math.sign(p[2] - 8.9) * Math.max(0, Math.abs(p[2] - 8.9) - 2.7),
    ]);
    return d;
  });

  // Hands flat on the floor, fingers ahead and a little apart.
  const wrist = add(frames[FORE].o, frames[FORE].x, 29);
  const hand = both(handFrom(wrist));

  everything = (p) => Math.min(m.man(p), shorts(p), shoe(p), hand(p), p[1]);
  meshSkin(m, shorts, [-4, 0, -52], [178, 75, 52], (p) => {
    const skin = armSkin(m, p);
    return { ...skin, heat: heat(local(b, p), skin.heat, false) };
  });
  mesh(shorts, [50, 5, -26], [112, 70, 26], 2.1, (p) => ({
    ...plain(BODY, COLOR.shorts)(),
    heat: heat(local(b, p), 0, true),
  }));
  mesh(band, [80, 5, -26], [112, 70, 26], 1.5, plain(BODY, COLOR.band));
  mesh(shoe, [-14, -1, -17], [14, 22, 17], 1.9, plain(FLOOR, COLOR.shoe));
  mesh(sole, [-14, -1, -17], [14, 20, 17], 1.4, plain(FLOOR, COLOR.sole));
  for (const side of [1, -1]) {
    const z = wrist[2] * side;
    mesh(
      hand,
      [wrist[0] - 4, -0.5, z - 9.5],
      [wrist[0] + 20, 9.5, z + 9.5],
      1,
      plain(FLOOR, COLOR.skin),
    );
  }
  meshFace(m);
}

const waist = ball([110, -2, 0], [16, 8, 13.4]);

const buildPushUp = () =>
  buildProne(PUSH_UP, 0.42, (p, arm, cloth) =>
    cloth ? 0 : Math.max(near(pecs, p, 1.6), near(abs, p, 1.2) * 0.6, arm),
  );
const buildPlank = () =>
  buildProne(PLANK, 0.2, (p, arm) =>
    Math.max(
      near(abs, p, 2),
      near(waist, p, 2.5) * smooth((4 - p[1]) / 6),
      near(glutes, p, 3.6) * 0.7,
      arm * 0.7,
    ),
  );

// ---- the squat ----

// The leg in two pieces, each along its bone: x up from the knee or the ankle, y to the back, z to the outside.
const thigh = all(
  3,
  limb([42, 0.5, -0.2], 9, [0, 0.4, 0], 5.7),
  ball([22, -2.6, 0.4], [15, 6.6, 6.8], -0.05), // the front of the thigh
  ball([20, 3.4, -0.4], [14, 5.4, 6]), // the back of it
  ball([3, -2.6, -0.6], [4.5, 3.4, 3.2]),
);
const shin = all(
  3,
  limb([44, 0.4, 0], 5.3, [0, 0.4, 0], 3.5),
  ball([30, 3, -1.4], [10, 4.3, 3.7], 0.06), // the calf, inner and outer
  ball([32, 2.8, 1.8], [9, 4, 3.4], 0.06),
);

/** What differs between the exercises with bent hips. */
interface Bent {
  exercise: Exercise;
  /** The legs come close to the chest, and he stands on his toes. */
  folded: boolean;
  /** The head nods far: the neck bends with it. */
  nods?: boolean;
  /** The boxes of the skin and of the shorts. */
  skin: [Vec, Vec];
  shorts: [Vec, Vec];
  band: [Vec, Vec];
  /** The foot of the near side and the box of its shoe. */
  foot(shin: Frame): Frame;
  /** The feet are in the air and move with the shins. */
  feetUp?: boolean;
  shoe: [Vec, Vec];
  /** The hand of the near side, its box, and whether it stays on the floor. */
  hand(fore: Frame): { shape: Sdf; box: [Vec, Vec]; onFloor: boolean };
  /** How much the working muscles of the legs and of the arms with the neck redden. */
  legs: number;
  arms(m: Man, p: Vec, triceps: number): number;
}

function buildBent(x: Bent) {
  const frames = x.exercise.frames(x.exercise.restDepth);
  const [HEAD, THIGH, SHIN, UPPER, FORE, OTHER] = [2, 3, 4, 5, 6, 4];
  const b = frames[BODY];
  const head: Frame = { ...frames[HEAD], o: world(frames[HEAD], [6, 0.4, 0]) };
  const [thighF, shinF, foreF] = [frames[THIGH], frames[SHIN], frames[FORE]];
  // A bent neck: its lower end stays with the body, the rest goes half the way with the head.
  const nape = frames[HEAD];
  const halfway: Frame = {
    ...nape,
    x: unit(add(b.x, nape.x)),
    y: unit(add(b.y, nape.y)),
  };
  const bentNeck = all(
    3,
    inFrame(b, limb([140, 1.2, 0], 6.4, [147, 1.4, 0], 6.3)),
    inFrame(halfway, (p) => neck([p[0] + 147, p[1] + 1.2, p[2]])),
  );
  const neckNow = x.nods ? bentNeck : inFrame(b, neck);
  const legsNow = both(all(2.4, inFrame(thighF, thigh), inFrame(shinF, shin)));
  const m = stand(
    frames,
    head,
    HEAD,
    all(3.5, legsNow, inFrame(b, torso), neckNow),
    [
      [UPPER, FORE],
      [UPPER + OTHER, FORE + OTHER],
    ],
  );

  // Shorts to the middle of the thigh.
  const leg = both(
    inFrame(thighF, (p) =>
      cut(limb([44, 0, 0], 11.2, [14, -0.2, 0.6], 9.6)(p), 18 - p[0], 1.6),
    ),
  );
  const seat = inFrame(b, (p) => hips(p) - 1.1);
  const waist = inFrame(b, ball([104, -0.2, 0], [15, 9.4, 14.3]));
  const shorts: Sdf = (p) => {
    // Folded legs come close to the chest: the waistline is not for them.
    const up = local(b, p)[0] - 102;
    if (x.folded)
      return join(cut(join(seat(p), waist(p), 3), up, 1.6), leg(p), 3.5);
    return cut(join(join(seat(p), leg(p), 3.5), waist(p), 3), up, 1.6);
  };
  const band = inFrame(b, (p) =>
    cut(
      ball([104, -0.2, 0], [15, 9.8, 14.7])(p),
      Math.abs(p[0] - 101) - 1.7,
      1,
    ),
  );

  const foot = x.foot(shinF);
  const shoe = both(
    inFrame(
      foot,
      all(
        2.4,
        limb([0.4, 11.5, 0], 4.5, [-1.4, 6, 0], 4.5),
        limb([-3.2, 5, 0], 3.9, [8, 4.6, 0], 3.9),
        limb([5, 4.2, -0.9], 3.4, [14.5, 3.5, -1], 2.7),
        limb([5, 4, 1.1], 3.2, [12.5, 3.3, 1.5], 2.6),
      ),
    ),
  );
  const sole = both(
    inFrame(foot, (p) =>
      limb(
        [-5, 1.3, 0],
        1.4,
        [15.6, 1.3, 0],
        1.3,
      )([p[0], p[1], Math.sign(p[2]) * Math.max(0, Math.abs(p[2]) - 2.9)]),
    ),
  );

  const { shape: nearHand, box: handBox, onFloor } = x.hand(foreF);
  const hand = both(nearHand);
  const aboveFloor =
    (s: Sdf): Sdf =>
    (p) =>
      x.folded ? cut(s(p), -p[1], 0.2) : s(p);

  const hip = world(b, [90, 0, 8.8]);
  const fromHip = unit(sub([0, 0, 0], add(b.x, thighF.x)));
  const acrossKnee = unit(add(shinF.x, thighF.x));
  const quads = ball([19, -4, 0.4], [18, 5.6, 6.8], -0.05);
  const hamstrings = ball([20, 3.6, -0.4], [14, 5.4, 6]);

  /** The legs and the hips, the same on both sides; elsewhere all of it belongs to the body. */
  const legSkin = (p: Vec): Skin => {
    const q: Vec = [p[0], p[1], Math.abs(p[2])];
    const shift = p[2] >= 0 ? 0 : OTHER;
    const onThigh = local(thighF, q);
    const heat =
      x.legs *
      Math.max(
        near(quads, onThigh, 3.6),
        near(hamstrings, onThigh, 3) * 0.6,
        near(glutes, local(b, p), 3.6) * 0.9,
      );
    // Between the legs the skin stays with the body, so that they do not tear it apart.
    // Behind, they part little by little: a short bend would crease the glutes when he stands up.
    const bendOver = 17 + 13 * smooth((local(b, p)[1] + 2) / 8);
    const pastHip =
      smooth(dot(sub(q, hip), fromHip) / bendOver + 0.5) *
      smooth((q[2] + 0.5) / 4);
    if (pastHip < 1) return { a: BODY, b: THIGH + shift, w: pastHip, heat };
    return {
      a: SHIN + shift,
      b: THIGH + shift,
      w: smooth(dot(sub(q, shinEnd), acrossKnee) / 10 + 0.5),
      heat,
    };
  };
  const shinEnd = thighF.o;

  const faceNow = inFrame(head, face);
  /** How much a place above the shoulders moves with the head. */
  const withHead = (p: Vec) => {
    if (!x.nods) return smooth((local(b, p)[0] - 143) / 13);
    // All of the face, down to the chin that comes to the chest, and the neck little by little.
    const onFace = smooth((bentNeck(p) - faceNow(p)) / 5 + 0.3);
    return Math.max(onFace, smooth((local(halfway, p)[0] + 4) / 13));
  };

  everything = (p) => Math.min(m.man(p), shorts(p), shoe(p), hand(p), p[1]);
  const skin = (p: Vec): Skin => {
    const arm = armSkin(m, p);
    if (arm.onArm || arm.w > 0) return { ...arm, heat: x.arms(m, p, arm.heat) };
    const up = local(b, p)[0];
    if (up > 135)
      return {
        a: BODY,
        b: HEAD,
        w: withHead(p),
        heat: x.arms(m, p, 0),
      };
    return legSkin(p);
  };
  meshSkin(
    m,
    shorts,
    ...x.skin,
    skin,
    x.nods ? (p) => local(nape, p)[0] + 147 : undefined,
  );
  mesh(shorts, ...x.shorts, 2, (p) => ({
    ...legSkin(p),
    color: COLOR.shorts,
  }));
  mesh(band, ...x.band, 1.5, plain(BODY, COLOR.band));
  for (const side of [1, -1]) {
    /** A box of the near side, on this one. */
    const here = ([lo, hi]: [Vec, Vec]): [Vec, Vec] =>
      side > 0
        ? [lo, hi]
        : [
            [lo[0], lo[1], -hi[2]],
            [hi[0], hi[1], -lo[2]],
          ];
    const footBone = !x.feetUp ? FLOOR : side > 0 ? SHIN : SHIN + OTHER;
    mesh(aboveFloor(shoe), ...here(x.shoe), 1.8, plain(footBone, COLOR.shoe));
    mesh(aboveFloor(sole), ...here(x.shoe), 1.3, plain(footBone, COLOR.sole));
    mesh(
      hand,
      ...here(handBox),
      1,
      plain(onFloor ? FLOOR : side > 0 ? FORE : FORE + OTHER, COLOR.skin),
    );
  }
  meshFace(m);
}

const buildSquat = () =>
  buildBent({
    exercise: SQUAT,
    folded: false,
    skin: [
      [-42, 4, -40],
      [64, 136, 40],
    ],
    shorts: [
      [-44, 30, -34],
      [34, 104, 34],
    ],
    band: [
      [-34, 60, -24],
      [26, 104, 24],
    ],
    // Shoes flat on the floor, the toes a little out.
    foot: (shin) => {
      const toes = unit([1, 0, TOES_OUT]);
      return {
        o: [shin.o[0], 0, shin.o[2]],
        x: toes,
        y: [0, 1, 0],
        z: [-toes[2], 0, toes[0]],
      };
    },
    shoe: [
      [-12, -1, 4],
      [24, 20, 30],
    ],
    // Hands along the forearms, the palms down when the arms are ahead.
    hand: (fore) => {
      const flat = handFrom([0, 2.6, 0]);
      const c = world(fore, [36, 0, 0]);
      return {
        shape: inFrame(fore, (p) => flat([p[0] - 29, 2.6 - p[1], -p[2]])),
        box: [add(c, [-13, -13, -11]), add(c, [13, 13, 11])],
        onFloor: false,
      };
    },
    legs: 1,
    arms: () => 0,
  });

// ---- the pike push-up ----

const buildPikePushUp = () =>
  buildBent({
    exercise: PIKE_PUSH_UP,
    folded: true,
    skin: [
      [-6, 0, -52],
      [116, 108, 52],
    ],
    shorts: [
      [10, 40, -34],
      [84, 108, 34],
    ],
    band: [
      [30, 40, -24],
      [84, 108, 24],
    ],
    // Shoes on the toes, the heels up.
    foot: (shin) => {
      const down = 0.5;
      const [sin, cos] = [Math.sin(down), Math.cos(down)];
      const at = (x: number, y: number): Vec => [
        x * cos + y * sin,
        y * cos - x * sin,
        0,
      ];
      return {
        o: sub(shin.o, at(0, 9)),
        x: at(1, 0),
        y: at(0, 1),
        z: [0, 0, 1],
      };
    },
    shoe: [
      [-16, -1, 0.5],
      [24, 26, 18],
    ],
    // Hands flat on the floor, fingers ahead.
    hand: (fore) => {
      const wrist = add(fore.o, fore.x, 29);
      return {
        shape: handFrom(wrist),
        box: [
          [wrist[0] - 4, -0.5, wrist[2] - 9.5],
          [wrist[0] + 20, 9.5, wrist[2] + 9.5],
        ],
        onFloor: true,
      };
    },
    legs: 0,
    arms: (m, p, triceps) => {
      const { front, middle } = deltoid(m, p);
      return Math.max(front, middle * 0.55, triceps * 0.6);
    },
  });

// ---- the handstand push-up ----

const buildHandstandPushUp = () =>
  buildBent({
    exercise: HANDSTAND_PUSH_UP,
    folded: false,
    skin: [
      [-44, 0, -54],
      [44, 200, 54],
    ],
    shorts: [
      [-32, 74, -34],
      [26, 142, 34],
    ],
    band: [
      [-30, 74, -24],
      [24, 108, 24],
    ],
    // The feet up, the toes pointed.
    foot: (shin) => {
      const [sin, cos] = [Math.sin(0.7), Math.cos(0.7)];
      const none: Vec = [0, 0, 0];
      const y = add(add(none, shin.x, cos), shin.y, -sin);
      return {
        o: add(shin.o, y, -9),
        x: add(add(none, shin.y, -cos), shin.x, -sin),
        y,
        z: shin.z,
      };
    },
    feetUp: true,
    shoe: [
      [-16, 168, 0.5],
      [34, 216, 18],
    ],
    // Hands flat on the floor, fingers to where his back is.
    hand: (fore) => {
      const wrist = add(fore.o, fore.x, 29);
      const flat = handFrom([0, wrist[1], 0]);
      return {
        shape: (p) => flat([wrist[0] - p[0], p[1], p[2] - wrist[2]]),
        box: [
          [wrist[0] - 20, -0.5, wrist[2] - 9.5],
          [wrist[0] + 4, 9.5, wrist[2] + 9.5],
        ],
        onFloor: true,
      };
    },
    legs: 0,
    arms: (m, p, triceps) => {
      const { front, middle } = deltoid(m, p);
      const trapezius = both(limb([139, 5, 11], 3, [148, 4, 4], 3));
      return Math.max(
        front,
        middle * 0.8,
        triceps * 0.8,
        near(trapezius, local(m.frames[BODY], p), 3) * 0.5,
      );
    },
  });

// ---- the neck ----

/** A muscle along the neck on both sides, by its places in the body, `y` being its depth, front to back. */
const neckMuscle = (m: Man, p: Vec, low: Vec, high: Vec, r: number) => {
  const inBody = both(limb(low, r, [147, (low[1] + high[1]) / 2, high[2]], r));
  const inHead = both(limb([-6, high[1], high[2]], r, high, r));
  return Math.max(
    near(inBody, local(m.frames[BODY], p), 3),
    near(inHead, local(m.head, p), 3),
  );
};

const buildNeckCurl = () =>
  buildBent({
    exercise: NECK_CURL,
    folded: false,
    nods: true,
    skin: [
      [28, -2, -40],
      [166, 62, 40],
    ],
    shorts: [
      [54, -4, -30],
      [112, 56, 30],
    ],
    band: [
      [94, -4, -24],
      [108, 32, 24],
    ],
    // Shoes flat on the floor, the toes away from the head.
    foot: (shin) => ({
      o: [shin.o[0], 0, shin.o[2]],
      x: [-1, 0, 0],
      y: [0, 1, 0],
      z: [0, 0, 1],
    }),
    shoe: [
      [16, -1, 0.5],
      [50, 20, 18],
    ],
    // The palms on the floor along the body, the thumbs inside.
    hand: (fore) => {
      const wrist = add(fore.o, fore.x, 29);
      const flat = handFrom([0, wrist[1], 0]);
      return {
        shape: (p) => flat([wrist[0] - p[0], p[1], p[2] - wrist[2]]),
        box: [
          [wrist[0] - 20, -0.5, wrist[2] - 9.5],
          [wrist[0] + 4, 9.5, wrist[2] + 9.5],
        ],
        onFloor: true,
      };
    },
    legs: 0,
    arms: (m, p) => neckMuscle(m, p, [141, -4, 2.5], [2, 0, 5.5], 2.6),
  });

const buildNeckExtension = () =>
  buildBent({
    exercise: NECK_EXTENSION,
    folded: false,
    nods: true,
    skin: [
      [8, 0, -40],
      [136, 84, 40],
    ],
    shorts: [
      [40, 16, -30],
      [84, 72, 30],
    ],
    band: [
      [60, 30, -24],
      [86, 72, 24],
    ],
    // The instep on the floor, the toes back.
    foot: (shin) => {
      const [sin, cos] = [Math.sin(0.5), Math.cos(0.5)];
      const y: Vec = [sin, -cos, 0];
      return {
        o: add(shin.o, y, -9),
        x: [-cos, -sin, 0],
        y,
        z: [0, 0, 1],
      };
    },
    shoe: [
      [-14, -1, 0.5],
      [28, 26, 18],
    ],
    hand: (fore) => {
      const wrist = add(fore.o, fore.x, 29);
      return {
        shape: handFrom(wrist),
        box: [
          [wrist[0] - 4, -0.5, wrist[2] - 9.5],
          [wrist[0] + 20, 9.5, wrist[2] + 9.5],
        ],
        onFloor: true,
      };
    },
    legs: 0,
    arms: (m, p) =>
      Math.max(
        neckMuscle(m, p, [136, 8, 3], [2, 6, 3], 3),
        near(
          both(limb([139, 6, 10], 3, [146, 6, 4], 3)),
          local(m.frames[BODY], p),
          3,
        ) * 0.6,
      ),
  });

// ---- the side plank ----

function buildSidePlankRaise() {
  const frames = SIDE_PLANK_RAISE.frames(SIDE_PLANK_RAISE.restDepth);
  const [LEGS, FREE_UPPER, FREE_FORE, UPPER, FORE] = [2, 3, 4, 5, 6];
  const b = frames[BODY];
  const l = frames[LEGS];
  /** The legs come together towards the feet, which lie one on the other. */
  const together = (s: Sdf): Sdf =>
    inFrame(l, (p) =>
      s([p[0], p[1], Math.abs(p[2]) + 4 * clamp(1 - p[0] / 88) ** 3]),
    );
  const m = stand(
    frames,
    { ...b, o: world(b, [153, 1.6, 0]) },
    BODY,
    all(3.5, together(legs), inFrame(b, torso), inFrame(b, neck)),
    [
      [FREE_UPPER, FREE_FORE],
      [UPPER, FORE],
    ],
  );

  const seatCloth = inFrame(b, (p) => hips(p) - 1.1);
  const legCloth = together(limb([90, 0.6, 8.8], 11.2, [62, 0.4, 9.6], 9.4));
  const belly = inFrame(b, ball([104, -0.2, 0], [15, 9.4, 14.3]));
  const shorts: Sdf = (p) => {
    const d = join(join(seatCloth(p), legCloth(p), 2.5), belly(p), 3);
    return cut(cut(d, local(b, p)[0] - 102, 1.6), 63 - local(l, p)[0], 1.6);
  };
  const band = inFrame(b, (p) =>
    cut(
      ball([104, -0.2, 0], [15, 9.8, 14.7])(p),
      Math.abs(p[0] - 101) - 1.7,
      1,
    ),
  );

  // Shoes square to the legs, the toes ahead of him.
  const foot =
    (s: Sdf): Sdf =>
    (p) => {
      const q = local(l, p);
      return s([-q[1], q[0] + 9, Math.abs(q[2]) - 4.6]);
    };
  const shoe = foot(
    all(
      2.4,
      limb([0.4, 11.5, 0], 4.3, [-1.4, 6, 0], 4.3),
      limb([-3.2, 5, 0], 3.8, [8, 4.6, 0], 3.8),
      limb([5, 4.2, -0.6], 3.4, [14.5, 3.5, -0.6], 2.7),
      limb([5, 4, 0.8], 3.2, [12.5, 3.3, 1], 2.6),
    ),
  );
  const sole = foot((p) =>
    limb(
      [-5, 1.3, 0],
      1.4,
      [15.6, 1.3, 0],
      1.3,
    )([p[0], p[1], Math.sign(p[2]) * Math.max(0, Math.abs(p[2]) - 2.7)]),
  );

  // The left hand flat on the floor, the thumb to the feet; the right one open, the palm to the viewer.
  const [w, ahead] = [SIDE_PLANK_WRIST, unit([0.12, 0, 1])];
  const flat = handFrom([0, w[1], 0]);
  const lowerHand: Sdf = (p) => {
    const d = sub(p, w);
    return flat([dot(d, ahead), p[1], d[0] * ahead[2] - d[2] * ahead[0]]);
  };
  const up = handFrom([0, 2.6, 0]);
  const upperHand = inFrame(frames[FREE_FORE], (p) =>
    up([p[0] - 29, p[1] + 2.6, p[2]]),
  );

  const bendAt = world(b, [92, 0, 0]);
  const toLegs = unit(sub([0, 0, 0], add(b.x, l.x)));
  /** Between the waist and the thighs the skin follows both. */
  const trunkSkin = (p: Vec) => ({
    a: BODY,
    b: LEGS,
    w: smooth(dot(sub(p, bendAt), toLegs) / 30 + 0.5),
  });
  const flank = both(ball([110, -1, 12], [15, 8, 5]));
  const heat = (p: Vec) => {
    const q = local(b, p);
    // The lower side works, the upper one rests.
    const lower = smooth((2 - q[2]) / 6);
    return (
      lower *
      Math.max(
        deltoid(m, p).middle,
        near(flank, q, 3) * 0.55,
        near(glutes, q, 3.6) * 0.3,
      )
    );
  };

  everything = (p) =>
    Math.min(m.man(p), shorts(p), shoe(p), lowerHand(p), upperHand(p), p[1]);
  meshSkin(m, shorts, [-6, 0, -24], [180, 132, 40], (p) => {
    const arm = armSkin(m, p);
    if (arm.onArm || arm.w > 0) return { ...arm, heat: heat(p) };
    return { ...trunkSkin(p), heat: heat(p) };
  });
  mesh(shorts, [48, 0, -24], [112, 66, 24], 2.1, (p) => ({
    ...trunkSkin(p),
    color: COLOR.shorts,
    heat: heat(p),
  }));
  mesh(band, [82, 0, -24], [116, 66, 24], 1.5, (p) => ({
    ...trunkSkin(p),
    color: COLOR.band,
    heat: 0,
  }));
  const shoes: [Vec, Vec] = [
    [-14, -1, -10],
    [12, 22, 22],
  ];
  mesh(shoe, ...shoes, 1.8, plain(LEGS, COLOR.shoe));
  mesh(sole, ...shoes, 1.3, plain(LEGS, COLOR.sole));
  mesh(
    lowerHand,
    add(w, [-11, -4, -5]),
    add(w, [11, 6, 20]),
    1,
    plain(FLOOR, COLOR.skin),
  );
  const c = world(frames[FREE_FORE], [36, 0, 0]);
  mesh(
    upperHand,
    add(c, [-12, -13, -11]),
    add(c, [12, 13, 11]),
    1,
    plain(FREE_FORE, COLOR.skin),
  );
  meshFace(m);
}

// ---- files ----

const root = new URL("..", import.meta.url);

const only = process.argv.slice(2);

function write(exercise: Exercise, build: () => void) {
  if (only.length && !only.includes(exercise.model)) return;
  vertices = [];
  indices = [];
  build();
  // The app draws the three small views in one call, with uint16 indices.
  if (vertices.length * 3 > 65536)
    throw new Error(`${vertices.length} vertices are too many`);
  const out = Buffer.alloc(8 + vertices.length * 16 + indices.length * 2);
  out.writeUInt32LE(vertices.length, 0);
  out.writeUInt32LE(indices.length, 4);
  vertices.forEach((v, i) => {
    const o = 8 + i * 16;
    v.p.forEach((x, j) => out.writeInt16LE(Math.round(x * 100), o + j * 2));
    out[o + 6] = v.a;
    out[o + 7] = v.b;
    v.n.forEach((x, j) => out.writeInt8(Math.round(x * 127), o + 8 + j));
    out[o + 11] = Math.round(v.w * 255);
    out[o + 12] = v.color;
    out[o + 13] = Math.round(v.heat * 255);
    out[o + 14] = Math.round(clamp(v.light) * 255);
  });
  indices.forEach((x, i) =>
    out.writeUInt16LE(x, 8 + vertices.length * 16 + i * 2),
  );
  for (const dir of [
    "web/projects/web/public/",
    "mobile/composeApp/src/commonMain/composeResources/files/",
  ]) {
    writeFileSync(new URL(dir + exercise.model, root), out);
  }
  console.log(
    `${exercise.model}: ${vertices.length} vertices, ${indices.length / 3} triangles, ${Math.round(out.length / 1024)} KB`,
  );
}

write(PUSH_UP, buildPushUp);
write(SQUAT, buildSquat);
write(PLANK, buildPlank);
write(PIKE_PUSH_UP, buildPikePushUp);
write(HANDSTAND_PUSH_UP, buildHandstandPushUp);
write(SIDE_PLANK_RAISE, buildSidePlankRaise);
write(NECK_CURL, buildNeckCurl);
write(NECK_EXTENSION, buildNeckExtension);
