import type * as THREE from 'three';
import { clamp } from '../core/math';
import type { CarSpec } from './catalog';

/** The part of a car that is drawn out like dough, along z. What is in front of it goes to the front as a whole, and what is behind it to the back. */
export interface Dough {
  from: number;
  to: number;
}
/** No more than this is drawn out, in metres. */
const MOST = 1;
/** The car before somebody has made a limousine of it. */
export const plainOf = (spec: CarSpec): CarSpec =>
  spec.stretch ? { ...spec, length: spec.length - spec.stretch, stretch: 0 } : spec;
/** Where a place along the car is when that is `more` metres longer. */
export const stretchedZ = (z: number, more = 0, { from, to }: Dough = { from: -0.5, to: 0.5 }) =>
  z + (clamp(((z - from) / (to - from)) * 2 - 1, -1, 1) * more) / 2;
/**
 * What gets long: the doors behind the driver, who sees as much of the road as before. It ends at the wheel arches, or the wheels would stand beside them. `eye` is where the
 * driver looks from, `axle` how far both axles are from the middle, and `arch` the size of an arch.
 */
export function doughOf(eye: number, axle: number, arch: number): Dough {
  const room = axle - arch - 0.01,
    to = Math.min(eye - 0.05, room);
  return { from: Math.max(-room, to - MOST), to };
}
/** The same shape for a longer car. */
export function longer(shape: THREE.BufferGeometry, more: number, dough: Dough): THREE.BufferGeometry {
  return along(shape, (z) => stretchedZ(z, more, dough));
}
/** So long is what moves as a whole: a door handle must not get longer than an arm. */
const SMALL = 0.3;
/** The same for a shape of many things, such as handles, lamps and strips. Small ones only move. */
export function longerThings(things: THREE.BufferGeometry, more: number, dough: Dough): THREE.BufferGeometry {
  const long = longer(things, more, dough),
    old = things.attributes.position,
    at = long.attributes.position;
  for (const corners of thingsIn(things)) {
    let back = Infinity,
      front = -Infinity;
    for (const i of corners) {
      back = Math.min(back, old.getZ(i));
      front = Math.max(front, old.getZ(i));
    }
    if (front - back > SMALL) continue;
    const middle = (back + front) / 2,
      move = stretchedZ(middle, more, dough) - middle;
    for (const i of corners) at.setZ(i, old.getZ(i) + move);
  }
  long.computeBoundingSphere();
  return long;
}
/** The corners of each thing in a shape: what hangs together, also over an edge where two corners lie in the same place. */
export function thingsIn({ attributes: { position: at }, index }: THREE.BufferGeometry): number[][] {
  const next = Array.from({ length: at.count }, (_, i) => i),
    places = new Map<string, number>(),
    first = (i: number) => {
      while (next[i] !== i) i = next[i] = next[next[i]];
      return i;
    };
  for (let i = 0; i < at.count; i++) {
    const place = `${at.getX(i).toFixed(4)} ${at.getY(i).toFixed(4)} ${at.getZ(i).toFixed(4)}`,
      other = places.get(place);
    if (other === undefined) places.set(place, i);
    else next[first(i)] = first(other);
  }
  for (let i = 0, n = index?.count ?? at.count; i < n; i += 3) {
    const [a, b, c] = [i, i + 1, i + 2].map((k) => first(index ? index.getX(k) : k));
    next[b] = a;
    next[first(c)] = first(a);
  }
  const things = new Map<number, number[]>();
  for (let i = 0; i < at.count; i++) {
    const one = first(i);
    if (!things.has(one)) things.set(one, []);
    things.get(one)!.push(i);
  }
  return [...things.values()];
}
/** Things in a longer car, such as seats: those in front of `middle` go to the front and the others to the back, and none of them gets long. */
export function apart(things: THREE.BufferGeometry, more: number, middle: number): THREE.BufferGeometry {
  return along(things, (z) => z + (z > middle ? more : -more) / 2);
}
function along(shape: THREE.BufferGeometry, to: (z: number) => number) {
  const long = shape.clone(),
    at = long.attributes.position;
  for (let i = 0; i < at.count; i++) at.setZ(i, to(at.getZ(i)));
  long.computeBoundingSphere();
  return long;
}
/** Cars with the same shape have the same name here: bigger tyres need bigger arches, and a limousine is longer. */
export const shapeName = ({ id, wheelRadius, stretch = 0 }: CarSpec) =>
  `${id} ${wheelRadius.toFixed(3)} ${stretch.toFixed(2)}`;
