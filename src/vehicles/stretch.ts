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
