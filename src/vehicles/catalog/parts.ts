import * as THREE from 'three';
import { pebble } from '../loft';
import { AMBER, BLACK, CHROME, LAMP, PLASTIC } from './colors';
import type { DetailKit } from './types';

/** Pictures of lamps, side by side; `materials.ts` paints them. */
export const LAMP_PICTURES = ['plain', 'round', 'slit', 'square'] as const;
export const TAIL_PICTURES = ['tall', 'round', 'slit', 'plain'] as const;
export type LampPicture = (typeof LAMP_PICTURES)[number];
export type TailPicture = (typeof TAIL_PICTURES)[number];

/** Lays one of the pictures over a shape: seen from the front, or from above if it lies flat in the bonnet. */
function faced(g: THREE.BufferGeometry, number: number): THREE.BufferGeometry {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!,
    at = g.attributes.position,
    uv = g.attributes.uv,
    flat = max.z - min.z > 2 * (max.y - min.y);
  for (let i = 0; i < at.count; i++) {
    const u = (at.getX(i) - min.x) / (max.x - min.x),
      v = flat ? (max.z - at.getZ(i)) / (max.z - min.z) : (at.getY(i) - min.y) / (max.y - min.y);
    uv.setXY(i, (number + 0.03 + u * 0.94) / 4, 0.03 + v * 0.94);
  }
  return g;
}
type Place = [x: number, y: number, z: number];

export const headlamp = (
  kit: DetailKit,
  shape: THREE.BufferGeometry,
  picture: LampPicture,
  [x, y, z]: Place,
  turn = 0,
  lean = 0,
  color = LAMP,
) => kit.lamps.add(faced(shape, LAMP_PICTURES.indexOf(picture)), color, x, y, z, lean, turn);
export const indicator = (kit: DetailKit, shape: THREE.BufferGeometry, place: Place, turn = 0) =>
  headlamp(kit, shape, 'plain', place, turn, 0, AMBER);
export const tailLamp = (
  kit: DetailKit,
  shape: THREE.BufferGeometry,
  picture: TailPicture,
  [x, y, z]: Place,
  turn = 0,
) => kit.brakes.add(faced(shape, TAIL_PICTURES.indexOf(picture)), 0xffffff, x, y, z, 0, turn);

/** A thin dark line through the points: the gap between two panels. */
export function seam(kit: DetailKit, points: Place[], width = 0.006, color = BLACK) {
  const path = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    false,
    'catmullrom',
    0.1,
  );
  kit.plain.add(new THREE.TubeGeometry(path, points.length * 2, width, 4), color);
}
/** The gap around the bonnet. */
export function bonnetSeam(kit: DetailKit, [from, to]: [number, number]) {
  const edge = (z: number) => (kit.widthAt(z) - kit.radius) * 0.9,
    n = 8;
  kit.bothSides((s) =>
    seam(
      kit,
      Array.from({ length: n + 1 }, (_, i) => {
        const z = from + ((to - from) * i) / n,
          x = edge(z);
        return [s * x, kit.onTop(x, z), z] as Place;
      }),
    ),
  );
  const x = edge(to);
  seam(
    kit,
    Array.from({ length: n + 1 }, (_, i) => {
      const at = -x + (2 * x * i) / n;
      return [at, kit.onTop(Math.abs(at), to), to] as Place;
    }),
  );
}
/** The gap around a hatch or tailgate in the back wall. */
export function bootSeam(kit: DetailKit, x: number, low: number, high: number) {
  const z = kit.back - 0.002,
    r = 0.05;
  seam(kit, [
    [-x + r, high, z],
    [x - r, high, z],
    [x, high - r, z],
    [x, low + r, z],
    [x - r, low, z],
    [-x + r, low, z],
    [-x, low + r, z],
    [-x, high - r, z],
    [-x + r, high, z],
  ]);
}
/** Where the petrol goes in. */
export function fuelFlap(kit: DetailKit, y: number, z: number, r = 0.075) {
  seam(
    kit,
    Array.from({ length: 17 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2,
        py = y + Math.sin(a) * r,
        pz = z + Math.cos(a) * r;
      return [-kit.onSide(py, pz) - 0.001, py, pz] as Place;
    }),
    0.005,
  );
}
/** Strips along the side, one for each panel, so that a door takes its own along. `spans` are from and to along z. */
export function sideStrips(kit: DetailKit, y: number, height: number, spans: [number, number][], color = PLASTIC) {
  const into = color === CHROME ? kit.metal : kit.plain;
  kit.bothSides((s) => {
    for (const [from, to] of spans) {
      const z = (from + to) / 2,
        a = kit.onSide(y, from + 0.02),
        b = kit.onSide(y, to - 0.02);
      into.add(
        pebble(0.035, height, to - from - 0.03, 7),
        color,
        s * ((a + b) / 2 + 0.004),
        y,
        z,
        0,
        s * Math.atan2(b - a, to - from),
      );
    }
  });
}
/** Dark mesh behind an opening for air. */
export function airIntake(kit: DetailKit, w: number, h: number, y: number, z: number, x = 0, turn = 0) {
  kit.plain.add(pebble(w, h, 0.07, 6), 0x0b0c0e, x, y, z, 0, turn);
  const rows = Math.max(2, Math.round(h / 0.035)),
    c = Math.cos(turn),
    s = Math.sin(turn);
  for (let i = 1; i < rows; i++)
    kit.plain.add(
      new THREE.BoxGeometry(w * (turn ? 0.5 : 0.8), 0.008, 0.012),
      0x3a3d44,
      x + s * 0.036,
      y - h / 2 + (i * h) / rows,
      z + c * 0.036,
      0,
      turn,
    );
}
/** Two pipes in one: chrome outside, black inside. */
export function exhaust(kit: DetailKit, x: number, y: number, r = 0.035) {
  const pipe = new THREE.LatheGeometry(
    [
      [r * 0.8, -0.1],
      [r * 0.82, 0.06],
      [r, 0.075],
      [r * 1.05, 0.06],
      [r, -0.1],
    ].map(([a, b]) => new THREE.Vector2(a, b)),
    16,
  );
  kit.metal.add(pipe, CHROME, x, y, kit.back + 0.0, -Math.PI / 2);
  kit.plain.add(new THREE.CircleGeometry(r * 0.82, 14), 0x08080a, x, y, kit.back - 0.05, 0, Math.PI);
}
export function rearWiper(kit: DetailKit, y: number, z: number, lean: number) {
  kit.plain
    .add(new THREE.BoxGeometry(0.42, 0.014, 0.016), BLACK, 0.16, y + 0.03, z, lean, 0, 0.08)
    .add(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 10), BLACK, -0.03, y, z, Math.PI / 2);
}
/** A stripe on each side of the middle, over bonnet and boot. `spans` are from and to along z, one for each panel. */
export function topStripes(kit: DetailKit, x: number, width: number, spans: [number, number][], color = 0xf7f7f2) {
  for (const s of [-1, 1])
    for (const [from, to] of spans) {
      const n = 24,
        strip = new THREE.PlaneGeometry(width, 1, 4, n),
        at = strip.attributes.position;
      for (let i = 0; i < at.count; i++) {
        const z = from + (0.5 - at.getY(i)) * (to - from),
          px = s * x + at.getX(i);
        at.setXYZ(i, px, kit.onTop(Math.abs(px), z) + 0.007, z);
      }
      strip.computeVertexNormals();
      kit.plain.add(strip, color);
    }
}
/** Dark panes in the side of a van or a bus. The driver has a real window. */
export function sidePanes(kit: DetailKit, y: number, height: number, spans: [number, number][]) {
  kit.bothSides((s) => {
    for (const [from, to] of spans) {
      const z = (from + to) / 2,
        x = s * kit.onSide(y, z);
      kit.plain.add(pebble(0.03, height + 0.07, to - from + 0.07, 9), BLACK, x, y, z);
      kit.metal.add(pebble(0.036, height, to - from, 9), 0x20303c, x, y, z);
    }
  });
}
/** Two rails with bars between them on the roof. */
export function roofRack(kit: DetailKit, y: number, x: number, [from, to]: [number, number], color = CHROME) {
  const { metal } = kit,
    long = to - from,
    z = (from + to) / 2;
  kit.bothSides((s) => {
    metal.add(new THREE.CylinderGeometry(0.018, 0.018, long, 8), color, s * x, y + 0.09, z, Math.PI / 2);
    for (const f of [0.08, 0.5, 0.92]) metal.box(color, 0.03, 0.12, 0.03, s * x, y - 0.03, from + long * f);
  });
  for (let i = 0; i < 5; i++)
    metal.add(
      new THREE.CylinderGeometry(0.012, 0.012, x * 2, 6),
      color,
      0,
      y + 0.09,
      from + long * (0.08 + i * 0.21),
      0,
      0,
      Math.PI / 2,
    );
}
/** A beacon on the roof. It is one of the lamps, so it shines at night. */
export function beacon(kit: DetailKit, color: number, x: number, y: number, z: number, r = 0.09) {
  kit.metal.add(new THREE.CylinderGeometry(r * 1.15, r * 1.25, 0.05, 18), CHROME, x, y, z);
  headlamp(kit, new THREE.SphereGeometry(r, 18, 10).scale(1, 1.25, 1), 'plain', [x, y + r, z], 0, 0, color);
}

export interface Face {
  lamps: 'round' | 'square';
  /** Where the lamps are from the middle, and how far they look to the side. */
  at: number;
  turn?: number;
  /** Two next to each other on each side. */
  double?: boolean;
  grille: [width: number, height: number];
  bars?: number;
  bumper: number;
  tail: TailPicture;
  /** The back wall can be opened like a hatch: from and to in height. */
  hatch: [low: number, high: number];
}
/** Grille, lamps, bumpers, plates and seams that ordinary cars have in common. */
export function carFace(kit: DetailKit, f: Face) {
  const { plain, metal, front, back, noseHeight, sill, bothSides, numberPlate } = kit,
    y = noseHeight + 0.07,
    [w, h] = f.grille,
    bars = f.bars ?? 3,
    turn = f.turn ?? 0.3,
    chrome = f.bumper === CHROME;
  metal.add(pebble(w + 0.07, h + 0.06, 0.05, 6), CHROME, 0, y, front - 0.004);
  plain.add(pebble(w, h, 0.07, 6), 0x0b0c0e, 0, y, front - 0.002);
  for (let i = 0; i < bars; i++)
    metal.box(CHROME, w * 0.94, 0.012, 0.02, 0, y - h / 2 + ((i + 0.7) * h) / (bars + 0.6), front + 0.03);
  const r = Math.min(0.12, h * 0.55 + 0.02),
    lamp = (x: number, z: number) => {
      if (f.lamps === 'round') {
        metal.add(new THREE.TorusGeometry(r, 0.018, 8, 26), CHROME, x, y, z + 0.02, 0, Math.sign(x) * turn);
        const glass = new THREE.SphereGeometry(r, 22, 10, 0, 6.3, 0, 1.45).rotateX(Math.PI / 2).scale(1, 1, 0.45);
        headlamp(kit, glass, 'round', [x, y, z], Math.sign(x) * turn);
      } else {
        plain.add(pebble(r * 2.5, r * 1.9, 0.08, 6), BLACK, x, y, z, 0, Math.sign(x) * turn);
        headlamp(kit, pebble(r * 2.2, r * 1.6, 0.1, 5), 'square', [x, y, z + 0.01], Math.sign(x) * turn);
      }
    };
  bothSides((s) => {
    lamp(s * f.at, front - 0.03);
    if (f.double) lamp(s * (f.at - r * 2.25), front - 0.005);
    indicator(kit, pebble(0.15, 0.045, 0.05), [s * f.at, y - r - 0.045, front - 0.005], s * turn);
    const tail = { tall: [0.12, 0.26], round: [0.2, 0.2], slit: [0.34, 0.09], plain: [0.3, 0.12] }[f.tail],
      shape = pebble(tail[0], tail[1], 0.07, f.tail === 'round' ? 2 : 5);
    metal.add(pebble(tail[0] + 0.03, tail[1] + 0.03, 0.05, f.tail === 'round' ? 2 : 5), CHROME, s * f.at, y, back);
    tailLamp(kit, shape, f.tail, [s * f.at, y, back - 0.012]);
  });
  const by = sill + 0.13,
    half = kit.widthAt(front) * 1.86;
  (chrome ? metal : plain)
    .add(pebble(half, 0.13, 0.17, 6), f.bumper, 0, by, front + 0.02)
    .add(pebble(half, 0.13, 0.17, 6), f.bumper, 0, by, back - 0.02);
  bootSeam(kit, f.at - 0.13, f.hatch[0], f.hatch[1]);
  metal.add(pebble(0.26, 0.03, 0.03), CHROME, 0, f.hatch[1] - 0.05, back - 0.012);
  numberPlate(by, front + 0.115, 0);
  numberPlate(by, back - 0.115, Math.PI);
}
