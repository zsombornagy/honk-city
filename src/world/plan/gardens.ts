import { makeRng } from '../../core/math';
import { directionOf } from './grid';
import type { Layout } from './types';

export interface Bush {
  x: number;
  z: number;
  size: number;
  /** Some carry flowers. */
  flowers: boolean;
}
/** Stones in the grass from a front door to the pavement. */
export interface Path {
  x: number;
  z: number;
  w: number;
  d: number;
}
export interface Gardens {
  bushes: Bush[];
  paths: Path[];
}
/** Half of the lawn inside the pavement of a block. */
export const LAWN_HALF = 25.5;
/** The middle of a bush is never further from a wall than this. It is no obstacle: it bends away from a car. */
export const BUSH_REACH = 0.45;

/** Which side of the middle the door of a house is on. The house and its garden have to agree. */
export const doorOffset = (b: { x: number; z: number; w: number }) =>
  (makeRng(Math.round(b.x * 31 + b.z * 17))() < 0.5 ? -1 : 1) * b.w * 0.1;

/** What grows around the houses. It comes from a dice of its own, so it never changes the rest of the city. */
export function planGardens(layout: Layout): Gardens {
  const rng = makeRng(2024),
    bushes: Bush[] = [],
    paths: Path[] = [];
  for (const b of layout.buildings) {
    if (b.kind !== 'house') continue;
    const [fx, fz] = directionOf(b.facing),
      block = layout.blocks.find((o) => Math.abs(o.x - b.x) < 29 && Math.abs(o.z - b.z) < 29)!;
    if (block.kind !== 'houses') continue;
    // Along the front (to the right, seen from the street) and away from it
    const place = (along: number, out: number) => ({
      x: b.x + fz * along + fx * out,
      z: b.z - fx * along + fz * out,
    });
    const door = doorOffset(b),
      edge = LAWN_HALF - Math.abs((b.x - block.x) * fx + (b.z - block.z) * fz),
      length = edge - b.d / 2 - 1.8,
      middle = place(door, b.d / 2 + 1.8 + length / 2);
    if (length > 0.3) paths.push({ ...middle, w: fx ? length : 1.5, d: fx ? 1.5 : length });
    for (let along = -b.w / 2 + 0.5; along < b.w / 2 - 0.3; along += 0.85 + rng() * 0.5) {
      if (Math.abs(along - door) < 1.75 || rng() < 0.25) continue;
      bushes.push({ ...place(along, b.d / 2 + 0.42), size: 0.36 + rng() * 0.16, flowers: rng() < 0.4 });
    }
    for (const side of [-1, 1])
      for (let out = -b.d / 2 + 0.6; out < b.d / 2 - 0.4; out += 0.9 + rng() * 1.4)
        if (rng() < 0.55)
          bushes.push({ ...place(side * (b.w / 2 + 0.44), out), size: 0.34 + rng() * 0.2, flowers: rng() < 0.2 });
  }
  return { bushes, paths };
}
