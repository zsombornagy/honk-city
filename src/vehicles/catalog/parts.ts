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
