import * as THREE from 'three';
import { pick, type Rng } from '../../core/math';
import type { Batch } from '../batch';

/** Single things that shops sell, built from real shapes. They are never in the world: `pictures.ts` takes a photo of them, and the photo is what one sees behind the glass. */

/** Bright, but as dyed or printed things are and not as paint from a tube. */
export const CLOTH = [0x35506e, 0xa8443a, 0xd9a441, 0x4f7a5a, 0xe3dccb, 0x6b4a6e, 0x2f2f36, 0xc97b5a, 0x7fa3b5];
export const PRINT = [0xc0392b, 0x2f6f9f, 0xe0a82e, 0x3e7d4e, 0xf0e6d0, 0x7a4b8c, 0x1f2d3d, 0xd9733f, 0x5aa3a8];
const CRUST = [0xc98a48, 0xb87436, 0xd39c5c, 0xa9652c];
const LEAF = [0x3f7f3c, 0x2f6a35, 0x5b9a48, 0x6fa84f, 0x4a7f55];

type Points = [number, number][];
/** A flat thing cut out of something thick. */
export const cut = (points: Points, thick: number) =>
  new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), {
    depth: thick,
    bevelEnabled: true,
    bevelSize: thick * 0.3,
    bevelThickness: thick * 0.3,
    bevelSegments: 1,
  });
const lump = (rx: number, ry: number, rz: number, detail = 12) =>
  new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(rx, ry, rz);

/** Side by side along a board from `x` on, as long as there is room. `one` puts a thing down and says how wide it is. */
export function row(from: number, to: number, one: (x: number, left: number) => number) {
  for (let x = from; x < to - 0.02; ) {
    const wide = one(x, to - x);
    if (!wide) return;
    x += wide;
  }
}

export function books(b: Batch, rng: Rng, from: number, to: number, y: number, z: number, high = 0.3) {
  row(from, to, (x, left) => {
    if (rng() < 0.06 && left > 0.3) {
      // A pile that lies, with the title to the front
      for (let i = 0, n = 2 + Math.floor(rng() * 4); i < n; i++)
        b.soft(pick(PRINT, rng), 0.25, 0.035, 0.18, x + 0.14, y + i * 0.036, z, 0.006, (rng() - 0.5) * 0.25);
      return 0.3;
    }
    const wide = 0.022 + rng() * 0.035,
      tall = high * (0.66 + rng() * 0.3),
      deep = 0.17 + rng() * 0.03,
      color = pick(PRINT, rng),
      mid = x + wide / 2;
    b.soft(color, wide, tall, deep, mid, y, z, 0.006);
    // The title on its back
    b.box(
      pick([0xf3ead2, 0xd8b25a, 0x1c1c22], rng),
      wide * 0.7,
      tall * 0.16,
      0.004,
      mid,
      y + tall * (0.55 + rng() * 0.2),
      z + deep / 2,
    );
    return wide + 0.002;
  });
}
/** One book that stands there with its cover to the front. */
export function cover(b: Batch, rng: Rng, x: number, y: number, z: number, size = 1) {
  const color = pick(PRINT, rng),
    [w, h] = [0.2 * size, 0.28 * size];
  b.add(new THREE.BoxGeometry(w, h, 0.03), color, x, y + h / 2, z, -0.16)
    .add(new THREE.BoxGeometry(w * 0.76, h * 0.14, 0.006), 0xf6efdc, x, y + h * 0.78, z - 0.028 * size + 0.006, -0.16)
    .add(lump(w * 0.27, w * 0.27, 0.006), pick(PRINT, rng), x, y + h * 0.42, z + 0.016, -0.16);
}
export function bottle(b: Batch, rng: Rng, x: number, y: number, z: number) {
  const color = pick([0x2f5a3c, 0x6b2f24, 0xc9a04a, 0x3a5f7a, 0xd8d0c0, 0x8a2f3a], rng),
    s = 0.85 + rng() * 0.25;
  b.turned(
    color,
    [
      [0, 0],
      [0.036, 0],
      [0.038, 0.02],
      [0.038, 0.17 * s],
      [0.014, 0.23 * s],
      [0.014, 0.29 * s],
    ],
    x,
    y,
    z,
    14,
  )
    .cylinder(pick([0xd8b25a, 0x1f2126, 0xc0392b], rng), 0.016, 0.016, 0.03, x, y + 0.285 * s, z, 10)
    .cylinder(0xf3ead2, 0.0392, 0.0392, 0.075, x, y + 0.055, z, 14);
  return 0.09;
}
export function tin(b: Batch, rng: Rng, x: number, y: number, z: number, color = pick(PRINT, rng)) {
  b.cylinder(0xc3c8cc, 0.042, 0.042, 0.125, x, y, z, 14)
    .cylinder(color, 0.0428, 0.0428, 0.1, x, y + 0.0125, z, 14)
    .cylinder(0xf3ead2, 0.0434, 0.0434, 0.034, x, y + 0.05, z, 14);
}
export function carton(b: Batch, rng: Rng, x: number, y: number, z: number) {
  const w = 0.1 + rng() * 0.1,
    h = 0.17 + rng() * 0.12,
    color = pick(PRINT, rng);
  b.soft(color, w, h, 0.08, x + w / 2, y, z, 0.005)
    .box(0xf6efdc, w * 0.8, h * 0.2, 0.004, x + w / 2, y + h * 0.66, z + 0.04)
    .add(lump(w * 0.28, h * 0.16, 0.01), pick(PRINT, rng), x + w / 2, y + h * 0.34, z + 0.04);
  return w + 0.012;
}
/** A flat wooden box that leans to the front, full of round things. */
export function crate(b: Batch, rng: Rng, x: number, y: number, z: number, what: number, size = 0.05) {
  const w = 0.56,
    lean = 0.42;
  const wood = 0xb98a55;
  b.add(new THREE.BoxGeometry(w, 0.03, 0.42), 0x6b4a2c, x, y + 0.1, z, lean)
    .add(new THREE.BoxGeometry(w, 0.1, 0.02), wood, x, y + 0.05, z + 0.2, lean)
    .add(new THREE.BoxGeometry(w, 0.1, 0.02), wood, x, y + 0.23, z - 0.19, lean);
  for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.02, 0.1, 0.42), wood, x + (s * w) / 2, y + 0.14, z, lean);
  const across = Math.floor((w - 0.02) / (size * 2)),
    deep = Math.floor(0.38 / (size * 1.9)),
    shade = new THREE.Color();
  for (let i = 0; i < across; i++)
    for (let k = 0; k < deep; k++) {
      const along = (k + 0.5) / deep - 0.5,
        tone = shade
          .setHex(what)
          .offsetHSL((rng() - 0.5) * 0.025, 0, (rng() - 0.5) * 0.08)
          .getHex();
      b.add(
        lump(size, size * (0.9 + rng() * 0.1), size, 9),
        tone,
        x - w / 2 + 0.02 + size + i * size * 2 + (k % 2) * size * 0.4,
        y + 0.14 - along * 0.38 * Math.sin(lean) + size * 0.7,
        z + along * 0.38 * Math.cos(lean) + (rng() - 0.5) * 0.01,
      );
    }
}
export function loaf(b: Batch, rng: Rng, x: number, y: number, z: number) {
  const long = 0.15 + rng() * 0.05,
    color = pick(CRUST, rng);
  b.add(lump(long, 0.075, 0.085), color, x, y + 0.06, z, 0, (rng() - 0.5) * 0.4);
  for (let i = -1; i <= 1; i++)
    b.add(lump(0.012, 0.012, 0.055, 8), 0xecd09c, x + i * long * 0.45, y + 0.128 - Math.abs(i) * 0.012, z, 0, 0.5);
  return long * 2 + 0.03;
}
export function roll(b: Batch, rng: Rng, x: number, y: number, z: number) {
  b.add(lump(0.055, 0.042, 0.055, 10), pick(CRUST, rng), x, y + 0.035, z).add(
    lump(0.008, 0.008, 0.036, 6),
    0xecd09c,
    x,
    y + 0.073,
    z,
    0,
    rng(),
  );
}
export function baguettes(b: Batch, rng: Rng, x: number, y: number, z: number) {
  b.turned(
    0x9a6a3a,
    [
      [0.0, 0],
      [0.14, 0],
      [0.19, 0.34],
      [0.2, 0.36],
      [0.17, 0.36],
    ],
    x,
    y,
    z,
    18,
  );
  for (let i = 0; i < 9; i++) {
    const a = rng() * 6.3,
      r = rng() * 0.11;
    b.add(
      new THREE.CapsuleGeometry(0.032, 0.52, 4, 9),
      pick(CRUST, rng),
      x + Math.cos(a) * r,
      y + 0.42,
      z + Math.sin(a) * r,
      (rng() - 0.5) * 0.3,
      0,
      (rng() - 0.5) * 0.4,
    );
  }
}
/** On a stand, in layers, with something on top. */
export function cake(b: Batch, rng: Rng, x: number, y: number, z: number, size = 1) {
  const cream = pick([0xf6ead8, 0xe7a9b5, 0x6b3f2a, 0xf0d58a, 0xc9dfc2], rng),
    r = 0.13 * size;
  b.turned(
    0xf2f2ee,
    [
      [0, 0],
      [0.07 * size, 0],
      [0.02 * size, 0.03],
      [0.02 * size, 0.1 * size],
      [r * 1.25, 0.12 * size],
      [r * 1.25, 0.13 * size],
      [0, 0.13 * size],
    ],
    x,
    y,
    z,
  );
  const base = y + 0.13 * size;
  for (let i = 0; i < 3; i++)
    b.cylinder(i % 2 ? 0xf9f0e0 : 0xc88f55, r, r, 0.04 * size, x, base + i * 0.04 * size, z, 24);
  b.cylinder(cream, r * 1.03, r * 1.03, 0.03 * size, x, base + 0.115 * size, z, 24);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.ball(cream, 0.02 * size, x + Math.cos(a) * r * 0.82, base + 0.155 * size, z + Math.sin(a) * r * 0.82, 7);
    if (i % 3 === 0)
      b.ball(0xb3202a, 0.017 * size, x + Math.cos(a) * r * 0.82, base + 0.18 * size, z + Math.sin(a) * r * 0.82, 8);
  }
}
const SHIRT: Points = [
  [-0.2, 0],
  [0.2, 0],
  [0.2, 0.36],
  [0.33, 0.24],
  [0.4, 0.34],
  [0.24, 0.53],
  [0.09, 0.57],
  [0, 0.52],
  [-0.09, 0.57],
  [-0.24, 0.53],
  [-0.4, 0.34],
  [-0.33, 0.24],
  [-0.2, 0.36],
];
export function shirt(b: Batch, rng: Rng, x: number, top: number, z: number, turn = 0) {
  const color = pick(CLOTH, rng);
  b.add(cut(SHIRT, 0.03), color, x, top - 0.6, z, 0, turn).add(
    new THREE.TorusGeometry(0.025, 0.005, 5, 12, 4.6),
    0x9aa3ab,
    x,
    top - 0.005,
    z,
  );
  if (rng() < 0.4) b.add(new THREE.BoxGeometry(0.4, 0.05, 0.035), pick(CLOTH, rng), x, top - 0.38, z + 0.016, 0, turn);
}
const SOCK: Points = [
  [0, 0.01],
  [0.13, 0],
  [0.16, 0.03],
  [0.14, 0.075],
  [0.075, 0.1],
  [0.07, 0.3],
  [-0.01, 0.3],
  [-0.015, 0.07],
];
export function sock(b: Batch, rng: Rng, x: number, top: number, z: number) {
  const color = pick(CLOTH, rng),
    other = pick(CLOTH, rng);
  b.add(cut(SOCK, 0.018), color, x, top - 0.3, z);
  for (const h of [0.14, 0.19, 0.24]) b.box(other, 0.083, 0.02, 0.032, x + 0.03, top - 0.3 + h, z + 0.009);
}
export function folded(b: Batch, rng: Rng, x: number, y: number, z: number, many = 5) {
  for (let i = 0; i < many; i++)
    b.soft(pick(CLOTH, rng), 0.28 + rng() * 0.02, 0.042, 0.24, x, y + i * 0.043, z, 0.018, (rng() - 0.5) * 0.05);
}
export function hat(b: Batch, rng: Rng, x: number, y: number, z: number) {
  const color = pick(CLOTH, rng),
    round = rng() < 0.5;
  b.turned(
    color,
    round
      ? [
          [0.17, 0],
          [0.165, 0.012],
          [0.09, 0.016],
          [0.088, 0.06],
          [0.06, 0.1],
          [0, 0.112],
        ]
      : [
          [0.16, 0],
          [0.155, 0.012],
          [0.086, 0.014],
          [0.08, 0.12],
          [0.02, 0.125],
          [0, 0.11],
        ],
    x,
    y,
    z,
    24,
  ).cylinder(pick(CLOTH, rng), 0.0905, 0.0905, 0.022, x, y + 0.016, z, 24);
}
export function shoe(b: Batch, rng: Rng, x: number, y: number, z: number, color = pick(CLOTH, rng)) {
  b.soft(0xf0ece2, 0.085, 0.022, 0.25, x, y, z, 0.01)
    .add(lump(0.042, 0.045, 0.085), color, x, y + 0.035, z + 0.045)
    .add(lump(0.042, 0.075, 0.06), color, x, y + 0.055, z - 0.06)
    .box(0xf0ece2, 0.05, 0.006, 0.05, x, y + 0.078, z + 0.02);
}
/** Without a head, as in a real shop window. */
export function dummy(b: Batch, rng: Rng, x: number, y: number, z: number) {
  const top = pick(CLOTH, rng),
    below = pick(CLOTH, rng),
    skin = 0xd9c9b4;
  const body = (points: Points, color: number, at: number) =>
    b.add(
      new THREE.LatheGeometry(
        points.map(([r, h]) => new THREE.Vector2(r, h)),
        20,
      ).scale(1, 1, 0.62),
      color,
      x,
      at,
      z,
    );
  b.cylinder(0x8d949a, 0.16, 0.18, 0.02, x, y, z, 24).cylinder(0x8d949a, 0.014, 0.014, 0.5, x, y, z, 8);
  body(
    [
      [0.26, 0],
      [0.27, 0.03],
      [0.19, 0.42],
      [0.155, 0.5],
    ],
    below,
    y + 0.42,
  );
  body(
    [
      [0.165, 0],
      [0.16, 0.12],
      [0.2, 0.32],
      [0.21, 0.42],
      [0.17, 0.5],
      [0.06, 0.55],
      [0.052, 0.57],
    ],
    top,
    y + 0.9,
  );
  b.cylinder(skin, 0.045, 0.05, 0.09, x, y + 1.45, z, 14).cylinder(0x8a6a48, 0.05, 0.05, 0.015, x, y + 1.54, z, 14);
  for (const s of [-1, 1])
    b.add(new THREE.CapsuleGeometry(0.048, 0.34, 4, 10), top, x + s * 0.235, y + 1.19, z, 0, 0, s * 0.16).add(
      new THREE.CapsuleGeometry(0.033, 0.16, 4, 8),
      skin,
      x + s * 0.285,
      y + 0.92,
      z + 0.02,
      0,
      0,
      s * 0.1,
    );
  // A scarf
  if (rng() < 0.6)
    b.add(new THREE.TorusGeometry(0.075, 0.03, 8, 18), pick(CLOTH, rng), x, y + 1.45, z, Math.PI / 2).soft(
      pick(CLOTH, rng),
      0.07,
      0.34,
      0.03,
      x + 0.05,
      y + 1.1,
      z + 0.14,
      0.01,
    );
}
export function teddy(b: Batch, rng: Rng, x: number, y: number, z: number, s = 1) {
  const fur = pick([0xa9743f, 0xc79a62, 0x7d5230, 0xdcc6a0], rng),
    light = 0xe6cfa8,
    part = (rx: number, ry: number, rz: number, px: number, py: number, pz: number, color = fur) =>
      b.add(lump(rx * s, ry * s, rz * s), color, x + px * s, y + py * s, z + pz * s);
  part(0.1, 0.12, 0.09, 0, 0.12, 0);
  part(0.065, 0.08, 0.03, 0, 0.12, 0.07, light);
  part(0.085, 0.08, 0.08, 0, 0.29, 0.01);
  part(0.035, 0.028, 0.03, 0, 0.27, 0.08, light);
  part(0.012, 0.01, 0.01, 0, 0.28, 0.108, 0x1c1c22);
  for (const e of [-1, 1]) {
    part(0.032, 0.032, 0.018, e * 0.065, 0.355, 0);
    part(0.009, 0.01, 0.006, e * 0.03, 0.31, 0.083, 0x1c1c22);
    part(0.035, 0.08, 0.035, e * 0.11, 0.15, 0.03);
    part(0.042, 0.04, 0.09, e * 0.065, 0.035, 0.1);
  }
}
export function robot(b: Batch, rng: Rng, x: number, y: number, z: number, s = 1) {
  const color = pick(PRINT, rng),
    grey = 0x9aa3ab;
  b.soft(color, 0.16 * s, 0.17 * s, 0.1 * s, x, y + 0.11 * s, z, 0.012)
    .soft(grey, 0.12 * s, 0.1 * s, 0.1 * s, x, y + 0.3 * s, z, 0.012)
    .box(0xf3ead2, 0.1 * s, 0.05 * s, 0.006, x, y + 0.2 * s, z + 0.05 * s)
    .cylinder(grey, 0.005, 0.005, 0.07 * s, x, y + 0.4 * s, z, 6)
    .ball(0xc0392b, 0.014 * s, x, y + 0.475 * s, z, 8);
  for (const e of [-1, 1])
    b.ball(0xffe28a, 0.016 * s, x + e * 0.03 * s, y + 0.355 * s, z + 0.05 * s, 8)
      .soft(grey, 0.05 * s, 0.11 * s, 0.07 * s, x + e * 0.045 * s, y, z, 0.01)
      .soft(grey, 0.035 * s, 0.14 * s, 0.05 * s, x + e * 0.105 * s, y + 0.13 * s, z, 0.01);
}
export function ball(b: Batch, rng: Rng, x: number, y: number, z: number, r = 0.1) {
  const color = pick(PRINT, rng);
  b.ball(color, r, x, y + r, z, 18)
    .add(new THREE.TorusGeometry(r * 0.985, r * 0.07, 6, 28), 0xf3ead2, x, y + r, z, 0.3, rng() * 3)
    .add(new THREE.TorusGeometry(r * 0.985, r * 0.07, 6, 28), 0xf3ead2, x, y + r, z, 1.5, rng() * 3);
}
export function toyCar(b: Batch, rng: Rng, x: number, y: number, z: number) {
  const color = pick(PRINT, rng);
  b.soft(color, 0.22, 0.05, 0.1, x, y + 0.025, z, 0.015)
    .soft(color, 0.11, 0.05, 0.09, x - 0.01, y + 0.07, z, 0.015)
    .box(0x9fc3d4, 0.115, 0.03, 0.07, x - 0.01, y + 0.08, z);
  for (const wx of [-0.065, 0.065])
    b.add(new THREE.CylinderGeometry(0.027, 0.027, 0.106, 14), 0x1c1c22, x + wx, y + 0.027, z, Math.PI / 2).add(
      new THREE.CylinderGeometry(0.012, 0.012, 0.11, 10),
      0xd8d8d4,
      x + wx,
      y + 0.027,
      z,
      Math.PI / 2,
    );
}
export function bricks(b: Batch, rng: Rng, x: number, y: number, z: number, s = 0.075) {
  for (const [dx, dy] of [
    [-1, 0],
    [0, 0],
    [1, 0],
    [-0.5, 1],
    [0.5, 1],
    [0, 2],
  ])
    b.soft(pick(PRINT, rng), s, s, s, x + dx * s * 1.04, y + dy * s, z, s * 0.1, (rng() - 0.5) * 0.15);
}
export function kite(b: Batch, rng: Rng, x: number, y: number, z: number) {
  const [one, two] = [pick(PRINT, rng), pick(PRINT, rng)];
  b.add(
    cut(
      [
        [0, -0.34],
        [0.24, 0.08],
        [0, 0.26],
      ],
      0.008,
    ),
    one,
    x,
    y,
    z,
    0,
    0,
    0.2,
  ).add(
    cut(
      [
        [0, -0.34],
        [0, 0.26],
        [-0.24, 0.08],
      ],
      0.008,
    ),
    two,
    x,
    y,
    z,
    0,
    0,
    0.2,
  );
  for (let i = 0; i < 4; i++)
    b.add(
      cut(
        [
          [-0.05, -0.02],
          [0.05, 0.02],
          [0.05, -0.02],
          [-0.05, 0.02],
        ],
        0.004,
      ),
      i % 2 ? one : two,
      x + 0.08 + Math.sin(i * 1.4) * 0.05,
      y - 0.42 - i * 0.1,
      z,
      0,
      0,
      i,
    );
}
/** With a reel, and it leans against the rail. */
export function rod(b: Batch, rng: Rng, x: number, y: number, z: number) {
  const lean = (rng() - 0.5) * 0.06,
    color = pick([0x1f2d3d, 0x6b2f24, 0x2f5a3c, 0x3a3a40], rng);
  b.add(new THREE.CylinderGeometry(0.004, 0.012, 2.1, 7), color, x, y + 1.05, z, -0.08, 0, lean)
    .add(new THREE.CylinderGeometry(0.017, 0.017, 0.34, 9), 0xc39a66, x, y + 0.24, z + 0.065, -0.08, 0, lean)
    .add(new THREE.CylinderGeometry(0.036, 0.036, 0.045, 14), 0x8d949a, x, y + 0.47, z + 0.1, 0, 0, Math.PI / 2)
    .add(new THREE.TorusGeometry(0.036, 0.006, 5, 14), 0x1c1c22, x + 0.024, y + 0.47, z + 0.1, 0, Math.PI / 2);
}
export function bicycle(b: Batch, rng: Rng, x: number, y: number, z: number, s = 1) {
  const color = pick(PRINT, rng),
    R = 0.3 * s,
    tube = (ax: number, ay: number, bx: number, by: number, r = 0.014, c = color) => {
      const [dx, dy] = [bx - ax, by - ay];
      b.add(
        new THREE.CylinderGeometry(r * s, r * s, Math.hypot(dx, dy) * s, 8),
        c,
        x + ((ax + bx) / 2) * s,
        y + ((ay + by) / 2) * s,
        z,
        0,
        0,
        Math.atan2(-dx, dy),
      );
    };
  for (const w of [-0.5, 0.5]) {
    b.add(new THREE.TorusGeometry(R, 0.02 * s, 8, 36), 0x1c1c22, x + w * s, y + 0.32 * s, z).add(
      new THREE.TorusGeometry(R * 0.93, 0.008 * s, 5, 36),
      0xc3c8cc,
      x + w * s,
      y + 0.32 * s,
      z,
    );
    for (let i = 0; i < 7; i++)
      b.add(
        new THREE.CylinderGeometry(0.002 * s, 0.002 * s, R * 1.86, 4),
        0xc3c8cc,
        x + w * s,
        y + 0.32 * s,
        z,
        0,
        0,
        (i / 7) * Math.PI,
      );
  }
  tube(-0.5, 0.32, -0.08, 0.3);
  tube(-0.5, 0.32, -0.17, 0.74);
  tube(-0.08, 0.3, -0.2, 0.82);
  tube(-0.17, 0.72, 0.34, 0.76);
  tube(-0.08, 0.3, 0.36, 0.68);
  tube(0.5, 0.32, 0.33, 0.86);
  tube(0.33, 0.9, 0.42, 0.92, 0.012, 0x3a3a40);
  b.add(lump(0.12 * s, 0.03 * s, 0.05 * s), 0x2a1d16, x - 0.21 * s, y + 0.85 * s, z).add(
    new THREE.TorusGeometry(0.07 * s, 0.008 * s, 6, 20),
    0x3a3a40,
    x - 0.08 * s,
    y + 0.3 * s,
    z + 0.03 * s,
  );
}
export function potted(b: Batch, rng: Rng, x: number, y: number, z: number, s = 1, flower?: number) {
  const pot = pick([0xb5653f, 0xe3dccb, 0x4a5f6b, 0x8a5a3a], rng),
    tall = rng() < 0.4;
  b.turned(
    pot,
    [
      [0, 0],
      [0.07 * s, 0],
      [0.1 * s, 0.15 * s],
      [0.108 * s, 0.15 * s],
      [0.108 * s, 0.17 * s],
      [0.09 * s, 0.17 * s],
      [0, 0.155 * s],
    ],
    x,
    y,
    z,
    18,
  );
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4,
      up = i / 26,
      r = (tall ? 0.09 : 0.15) * s * Math.sin(0.5 + up * 2.3),
      h = y + (0.2 + up * (tall ? 0.5 : 0.27)) * s;
    b.add(
      lump(0.055 * s, 0.012 * s, 0.03 * s, 7),
      pick(LEAF, rng),
      x + Math.cos(a) * r,
      h,
      z + Math.sin(a) * r,
      0,
      -a,
      0.5 - up,
    );
    if (flower && i % 3 === 0)
      b.ball(flower, 0.022 * s, x + Math.cos(a) * r * 1.15, h + 0.03 * s, z + Math.sin(a) * r * 1.15, 7);
  }
}
/** A bucket of cut flowers, all of one kind. */
export function bunch(b: Batch, rng: Rng, x: number, y: number, z: number) {
  const color = pick([0xd8456b, 0xe8b93a, 0xf3ead2, 0x8a5bb0, 0xe0703a, 0xc0303a], rng);
  b.turned(
    0x8d9aa3,
    [
      [0, 0],
      [0.085, 0],
      [0.12, 0.24],
      [0.11, 0.24],
      [0, 0.2],
    ],
    x,
    y,
    z,
    16,
  );
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4,
      r = 0.035 * Math.sqrt(i),
      h = 0.5 - r * 0.7 + rng() * 0.05;
    b.add(
      new THREE.CylinderGeometry(0.004, 0.004, h - 0.15, 4),
      0x4a7f3c,
      x + Math.cos(a) * r * 0.8,
      y + 0.15 + (h - 0.15) / 2,
      z + Math.sin(a) * r * 0.8,
    );
    b.add(lump(0.034, 0.026, 0.034, 8), color, x + Math.cos(a) * r, y + h, z + Math.sin(a) * r).ball(
      0xe8c25a,
      0.01,
      x + Math.cos(a) * r,
      y + h + 0.022,
      z + Math.sin(a) * r,
      5,
    );
  }
}
export function broom(b: Batch, rng: Rng, x: number, y: number, z: number) {
  const mop = rng() < 0.5;
  b.add(
    new THREE.CylinderGeometry(0.012, 0.012, 1.25, 8),
    pick([0xc39a66, 0x2f6f9f, 0xc0392b], rng),
    x,
    y + 0.82,
    z,
    -0.07,
  );
  if (mop)
    for (let i = 0; i < 12; i++)
      b.add(
        new THREE.CapsuleGeometry(0.011, 0.2, 3, 6),
        0xeee7d6,
        x + Math.sin(i) * 0.05,
        y + 0.12,
        z + 0.05 + Math.cos(i) * 0.03,
        0,
        0,
        Math.sin(i) * 0.4,
      );
  else
    b.soft(pick(PRINT, rng), 0.26, 0.05, 0.05, x, y + 0.16, z + 0.05, 0.015).box(
      0xd8b25a,
      0.25,
      0.12,
      0.035,
      x,
      y + 0.05,
      z + 0.05,
    );
}
export function pan(b: Batch, x: number, top: number, z: number, r: number) {
  b.add(new THREE.CylinderGeometry(r, r * 0.86, 0.045, 24), 0x3a3d42, x, top - 0.2 - r, z, Math.PI / 2)
    .add(new THREE.CylinderGeometry(r * 0.84, r * 0.84, 0.05, 24), 0x5d6268, x, top - 0.2 - r, z + 0.002, Math.PI / 2)
    .soft(0x1f2126, 0.026, 0.2, 0.016, x, top - 0.2, z, 0.008);
}
export function pot(b: Batch, rng: Rng, x: number, y: number, z: number) {
  const color = pick([0xb3372c, 0x2f6f9f, 0xd8d8d4, 0xe0a82e, 0x3e6f5a], rng);
  b.cylinder(color, 0.11, 0.105, 0.12, x, y, z, 24)
    .turned(
      color,
      [
        [0.115, 0],
        [0.11, 0.012],
        [0.03, 0.035],
        [0, 0.036],
      ],
      x,
      y + 0.12,
      z,
    )
    .ball(0x1f2126, 0.016, x, y + 0.17, z, 8);
  for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.022, 0.006, 5, 12), 0x1f2126, x + s * 0.118, y + 0.09, z);
}
export function cup(b: Batch, x: number, y: number, z: number, color = 0xf2f2ee) {
  b.turned(
    color,
    [
      [0, 0],
      [0.024, 0],
      [0.036, 0.03],
      [0.04, 0.065],
      [0.035, 0.065],
      [0, 0.05],
    ],
    x,
    y,
    z,
    16,
  ).add(new THREE.TorusGeometry(0.017, 0.005, 5, 12), color, x + 0.045, y + 0.036, z);
}
export function pizza(b: Batch, rng: Rng, x: number, y: number, z: number, r = 0.17, lean = 0) {
  const c = Math.cos(lean),
    s = Math.sin(lean),
    on = (px: number, up: number, pz: number): [number, number, number] => [
      x + px,
      y + up * c - pz * s,
      z + pz * c + up * s,
    ];
  b.add(new THREE.CylinderGeometry(r, r, 0.014, 28), 0xd39c5c, ...on(0, 0.007, 0), lean).add(
    new THREE.TorusGeometry(r * 0.95, r * 0.09, 7, 28),
    0xbf7f3c,
    ...on(0, 0.014, 0),
    Math.PI / 2 + lean,
  );
  b.add(new THREE.CylinderGeometry(r * 0.88, r * 0.88, 0.012, 28), 0xe9b950, ...on(0, 0.018, 0), lean);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      q = r * 0.24 * Math.sqrt(i);
    b.add(
      new THREE.CylinderGeometry(r * 0.13, r * 0.13, 0.008, 12),
      i % 4 === 3 ? 0x3e7d3a : pick([0xa8281e, 0xb8331f], rng),
      ...on(Math.cos(a) * q, 0.027, Math.sin(a) * q),
      lean,
    );
  }
}
export function chair(b: Batch, x: number, y: number, z: number, color: number, yaw = 0) {
  const at = (px: number, pz: number): [number, number] => [
    x + px * Math.cos(yaw) + pz * Math.sin(yaw),
    z - px * Math.sin(yaw) + pz * Math.cos(yaw),
  ];
  const [sx, sz] = at(0, 0);
  b.soft(color, 0.4, 0.045, 0.4, sx, y + 0.44, sz, 0.02, yaw);
  const [bx, bz] = at(0, -0.19);
  b.soft(color, 0.4, 0.34, 0.03, bx, y + 0.55, bz, 0.015, yaw);
  for (const px of [-0.17, 0.17])
    for (const pz of [-0.17, 0.17]) {
      const [lx, lz] = at(px, pz);
      b.cylinder(0x3a3a40, 0.013, 0.011, 0.44, lx, y, lz, 7);
    }
}
