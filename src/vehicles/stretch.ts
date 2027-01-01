import type * as THREE from 'three';
import { clamp } from '../core/math';
import type { CarSpec } from './catalog';

/** So far from the middle of the car, in metres, everything is pushed outwards as a whole. What is nearer is drawn out like dough. */
const DOUGH = 0.5;
/** The car before somebody has made a limousine of it. */
export const plainOf = (spec: CarSpec): CarSpec =>
  spec.stretch ? { ...spec, length: spec.length - spec.stretch, stretch: 0 } : spec;
/**
 * Where a place along the car is when that is `more` metres longer: the front goes to the front, the back to the back, and only what is around `dough` gets long. That is
 * behind the driver, who sees as much of the road as before.
 */
export const stretchedZ = (z: number, more = 0, dough = 0) => z + (clamp((z - dough) / DOUGH, -1, 1) * more) / 2;
/** The place that gets long, for a driver whose eyes are here. */
export const doughBehind = (eye: number) => eye - DOUGH - 0.05;
/** The same shape for a longer car. */
export function longer(shape: THREE.BufferGeometry, more: number, dough: number): THREE.BufferGeometry {
  const long = shape.clone(),
    at = long.attributes.position;
  for (let i = 0; i < at.count; i++) at.setZ(i, stretchedZ(at.getZ(i), more, dough));
  long.computeBoundingSphere();
  return long;
}
/** Cars with the same shape have the same name here: bigger tyres need bigger arches, and a limousine is longer. */
export const shapeName = ({ id, wheelRadius, stretch = 0 }: CarSpec) =>
  `${id} ${wheelRadius.toFixed(3)} ${stretch.toFixed(2)}`;
