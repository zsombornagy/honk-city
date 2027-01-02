import * as THREE from 'three';
import { pick, type Rng } from '../../core/math';
import type { Batch } from '../batch';
import {
  baguettes,
  ball,
  bicycle,
  books,
  bottle,
  bricks,
  broom,
  bunch,
  CLOTH,
  cake,
  carton,
  chair,
  cover,
  crate,
  cup,
  cut,
  dummy,
  folded,
  hat,
  kite,
  loaf,
  PRINT,
  pan,
  pizza,
  pot,
  potted,
  robot,
  rod,
  roll,
  row,
  shirt,
  shoe,
  sock,
  teddy,
  tin,
  toyCar,
} from './goods';

/** One bay of a shop is so wide and so high, in metres. A scene stands on y = 0, its middle is x = 0, and z = 0 is where its picture will hang. */
export const BAY = { wide: 3.2, high: 3.1 };
const HALF = BAY.wide / 2;
type Scene = (b: Batch, rng: Rng) => void;
/** What one sees of a shop: along the wall, in the middle of the room, and close behind the glass. */
interface Interior {
  wall: Scene;
  middle: Scene;
  window: Scene;
}

const OAK = 0xa97c50,
  WALNUT = 0x6a4630,
  PALE = 0xe4ddcf,
  STEEL = 0xb9c0c6,
  DARK = 0x2b2e33;

/** Boards with a back, from one end of the bay to the other, so that several bays make one long shelf. `fill` gets the height of each board. */
function shelf(
  b: Batch,
  color: number,
  boards: number[],
  deep: number,
  fill: (y: number, i: number, room: number) => void,
  top = 2.45,
) {
  b.box(new THREE.Color(color).multiplyScalar(0.62).getHex(), BAY.wide, top, 0.03, 0, 0, -deep);
  for (const s of [-1, 1]) b.box(color, 0.045, top, deep, s * (HALF - 0.02), 0, -deep / 2);
  b.box(color, 0.045, top, deep, 0, 0, -deep / 2).box(color, BAY.wide, 0.05, deep + 0.03, 0, top, -deep / 2);
  boards.forEach((y, i) => {
    b.box(color, BAY.wide, 0.032, deep, 0, y - 0.032, -deep / 2).box(PALE, BAY.wide, 0.03, 0.006, 0, y - 0.034, 0.003);
    fill(y, i, (boards[i + 1] ?? top) - y - 0.04);
  });
}
/** On both halves of a shelf, between its posts. */
const halves = (fill: (from: number, to: number) => void) => {
  fill(-HALF + 0.05, -0.03);
  fill(0.03, HALF - 0.05);
};
function counter(b: Batch, color: number, top: number, wide = 2.3, x = 0, high = 0.95) {
  b.soft(color, wide, high, 0.6, x, 0, -0.1, 0.02)
    .soft(top, wide + 0.1, 0.05, 0.72, x, high, -0.1, 0.02)
    .box(new THREE.Color(color).multiplyScalar(0.6).getHex(), wide - 0.1, 0.1, 0.6, x, 0, -0.07);
  for (let at = -wide / 2 + 0.3; at < wide / 2 - 0.1; at += 0.5)
    b.box(new THREE.Color(color).multiplyScalar(0.82).getHex(), 0.02, high - 0.2, 0.012, x + at, 0.15, 0.2);
}
function till(b: Batch, x: number, y: number) {
  b.soft(DARK, 0.34, 0.1, 0.3, x, y, -0.1, 0.02)
    .add(new THREE.BoxGeometry(0.3, 0.2, 0.025), DARK, x, y + 0.22, -0.1, -0.25)
    .add(new THREE.BoxGeometry(0.26, 0.16, 0.006), 0x8fc4dd, x, y + 0.222, -0.085, -0.25);
}
function table(b: Batch, x: number, z: number, r: number, top: number, high = 0.74) {
  b.cylinder(top, r, r, 0.035, x, high, z, 32)
    .cylinder(DARK, 0.03, 0.03, high, x, 0, z, 10)
    .cylinder(DARK, 0.2, 0.22, 0.025, x, 0, z, 24);
}
/** A low step behind the glass, on which things are shown. */
const podium = (b: Batch, color: number, high = 0.62) => b.soft(color, BAY.wide + 0.1, high, 0.7, 0, 0, -0.1, 0.02);
function spotlight(b: Batch, x: number, y: number, z: number, color = 0xf1d9a0) {
  b.cylinder(DARK, 0.006, 0.006, 3.1 - y, x, y, z, 6)
    .turned(
      color,
      [
        [0.13, 0],
        [0.125, 0.02],
        [0.05, 0.14],
        [0.02, 0.16],
      ],
      x,
      y - 0.14,
      z,
      20,
    )
    .ball(0xfff6dc, 0.045, x, y - 0.11, z, 10);
}
/** A board with something written on it that nobody can read from outside. */
function board(b: Batch, rng: Rng, x: number, y: number, w: number, h: number, z = 0) {
  b.soft(WALNUT, w + 0.08, h + 0.08, 0.04, x, y - 0.04, z, 0.01).box(0x23282b, w, h, 0.01, x, y, z + 0.022);
  for (let line = y + h - 0.14; line > y + 0.05; line -= 0.1) {
    const long = w * (0.3 + rng() * 0.3);
    b.box(0xe9e4d6, long, 0.022, 0.004, x - w / 2 + 0.07 + long / 2, line, z + 0.029).box(
      0xe8c25a,
      0.09,
      0.022,
      0.004,
      x + w / 2 - 0.11,
      line,
      z + 0.029,
    );
  }
}
function rail(b: Batch, y: number, z = 0) {
  b.add(new THREE.CylinderGeometry(0.014, 0.014, BAY.wide, 10), STEEL, 0, y, z, 0, 0, Math.PI / 2);
}
function sofa(b: Batch, x: number, z: number, color: number, wide = 1.7) {
  const dark = new THREE.Color(color).multiplyScalar(0.85).getHex();
  b.soft(dark, wide, 0.2, 0.75, x, 0.14, z, 0.05).soft(color, wide, 0.5, 0.2, x, 0.36, z - 0.28, 0.08);
  for (const s of [-1, 1])
    b.soft(color, 0.18, 0.46, 0.75, x + s * (wide / 2 + 0.03), 0.14, z, 0.07).soft(
      color,
      wide / 2 - 0.02,
      0.16,
      0.56,
      x + (s * wide) / 4,
      0.32,
      z + 0.07,
      0.06,
    );
  for (const s of [-1, 1])
    for (const q of [-0.28, 0.28]) b.cylinder(WALNUT, 0.022, 0.016, 0.14, x + s * (wide / 2 - 0.05), 0, z + q, 8);
}
/** A tall plant in a pot, as they stand in halls. */
function palm(b: Batch, rng: Rng, x: number, z: number, high = 1.9) {
  b.turned(
    0xd9d5cb,
    [
      [0, 0],
      [0.17, 0],
      [0.24, 0.42],
      [0.22, 0.42],
      [0, 0.38],
    ],
    x,
    0,
    z,
    24,
  );
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4,
      up = 0.25 + (i / 46) * 0.75,
      r = 0.12 + 0.33 * Math.sin(up * 2.9);
    b.add(
      new THREE.SphereGeometry(1, 8, 5).scale(0.17, 0.012, 0.045),
      pick([0x2f6a35, 0x3f7f3c, 0x548f46], rng),
      x + Math.cos(a) * r,
      0.42 + up * (high - 0.45),
      z + Math.sin(a) * r,
      0,
      -a,
      0.55 - up * 0.3,
    );
  }
  b.cylinder(0x6b4a2c, 0.02, 0.03, high - 0.7, x, 0.35, z, 8);
}

export const INTERIORS = {
  grocery: {
    wall: (b, rng) =>
      shelf(b, 0x8f979d, [0.18, 0.66, 1.1, 1.52, 1.94], 0.4, (y, i, room) =>
        halves((from, to) => {
          const color = pick(PRINT, rng);
          if (i % 2) row(from, to, (x, left) => (left > 0.1 ? carton(b, rng, x, y, -0.08) : 0));
          else if (i === 4) row(from, to, (x) => bottle(b, rng, x + 0.045, y, -0.1));
          else
            for (let x = from + 0.05; x < to - 0.03; x += 0.094)
              for (let up = 0; up + 0.13 < room && up < 0.3; up += 0.128)
                tin(b, rng, x, y + up, -0.08, x < (from + to) / 2 ? color : undefined);
        }),
      ),
    middle: (b, rng) => {
      // Fruit on a slope, as on a market
      b.box(WALNUT, 2.5, 0.5, 0.5, 0, 0, -0.35);
      [0xc0392b, 0xe08a2e, 0x6f9f3c, 0xe8c84a].forEach((color, i) => {
        crate(b, rng, -0.9 + i * 0.6, 0.5, -0.3, color, 0.045);
        crate(b, rng, -0.9 + i * 0.6, 0.16, 0.1, [0x8a3f6a, 0xd9533a, 0xe3dccb, 0x4f7f3a][i], 0.05);
      });
    },
    window: (b, rng) => {
      podium(b, 0x9a6f45, 0.5);
      [0xc0392b, 0xe8a02e, 0x7aa83c, 0x6a3f6a, 0xe3c04a].forEach((color, i) =>
        crate(b, rng, -1.28 + i * 0.64, 0.52, 0, color, i % 2 ? 0.042 : 0.05),
      );
      for (let i = 0; i < 5; i++) bottle(b, rng, -1.3 + i * 0.1, 0.9, -0.34);
    },
  },
  books: {
    wall: (b, rng) =>
      shelf(
        b,
        WALNUT,
        [0.14, 0.52, 0.89, 1.26, 1.63, 2.0],
        0.28,
        (y) => halves((from, to) => books(b, rng, from, to, y, -0.12, 0.31)),
        2.4,
      ),
    middle: (b, rng) => {
      // A table full of new ones, and a lamp over it
      b.soft(OAK, 1.9, 0.05, 0.9, 0, 0.74, -0.1, 0.015);
      for (const s of [-0.85, 0.85]) for (const q of [-0.45, 0.25]) b.box(OAK, 0.06, 0.74, 0.06, s, 0, q);
      for (let i = 0; i < 7; i++)
        for (let k = 0, n = 3 + Math.floor(rng() * 6); k < n; k++)
          b.soft(
            pick(PRINT, rng),
            0.2,
            0.032,
            0.26,
            -0.78 + i * 0.26,
            0.79 + k * 0.033,
            0.12,
            0.005,
            (rng() - 0.5) * 0.12,
          );
      for (let i = 0; i < 4; i++) cover(b, rng, -0.6 + i * 0.4, 0.79, -0.22, 1.05);
      spotlight(b, 0, 2.15, -0.1, 0x2f5a4a);
    },
    window: (b, rng) => {
      podium(b, WALNUT, 0.6);
      for (let i = 0; i < 7; i++) cover(b, rng, -1.35 + i * 0.45, 0.62, 0.08 - (i % 2) * 0.22, 1.25);
      b.box(OAK, BAY.wide, 0.03, 0.2, 0, 1.18, -0.3);
      books(b, rng, -HALF + 0.05, -0.4, 1.21, -0.3, 0.27);
      for (let i = 0; i < 4; i++) cover(b, rng, 0.1 + i * 0.38, 1.21, -0.28, 1.1);
    },
  },
  bakery: {
    wall: (b, rng) =>
      shelf(b, OAK, [0.9, 1.3, 1.7, 2.1], 0.4, (y, i) =>
        halves((from, to) => {
          if (i === 3) return row(from, to, (x, left) => (left > 0.1 ? carton(b, rng, x, y, -0.1) : 0));
          if (i === 1)
            for (let x = from + 0.07; x < to - 0.03; x += 0.115) for (const z of [-0.06, -0.2]) roll(b, rng, x, y, z);
          else row(from + 0.02, to, (x, left) => (left > 0.38 ? loaf(b, rng, x + 0.18, y, -0.14) : 0));
        }),
      ),
    middle: (b, rng) => {
      counter(b, 0xe9dfcc, OAK, 2.5);
      // Cakes under glass
      for (let i = 0; i < 4; i++) cake(b, rng, -0.95 + i * 0.42, 1, -0.05, 0.95);
      till(b, 0.95, 1);
      for (const x of [-0.7, 0.5]) spotlight(b, x, 2.2, -0.1);
    },
    window: (b, rng) => {
      podium(b, 0xd9cbb0, 0.6);
      baguettes(b, rng, -1.25, 0.6, -0.05);
      cake(b, rng, -0.55, 0.6, 0, 1.5);
      cake(b, rng, 0.05, 0.6, -0.1, 1.2);
      b.soft(OAK, 0.95, 0.04, 0.42, 1, 0.64, 0, 0.01);
      for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) roll(b, rng, 0.66 + i * 0.135, 0.68, -0.13 + k * 0.12);
      for (let i = 0; i < 4; i++) roll(b, rng, 0.74 + i * 0.135, 0.755, -0.05);
    },
  },
  clothes: {
    wall: (b, rng) => {
      shelf(b, PALE, [0.16, 1.9], 0.42, (y, i) =>
        halves((from, to) => {
          for (let x = from + 0.2; x < to - 0.1; x += 0.34)
            if (i && rng() < 0.45) hat(b, rng, x, y, -0.18);
            else folded(b, rng, x, y, -0.18, 3 + Math.floor(rng() * 5));
        }),
      );
      rail(b, 1.78, -0.14);
      for (let x = -HALF + 0.3; x < HALF - 0.15; x += 0.19) shirt(b, rng, x, 1.76, -0.1 - rng() * 0.04, 0.95);
    },
    middle: (b, rng) => {
      b.soft(OAK, 1.6, 0.06, 0.8, 0, 0.68, -0.1, 0.015).box(OAK, 1.5, 0.68, 0.06, 0, 0, -0.1);
      for (let i = 0; i < 4; i++) folded(b, rng, -0.57 + i * 0.38, 0.74, 0.1, 3 + Math.floor(rng() * 4));
      for (let i = 0; i < 3; i++) hat(b, rng, -0.45 + i * 0.45, 0.74, -0.3);
      dummy(b, rng, 1.2, 0, -0.1);
    },
    window: (b, rng) => {
      podium(b, PALE, 0.42);
      dummy(b, rng, -1.05, 0.42, -0.1);
      dummy(b, rng, 0.55, 0.42, -0.1);
      for (const [x, h] of [
        [-0.3, 0.5],
        [1.2, 0.66],
      ]) {
        b.soft(OAK, 0.5, h, 0.42, x, 0.42, 0, 0.01);
        if (x < 0) for (const s of [-0.09, 0.06]) shoe(b, rng, x + s, 0.42 + h, 0.02, 0x8a4f35);
        else hat(b, rng, x, 0.42 + h, 0);
      }
      rail(b, 1.95, 0.02);
      for (let i = 0; i < 4; i++) sock(b, rng, -0.42 + i * 0.15 - 0.1, 1.94, 0.02);
      for (let i = 0; i < 3; i++) sock(b, rng, 1.02 + i * 0.16, 1.94, 0.02);
    },
  },
  toys: {
    wall: (b, rng) =>
      shelf(b, 0xe9c46a, [0.16, 0.66, 1.16, 1.66], 0.4, (y, i) =>
        halves((from, to) => {
          if (i === 0) for (let x = from + 0.16; x < to - 0.1; x += 0.29) ball(b, rng, x, y, -0.15, 0.13);
          else if (i === 1) for (let x = from + 0.15; x < to - 0.05; x += 0.28) teddy(b, rng, x, y, -0.15, 1);
          else if (i === 2)
            row(from, to, (x, left) => {
              if (left < 0.2) return 0;
              if (rng() < 0.5) return carton(b, rng, x, y, -0.1);
              robot(b, rng, x + 0.13, y, -0.12, 0.85);
              return 0.26;
            });
          else
            for (let x = from + 0.15; x < to - 0.05; x += 0.27)
              for (const up of [0, 0.15]) {
                if (up) b.box(0xf6efdc, 0.24, 0.012, 0.14, x, y + up - 0.012, -0.1);
                toyCar(b, rng, x, y + up, -0.1);
              }
        }),
      ),
    middle: (b, rng) => {
      b.soft(0x5aa3a8, 1.8, 0.06, 0.9, 0, 0.55, -0.1, 0.03);
      for (const s of [-0.75, 0.75]) b.cylinder(0xe9c46a, 0.04, 0.04, 0.55, s, 0, -0.1);
      bricks(b, rng, -0.55, 0.61, 0.1, 0.11);
      teddy(b, rng, 0.1, 0.61, -0.1, 1.5);
      robot(b, rng, 0.62, 0.61, 0, 1.1);
      kite(b, rng, -0.9, 2.35, -0.2);
      kite(b, rng, 0.8, 2.2, -0.2);
    },
    window: (b, rng) => {
      podium(b, 0xd9533a, 0.5);
      teddy(b, rng, -1.1, 0.5, -0.05, 2.1);
      robot(b, rng, -0.45, 0.5, 0, 1.5);
      bricks(b, rng, 0.15, 0.5, 0.05, 0.12);
      for (let i = 0; i < 3; i++) toyCar(b, rng, 0.62 + i * 0.27, 0.5, 0.12);
      ball(b, rng, 0.85, 0.5, -0.2, 0.17);
      teddy(b, rng, 1.3, 0.5, -0.15, 1.4);
      kite(b, rng, 0.35, 2.1, 0);
    },
  },
  sport: {
    wall: (b, rng) => {
      b.box(0x6f8594, BAY.wide, 2.5, 0.03, 0, 0, -0.35);
      for (let y = 0.25; y < 2.4; y += 0.2) b.box(0x5f7584, BAY.wide, 0.012, 0.012, 0, y, -0.33);
      b.box(OAK, 1.5, 0.05, 0.12, -0.8, 1.35, -0.25).box(OAK, 1.5, 0.12, 0.25, -0.8, 0, -0.2);
      for (let i = 0; i < 8; i++) rod(b, rng, -1.45 + i * 0.185, 0.12, -0.2);
      bicycle(b, rng, 0.85, 1.35, -0.2, 0.85);
      for (let i = 0; i < 4; i++) ball(b, rng, 0.25 + i * 0.3, 0.72, -0.2, 0.12);
      b.box(OAK, 1.5, 0.04, 0.3, 0.8, 0.68, -0.2).box(OAK, 1.5, 0.04, 0.3, 0.8, 0.14, -0.2);
      for (let i = 0; i < 5; i++)
        for (const s of [-0.055, 0.055])
          shoe(b, rng, 0.25 + i * 0.28 + s, 0.18, -0.18, CLOTH[(i * 2 + 1) % CLOTH.length]);
    },
    middle: (b, rng) => {
      counter(b, 0x4a5f6b, OAK, 1.5, -0.5);
      till(b, -0.9, 1);
      bicycle(b, rng, 0.95, 0, 0.1, 0.95);
    },
    window: (b, rng) => {
      podium(b, 0x7a8a68, 0.3);
      bicycle(b, rng, -0.75, 0.3, 0.05, 1.1);
      for (let i = 0; i < 3; i++) rod(b, rng, 0.28 + i * 0.2, 0.3, -0.05);
      // A bucket, boots, and a fish that is none
      b.turned(
        0x2f6f9f,
        [
          [0, 0],
          [0.11, 0],
          [0.15, 0.26],
          [0.14, 0.26],
          [0, 0.2],
        ],
        1.05,
        0.3,
        0.05,
      );
      ball(b, rng, 1.35, 0.3, 0.1, 0.13);
      b.add(new THREE.SphereGeometry(1, 16, 10).scale(0.27, 0.1, 0.05), 0x7fa3b5, 1.05, 1.5, 0)
        .add(
          cut(
            [
              [0, 0],
              [0.13, 0.1],
              [0.11, 0],
              [0.13, -0.1],
            ],
            0.02,
          ),
          0x6b8fa3,
          1.28,
          1.5,
          0,
        )
        .ball(0x1c1c22, 0.014, 0.86, 1.52, 0.045, 8);
    },
  },
  plants: {
    wall: (b, rng) =>
      shelf(b, OAK, [0.16, 0.9, 1.62], 0.42, (y, i) =>
        halves((from, to) => {
          for (let x = from + 0.17; x < to - 0.08; x += 0.31)
            potted(
              b,
              rng,
              x,
              y,
              -0.16,
              i === 0 ? 1.15 : 1,
              rng() < 0.45 ? pick([0xd8456b, 0xf3ead2, 0xe8b93a, 0x8a5bb0], rng) : undefined,
            );
        }),
      ),
    middle: (b, rng) => {
      for (const [x, h] of [
        [-0.9, 0.3],
        [-0.45, 0.5],
        [0, 0.35],
        [0.45, 0.55],
        [0.9, 0.3],
      ]) {
        b.cylinder(OAK, 0.17, 0.17, h, x, 0, 0, 20);
        bunch(b, rng, x, h, 0);
      }
    },
    window: (b, rng) => {
      podium(b, OAK, 0.3);
      for (let i = 0; i < 6; i++) bunch(b, rng, -1.35 + i * 0.3, 0.3 + (i % 2) * 0.2, 0.05 - (i % 2) * 0.25);
      potted(b, rng, 0.75, 0.3, 0, 2.1);
      potted(b, rng, 1.3, 0.3, 0.05, 1.4, 0xd8456b);
      for (const x of [-0.9, 0.1]) {
        b.cylinder(DARK, 0.004, 0.004, 0.7, x, 2.4, 0, 5);
        potted(b, rng, x, 2.1, 0, 1.3);
      }
    },
  },
  household: {
    wall: (b, rng) => {
      shelf(b, 0xc9c2b4, [0.16, 0.62, 1.95], 0.38, (y, i) =>
        halves((from, to) => {
          if (i === 2) return row(from, to, (x, left) => (left > 0.1 ? carton(b, rng, x, y, -0.1) : 0));
          for (let x = from + 0.16; x < to - 0.1; x += 0.3) pot(b, rng, x, y, -0.15);
        }),
      );
      rail(b, 1.84, -0.06);
      for (let i = 0; i < 9; i++) pan(b, -1.35 + i * 0.335, 1.84, -0.05, 0.1 + (i % 3) * 0.022);
    },
    middle: (b, rng) => {
      b.soft(OAK, 1.7, 0.05, 0.7, 0, 0.74, -0.1, 0.015).box(OAK, 1.5, 0.74, 0.05, 0, 0, -0.1);
      for (let i = 0; i < 6; i++) cup(b, -0.7 + i * 0.12, 0.79, 0.12, pick(PRINT, rng));
      for (let i = 0; i < 9; i++) b.cylinder(0xf2f2ee, 0.11, 0.07, 0.012, 0.25, 0.79 + i * 0.013, 0.02, 24);
      pot(b, rng, 0.6, 0.79, 0);
      for (let i = 0; i < 5; i++) broom(b, rng, 1.05 + i * 0.1, 0, 0);
    },
    window: (b, rng) => {
      podium(b, 0xc9c2b4, 0.5);
      for (let i = 0; i < 3; i++) broom(b, rng, -1.35 + i * 0.2, 0.5, -0.1);
      for (let i = 0; i < 3; i++) pot(b, rng, -0.5 + (i % 2) * 0.29, 0.5 + Math.floor(i / 2) * 0.19, 0);
      b.turned(
        0xd9533a,
        [
          [0, 0],
          [0.11, 0],
          [0.15, 0.26],
          [0.14, 0.26],
          [0, 0.2],
        ],
        0.3,
        0.5,
        0.05,
      );
      // A bed lamp on a pile of pillows
      for (let i = 0; i < 4; i++)
        b.add(new THREE.SphereGeometry(1, 18, 12).scale(0.3, 0.075, 0.19), pick(CLOTH, rng), 0.95, 0.58 + i * 0.13, 0);
      rail(b, 2, 0);
      for (let i = 0; i < 4; i++) pan(b, -0.6 + i * 0.36, 2, 0, 0.11 + (i % 2) * 0.03);
    },
  },
  cafe: {
    wall: (b, rng) => {
      b.box(0x4a5f55, BAY.wide, 1.15, 0.04, 0, 0, -0.4);
      for (let x = -HALF; x < HALF; x += 0.2) b.box(0x3f5249, 0.012, 1.15, 0.012, x, 0, -0.375);
      for (const y of [1.45, 1.85]) {
        b.box(OAK, 1.55, 0.04, 0.24, -0.78, y - 0.04, -0.28);
        if (y < 1.6) row(-1.5, -0.05, (x) => bottle(b, rng, x + 0.05, y, -0.28));
        else for (let i = 0; i < 12; i++) cup(b, -1.45 + i * 0.12, y, -0.26, pick([0xf2f2ee, 0xc97b5a, 0x35506e], rng));
      }
      board(b, rng, 0.8, 1.35, 1.2, 0.9, -0.36);
    },
    middle: (b, rng) => {
      counter(b, 0x6a4630, 0xd8d2c4, 2.5);
      // The coffee machine
      b.soft(STEEL, 0.56, 0.36, 0.36, -0.75, 1, -0.15, 0.03)
        .box(DARK, 0.5, 0.13, 0.02, -0.75, 1.06, 0.03)
        .cylinder(DARK, 0.02, 0.02, 0.07, -0.85, 1.13, 0.08, 8)
        .cylinder(DARK, 0.02, 0.02, 0.07, -0.65, 1.13, 0.08, 8);
      for (let i = 0; i < 5; i++) cup(b, -0.95 + i * 0.1, 1.36, -0.15);
      cake(b, rng, 0, 1, 0, 1.05);
      for (let i = 0; i < 4; i++) roll(b, rng, 0.38 + i * 0.12, 1, 0.05);
      till(b, 1, 1);
      for (const x of [-0.8, 0, 0.8]) spotlight(b, x, 2.15, 0);
    },
    window: (b, rng) => {
      for (const x of [-0.95, 0.75]) {
        table(b, x, 0, 0.36, OAK);
        cup(b, x - 0.1, 0.775, 0.08);
        cup(b, x + 0.13, 0.775, -0.04, 0xc97b5a);
        b.cylinder(0x9fc3d4, 0.02, 0.028, 0.12, x, 0.775, -0.1, 12).ball(0xd8456b, 0.028, x, 0.93, -0.1, 8);
        for (const s of [-1, 1])
          chair(b, x + s * 0.56, 0, 0, pick([0xa8443a, 0x4f7a5a, 0xd9a441], rng), (-s * Math.PI) / 2);
      }
    },
  },
  pizza: {
    wall: (b, rng) => {
      // The oven: a dome of bricks with the fire in it
      const brick = [0xa85a3c, 0x9a4f35, 0xb5694a];
      for (let y = 0; y < 15; y++)
        for (let i = 0; i < 9; i++) {
          const x = -1.42 + i * 0.2 + (y % 2) * 0.1,
            at = 0.065 + y * 0.13,
            mouth = Math.hypot(x + 0.62, Math.max(0, at - 1) * 1.15) < 0.4 && at > 0.92;
          if (x < 0.25 && !mouth) b.soft(pick(brick, rng), 0.19, 0.12, 0.2, x, at - 0.06, -0.2, 0.012);
        }
      b.box(0x1a0d08, 1, 0.55, 0.02, -0.62, 0.92, -0.42).box(0x4a3a30, 1, 0.05, 0.3, -0.62, 0.89, -0.14);
      for (let i = 0; i < 9; i++)
        b.add(
          new THREE.ConeGeometry(0.045 + rng() * 0.03, 0.18 + rng() * 0.16, 8),
          [0xffb52e, 0xff7a1f, 0xffe27a][i % 3],
          -0.88 + i * 0.065,
          1.02,
          -0.34 + (i % 2) * 0.03,
        );
      for (const x of [-1, -0.66])
        b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 8), 0x4a2f1c, x + 0.15, 0.97, -0.3, 0, 0.3, Math.PI / 2);
      b.box(OAK, 1.2, 0.04, 0.26, 0.95, 1.2, -0.28).box(OAK, 1.2, 0.04, 0.26, 0.95, 1.6, -0.28);
      for (let i = 0; i < 11; i++) tin(b, rng, 0.42 + i * 0.1, 1.24, -0.26, 0xb3202a);
      row(0.4, 1.5, (x) => bottle(b, rng, x + 0.05, 1.64, -0.26));
      b.box(0xe4ddcf, 1.2, 1.1, 0.03, 0.95, 0, -0.38);
    },
    middle: (b, rng) => {
      counter(b, 0x2f5a3c, 0xe4ddcf, 2.6);
      for (let i = 0; i < 3; i++) pizza(b, rng, -0.95 + i * 0.48, 1, 0, 0.2);
      for (let i = 0; i < 9; i++)
        b.box(i % 2 ? 0xd9b98a : 0xcfae7d, 0.4, 0.045, 0.4, 0.55, 1 + i * 0.047, -0.1, (rng() - 0.5) * 0.06);
      till(b, 1.05, 1);
      for (const x of [-0.8, 0.1, 0.95]) spotlight(b, x, 2.15, 0, 0xb3202a);
    },
    window: (b, rng) => {
      for (const x of [-0.85, 0.85]) {
        table(b, x, 0, 0.42, 0xf2eee4);
        for (let i = -3; i <= 3; i++)
          for (let k = -3; k <= 3; k++)
            if ((i + k) % 2 && Math.hypot(i, k) < 3.2)
              b.box(0xb3202a, 0.118, 0.004, 0.118, x + i * 0.12, 0.775, k * 0.12);
        pizza(b, rng, x, 0.785, 0.02, 0.21);
        bottle(b, rng, x + 0.3, 0.78, -0.16);
        for (const s of [-1, 1]) chair(b, x + s * 0.62, 0, 0, 0x2f5a3c, (-s * Math.PI) / 2);
      }
    },
  },
  lobby: {
    wall: (b, rng) => {
      // Wood, a strip of light, and the lift
      for (let i = 0; i < 16; i++)
        b.soft(pick([0x9a7048, 0xa27850, 0x92683f], rng), 0.19, BAY.high, 0.03, -HALF + 0.1 + i * 0.2, 0, -0.3, 0.006);
      b.box(0xd8d4ca, 1.5, 2.4, 0.05, -0.55, 0, -0.27).box(0x23272b, 1.2, 2.2, 0.02, -0.55, 0, -0.24);
      for (const s of [-1, 1]) b.soft(STEEL, 0.585, 2.18, 0.03, -0.55 + s * 0.297, 0, -0.23, 0.005);
      b.box(DARK, 0.08, 0.2, 0.02, 0.33, 1.1, -0.26)
        .ball(0xffb52e, 0.015, 0.33, 1.23, -0.245, 8)
        .box(0xffe2a8, 0.5, 0.1, 0.02, -0.55, 2.25, -0.23);
      b.soft(0x35506e, 0.72, 0.95, 0.03, 1.02, 1.1, -0.26, 0.006);
      for (let i = 0; i < 7; i++)
        b.soft(
          pick(CLOTH, rng),
          0.1 + rng() * 0.3,
          0.06 + rng() * 0.16,
          0.012,
          0.85 + rng() * 0.35,
          1.17 + i * 0.1,
          -0.235,
          0.004,
          0,
        );
    },
    middle: (b, rng) => {
      // Somewhere to ask, and somewhere to wait
      b.soft(0xe4ddcf, 1.5, 1.05, 0.5, -0.7, 0, -0.1, 0.03)
        .soft(WALNUT, 1.6, 0.05, 0.6, -0.7, 1.05, -0.1, 0.015)
        .box(0xffe2a8, 1.4, 0.03, 0.02, -0.7, 0.98, 0.16);
      till(b, -0.95, 1.1);
      potted(b, rng, -0.25, 1.1, -0.1, 0.9);
      palm(b, rng, 0.85, -0.1);
    },
    window: (b, rng) => {
      sofa(b, -0.55, 0, pick([0x6b7f8f, 0x8a5a4a, 0x5f7a66], rng));
      table(b, 0.75, 0.05, 0.3, WALNUT, 0.42);
      cover(b, rng, 0.72, 0.45, 0, 0.8);
      palm(b, rng, 1.35, -0.15, 1.7);
      b.box(0x8f8a80, BAY.wide, 0.015, 0.9, 0, 0, 0);
    },
  },
  office: {
    wall: (b, rng) => {
      b.soft(OAK, 1.9, 0.95, 0.03, -0.3, 1.3, -0.3, 0.01).box(0xc9a06a, 1.8, 0.85, 0.01, -0.3, 1.35, -0.28);
      for (let i = 0; i < 9; i++)
        b.add(
          new THREE.BoxGeometry(0.15, 0.21, 0.004),
          pick([0xffffff, 0xf7efc9, 0xdcecf4, 0xf3d9d0], rng),
          -1.03 + (i % 5) * 0.36,
          1.58 + Math.floor(i / 5) * 0.35 - 0.06,
          -0.27,
          0,
          0,
          (rng() - 0.5) * 0.12,
        ).ball(0xc0392b, 0.01, -1.03 + (i % 5) * 0.36, 1.66 + Math.floor(i / 5) * 0.35 - 0.06, -0.265, 6);
      b.soft(0x8d979e, 0.62, 1.35, 0.4, 1.15, 0, -0.2, 0.01);
      for (let i = 0; i < 4; i++)
        b.box(0x7b858c, 0.56, 0.3, 0.01, 1.15, 0.04 + i * 0.33, 0.005).box(
          DARK,
          0.14,
          0.018,
          0.02,
          1.15,
          0.24 + i * 0.33,
          0.012,
        );
      potted(b, rng, 1.15, 1.35, -0.15, 1.2);
    },
    middle: (b, rng) => {
      counter(b, 0xdfe5e8, OAK, 1.9, -0.35, 0.86);
      b.add(new THREE.BoxGeometry(0.5, 0.32, 0.03), DARK, -0.4, 1.16, 0.02, -0.06)
        .cylinder(DARK, 0.02, 0.02, 0.1, -0.4, 0.92, 0, 8)
        .soft(DARK, 0.2, 0.015, 0.14, -0.4, 0.91, 0, 0.005);
      for (let i = 0; i < 6; i++)
        b.soft(
          pick([0xffffff, 0xf0ece2], rng),
          0.21,
          0.012,
          0.29,
          -0.95,
          0.91 + i * 0.013,
          0.02,
          0.002,
          (rng() - 0.5) * 0.15,
        );
      cup(b, 0.1, 0.91, 0.1);
      chair(b, 1.15, 0, 0, 0x3f7fa0);
    },
    // The window sill: plants, and papers that one may take along
    window: (b, rng) => {
      b.box(0xe7e3d8, BAY.wide + 0.1, 0.05, 0.3, 0, 0.5, -0.1);
      for (const x of [-1.15, rng() < 0.5 ? 0.9 : 1.25]) potted(b, rng, x, 0.55, -0.08, 1.2);
      b.soft(0xb9c2c8, 0.5, 0.2, 0.16, 0.1, 0.55, -0.1, 0.01);
      for (let i = 0; i < 3; i++) b.box(PRINT[i], 0.13, 0.22, 0.03, -0.06 + i * 0.16, 0.6, -0.1);
    },
  },
} satisfies Record<string, Interior>;
export type ShopKind = keyof typeof INTERIORS;
export const SHOP_KINDS = Object.keys(INTERIORS) as ShopKind[];
