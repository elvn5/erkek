// Builds the man of the push-up animation: node scripts/push-up-model.mts
//
// He is sculpted from smooth shapes (signed distance functions) in the pose of REST_DEPTH, turned into triangles
// and written to one file that the website and the mobile app both draw:
//
//   uint32 vertices, uint32 indices
//   per vertex, 16 bytes: int16 x, y, z (1/100 cm); uint8 bone A, bone B; int8 normal x, y, z; uint8 weight of B;
//                         uint8 colour (COLOR below); uint8 how much of a working muscle it is; uint8 light that
//                         reaches it past the rest of the body; uint8 0
//   per index: uint16
//
// Numbers are little-endian.
import { writeFileSync } from 'node:fs';
import { REST_DEPTH, add, dot, pushUpFrames, sub, unit } from '../web/projects/web/src/app/ui/push-up.ts';
import type { Frame, Vec } from '../web/projects/web/src/app/ui/push-up.ts';

type Sdf = (p: Vec) => number;

/** The order of the palettes in push-up-canvas.ts and BodyTrainingScreen.kt. */
const COLOR = { skin: 0, shorts: 1, band: 2, shoe: 3, sole: 4, hair: 5, beard: 6, eye: 7, dark: 8, lips: 9 };

const FRAMES = pushUpFrames(REST_DEPTH);
const [FLOOR, BODY, UPPER, FORE, UPPER2, FORE2] = [0, 1, 2, 3, 4, 5];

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

const world = (f: Frame, p: Vec): Vec => add(add(add(f.o, f.x, p[0]), f.y, p[1]), f.z, p[2]);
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
    const q: Vec = [(d[0] * cos + d[1] * sin) / r[0], (d[1] * cos - d[0] * sin) / r[1], d[2] / r[2]];
    const k = Math.hypot(...q);
    if (k < 1e-6) return -Math.min(...r);
    return (k * (k - 1)) / Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]);
  };
};
const all = (k: number, ...shapes: Sdf[]): Sdf => (p) => shapes.reduce((d, s) => join(d, s(p), k), 1e3);
/** The same shape on both sides. */
const both = (s: Sdf): Sdf => (p) => s([p[0], p[1], Math.abs(p[2])]);
const inFrame = (f: Frame, s: Sdf): Sdf => (p) => s(local(f, p));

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
const hips = all(5, ball([94, 0, 0], [11, 9, 15]), both(ball([88, 5, 7.6], [9.5, 7.6, 7.8], -0.15)));
const pecs = both(ball([128.5, -7.6, 7.6], [8.6, 5.2, 8.8], 0.12));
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
const neck = all(2, limb([142, 1.2, 0], 6.4, [158, 2.4, 0], 5.7), both(limb([143, -4, 3], 1.6, [157, 1.6, 5.2], 1.8)));

// The head looks a little ahead: x to the crown, y to the back of the head.
const TILT = 0.42;
const inBody = (p: Vec) => world(FRAMES[BODY], p);
const headOrigin = inBody([153, 1.6, 0]);
const b = FRAMES[BODY];
const HEAD: Frame = {
  o: headOrigin,
  x: unit(add(add([0, 0, 0], b.x, Math.cos(TILT)), b.y, Math.sin(TILT))),
  y: unit(add(add([0, 0, 0], b.x, -Math.sin(TILT)), b.y, Math.cos(TILT))),
  z: b.z,
};
const skull = all(3, ball([13.4, 0.6, 0], [9.6, 9.8, 7.7]), ball([9, -4, 0], [8, 5, 6.2]));
const face: Sdf = (p) => {
  let d = join(skull(p), ball([3.8, -4.2, 0], [5.6, 5.4, 5.6])(p), 3); // the jaw
  d = join(d, both(limb([1.4, -7.4, 1.4], 1.9, [4.4, -1.2, 4.6], 1.8))(p), 1.6);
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
const arm = (upper: number, fore: number) =>
  all(2.2, inFrame(FRAMES[upper], upperArm), inFrame(FRAMES[fore], forearm));
const arms = [arm(UPPER, FORE), arm(UPPER2, FORE2)];

const trunk = inFrame(FRAMES[BODY], all(3.5, legs, torso, neck));
const headShape = inFrame(HEAD, face);
const bodyOnly: Sdf = (p) => join(trunk(p), headShape(p), 2.5);
const man: Sdf = (p) => join(bodyOnly(p), Math.min(arms[0](p), arms[1](p)), 3.2);

// Shorts to the middle of the thigh.
const shorts = inFrame(FRAMES[BODY], (p) => {
  const cloth = join(hips(p) - 1.1, both(limb([90, 0.6, 8.8], 11.2, [62, 0.4, 9.6], 9.4))(p), 2.5);
  const belly = join(cloth, ball([104, -0.2, 0], [15, 9.4, 14.3])(p), 3);
  return cut(cut(belly, p[0] - 102, 1.6), 63 - p[0], 1.6);
});
const band = inFrame(FRAMES[BODY], (p) =>
  cut(ball([104, -0.2, 0], [15, 9.8, 14.7])(p), Math.abs(p[0] - 101) - 1.7, 1),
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
  )([p[0], p[1], 8.9 + Math.sign(p[2] - 8.9) * Math.max(0, Math.abs(p[2] - 8.9) - 2.7)]);
  return d;
});

// Hands flat on the floor, fingers ahead and a little apart.
const hand: Sdf = (() => {
  const w = local(FRAMES[FLOOR], add(FRAMES[FORE].o, FRAMES[FORE].x, 29));
  const at = (x: number, y: number, z: number): Vec => [w[0] + x, y, w[2] + z];
  const finger = (z: number, spread: number, len: number): Sdf => {
    const knuckle = at(9, 2.2, z);
    const middle = at(9 + len * 0.5, 2, z + spread * 0.5);
    return all(0.5, limb(knuckle, 1.05, middle, 0.95), limb(middle, 0.95, at(9 + len, 0.95, z + spread), 0.78));
  };
  return both(
    all(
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
    ),
  );
})();

// Short hair: the skull a little larger, down to the hairline.
const hair = inFrame(HEAD, (p) => {
  const front = 19.2 - p[0] - Math.max(0, p[1] + 6.8) * 1.5;
  const nape = 5.2 - p[0];
  return cut(skull(p) - 0.35 - 0.5 * smooth((p[0] - 9) / 9), Math.max(front, nape), 1.2);
});
// A short beard along the jaw, and the lips.
const beard = inFrame(HEAD, (p) =>
  cut(cut(face(p) - 0.22, p[0] - 7.2 - Math.max(0, p[1] + 5) * 0.75, 0.9), Math.max(p[1] - 0.2, -2.2 - p[0]), 0.9),
);
const lips = inFrame(HEAD, all(0.2, ball([5.5, -9.2, 0], [0.75, 1.05, 2.3]), ball([4.2, -9.1, 0], [0.85, 1.15, 2])));
const eyes = inFrame(HEAD, both(ball([11.4, -7.7, 3.1], [0.95, 1, 1.35])));
const irises = inFrame(HEAD, both(ball([11.3, -8.35, 3], [0.6, 0.5, 0.6])));
const brows = inFrame(HEAD, both(limb([13.6, -9.5, 1.7], 0.42, [13.5, -8.5, 4.9], 0.34)));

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
const vertices: Vertex[] = [];
const indices: number[] = [];

const gradient = (s: Sdf, p: Vec, e = 0.15): Vec =>
  unit([
    s([p[0] + e, p[1], p[2]]) - s([p[0] - e, p[1], p[2]]),
    s([p[0], p[1] + e, p[2]]) - s([p[0], p[1] - e, p[2]]),
    s([p[0], p[1], p[2] + e]) - s([p[0], p[1], p[2] - e]),
  ]);

const everything: Sdf = (p) => Math.min(man(p), shorts(p), shoe(p), hand(p), p[1]);

/** Naive surface nets: one vertex in every cell of the grid that the surface crosses. */
function mesh(s: Sdf, lo: Vec, hi: Vec, step: number, look: (p: Vec) => Omit<Vertex, 'p' | 'n' | 'light'>) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1);
  const at = (i: number, j: number, k: number) => (k * n[1] + j) * n[0] + i;
  const value = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++)
      for (let i = 0; i < n[0]; i++) value[at(i, j, k)] = s([lo[0] + i * step, lo[1] + j * step, lo[2] + k * step]);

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
            for (let x = 0; x < 3; x++) sum[x] += ((c >> x) & 1) + (x === axis ? t : 0);
            crossings++;
          }
        if (!crossings) continue;
        let p: Vec = [
          lo[0] + (i + sum[0] / crossings) * step,
          lo[1] + (j + sum[1] / crossings) * step,
          lo[2] + (k + sum[2] / crossings) * step,
        ];
        // Pull it onto the surface.
        for (let r = 0; r < 3; r++) p = add(p, gradient(s, p), -clamp(s(p), -step / 3, step / 3));
        const normal = gradient(s, p);
        // How open the place is: compares the distance to the body with the distance walked away from it.
        let shade = 0;
        for (const h of [1.5, 3, 6, 10]) shade += Math.max(0, h - everything(add(p, normal, h))) / h / 4;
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

const plain = (bone: number, color: number) => () => ({ a: bone, b: bone, w: 0, color, heat: 0 });

/** How much a place belongs to a muscle whose shape is `s`. */
const near = (s: Sdf, p: Vec, reach: number) => smooth(1 - s(p) / reach);
const triceps = ball([16, 4.2, 0], [10, 4, 5]);
const frontDelt = ball([4, -3.4, 0], [8, 5, 7]);

/** The bones that move a place of the skin, and the muscle under it. */
function skin(p: Vec) {
  const side = p[2] >= 0 ? 0 : 1;
  const [upper, fore] = side ? [UPPER2, FORE2] : [UPPER, FORE];
  const inUpper = local(FRAMES[upper], p);
  const trunkP = local(FRAMES[BODY], p);
  const armD = arms[side](p);
  const bodyD = bodyOnly(p);
  const heat = Math.max(
    near(pecs, trunkP, 1.6),
    near(abs, trunkP, 1.2) * 0.6,
    armD < bodyD + 2 ? near(triceps, inUpper, 1.6) : 0,
    armD < bodyD + 2 ? near(frontDelt, inUpper, 1.4) * 0.8 : 0,
  );
  const color = COLOR.skin;

  // Around the elbow: by the plane that halves its angle.
  const e = FRAMES[fore];
  const middle = unit(add(FRAMES[upper].x, e.x));
  const pastElbow = smooth(dot(sub(p, e.o), middle) / 9 + 0.5);
  if (armD < bodyD && inUpper[0] > 14) return { a: upper, b: fore, w: pastElbow, color, heat };
  // Around the shoulder: by how close the body and the arm are.
  const towardsArm = smooth((bodyD - armD) / 9 + 0.5) * (inUpper[0] > 14 && armD > bodyD ? 0 : 1);
  return { a: BODY, b: upper, w: towardsArm, color, heat };
}

const headBox = (r: number): [Vec, Vec] => {
  const c = world(HEAD, [11, -1, 0]);
  return [add(c, [-r, -r, -11]), add(c, [r, r, 11])];
};
// The head has a finer grid than the body; they overlap inside the neck.
const cutAt = 150;
// Towards its end each part sinks a little under the other one, which hides the seam.
const alongBody = (p: Vec) => local(FRAMES[BODY], p)[0];
const bodyPart: Sdf = (p) => cut(man(p) + 0.6 * smooth((alongBody(p) - cutAt) / 4), alongBody(p) - cutAt - 4, 0.5);
const headPart: Sdf = (p) =>
  cut(bodyOnly(p) + 0.6 * smooth((cutAt + 4 - alongBody(p)) / 4), cutAt - alongBody(p), 0.5);
// Under the shorts and the shoes there is nothing to see.
const legsOut: Sdf = (p) => cut(bodyPart(p), -(shorts(p) + 2.2), 0.4);

mesh(legsOut, [-4, 0, -52], [170, 75, 52], 2.15, skin);
mesh(headPart, ...headBox(17), 1.15, skin);
mesh(shorts, [50, 5, -26], [112, 70, 26], 2.1, plain(BODY, COLOR.shorts));
mesh(band, [80, 5, -26], [112, 70, 26], 1.5, plain(BODY, COLOR.band));
mesh(shoe, [-14, -1, -17], [14, 22, 17], 1.9, plain(FLOOR, COLOR.shoe));
mesh(sole, [-14, -1, -17], [14, 20, 17], 1.4, plain(FLOOR, COLOR.sole));
const wrist = add(FRAMES[FORE].o, FRAMES[FORE].x, 29);
for (const side of [1, -1]) {
  const z = wrist[2] * side;
  mesh(hand, [wrist[0] - 4, -0.5, z - 9.5], [wrist[0] + 20, 9.5, z + 9.5], 1, plain(FLOOR, COLOR.skin));
}
mesh(hair, ...headBox(17), 1.5, plain(BODY, COLOR.hair));
mesh(beard, ...headBox(17), 0.95, plain(BODY, COLOR.beard));
mesh(lips, ...headBox(15), 0.7, plain(BODY, COLOR.lips));
mesh(eyes, ...headBox(15), 0.65, plain(BODY, COLOR.eye));
mesh(irises, ...headBox(15), 0.45, plain(BODY, COLOR.dark));
mesh(brows, ...headBox(15), 0.5, plain(BODY, COLOR.hair));

if (vertices.length > 65535) throw new Error(`${vertices.length} vertices do not fit uint16 indices`);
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
indices.forEach((x, i) => out.writeUInt16LE(x, 8 + vertices.length * 16 + i * 2));

const root = new URL('..', import.meta.url);
for (const file of ['web/projects/web/public/push-up-man.bin', 'mobile/composeApp/src/commonMain/composeResources/files/push-up-man.bin']) {
  writeFileSync(new URL(file, root), out);
}
console.log(`${vertices.length} vertices, ${indices.length / 3} triangles, ${Math.round(out.length / 1024)} KB`);
