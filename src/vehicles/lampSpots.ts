import type * as THREE from 'three';
import { carParts } from './carParts';
import type { CarSpec } from './catalog';
import { shapeName } from './stretch';

/** Where the lamps of a car are: `side` metres left and right of the middle, height, and how far in front. */
export interface LampSpot {
  side: number;
  y: number;
  z: number;
}
const known = new Map<string, { head: LampSpot; tail: LampSpot }>();

/** The middle of all lamps at one end of the car. */
function middle(g: THREE.BufferGeometry, end: 1 | -1, half: number): LampSpot {
  const { position, color } = g.attributes,
    corners = g.index?.count ?? position.count,
    sum = { side: 0, y: 0, z: 0 };
  let n = 0;
  // Triangle by triangle, so a corner that many of them share counts as often.
  for (let k = 0; k < corners; k++) {
    const i = g.index ? g.index.getX(k) : k;
    // Not the orange ones, and not those on the roof
    const orange = end > 0 && color && color.getZ(i) < 0.4;
    if (position.getZ(i) * end < half * 0.55 || orange || Math.abs(position.getX(i)) < 0.2) continue;
    sum.side += Math.abs(position.getX(i));
    sum.y += position.getY(i);
    sum.z += position.getZ(i);
    n++;
  }
  return n ? { side: sum.side / n, y: sum.y / n, z: sum.z / n } : { side: half * 0.35, y: 0.7, z: half * end };
}
export function lampSpots(spec: CarSpec) {
  let spots = known.get(shapeName(spec));
  if (!spots) {
    const { lamps, brakes } = carParts(spec),
      half = spec.length / 2;
    spots = { head: middle(lamps, 1, half), tail: middle(brakes, -1, half) };
    known.set(shapeName(spec), spots);
  }
  return spots;
}
