import { doorOffset } from './gardens';
import type { Point } from './grid';
import { land } from './island/land';
import { chance } from './island/noise';
import type { Country } from './island/towns';
import { HONK_CITY } from './nature';
import { planCountry } from './sights';
import type { Building, BuildingKind } from './types';

/** A way that people have worn into the grass, from a door straight to the road. */
export interface DoorPath {
  from: Point;
  to: Point;
  /** Metres from side to side: a shop has more visitors than a house, and a barn a tractor. */
  wide: number;
}

/** Where the door is, seen from the middle of the front, and how far its steps reach. Others have no door, or stand on pavement. */
const DOORS: Partial<Record<BuildingKind, (b: Building) => { along: number; steps: number; wide: number }>> = {
  house: (b) => ({ along: doorOffset(b), steps: 1.7, wide: 1.3 }),
  chalet: (b) => ({ along: -b.w * 0.28, steps: 0.2, wide: 1.3 }),
  shop: () => ({ along: 0, steps: 0.2, wide: 3 }),
  diner: (b) => {
    const n = Math.max(2, Math.round(b.w / 2.4));
    return { along: -b.w / 2 + ((Math.floor(n / 2) + 0.5) * b.w) / n, steps: 0.2, wide: 3 };
  },
  church: () => ({ along: 0, steps: 1.5, wide: 2.4 }),
  barn: () => ({ along: 0, steps: 0, wide: 2.6 }),
};
/** Nobody mows a longer way than this, in metres. */
const LONGEST = 22;

/** Undefined where no road is straight ahead, or where there is pavement already. */
export function doorPath(b: Building, squares: Country['squares']): DoorPath | undefined {
  const door = DOORS[b.kind]?.(b);
  if (!door || !HONK_CITY) return;
  if (squares.some((s) => Math.max(Math.abs(b.x - s.x), Math.abs(b.z - s.z)) < s.w / 2 + 6)) return;
  const yaw = (b.facing * Math.PI) / 2 + (b.yaw ?? 0),
    s = Math.sin(yaw),
    c = Math.cos(yaw),
    at = (out: number) => ({ x: b.x + c * door.along + s * out, z: b.z - s * door.along + c * out }),
    start = b.d / 2 + door.steps;
  for (let out = start; out < start + LONGEST; out += 0.25) {
    const p = at(out);
    if (!land.roads.near(p.x, p.z)) continue;
    // Right at the road there is nothing to walk on.
    if (out - start < 0.8) return;
    return { from: at(start), to: p, wide: door.wide * (0.9 + 0.25 * chance(Math.round(b.x), Math.round(b.z), 91)) };
  }
  return;
}

/** Half of the width at a part of the way, 0 at the door and 1 at the road: there it opens, because people come from both sides. */
export const halfAt = ({ wide }: DoorPath, part: number, metresLeft: number) =>
  (wide / 2) * (1 + 0.9 * Math.max(0, 1 - metresLeft / 2) ** 2) * (0.94 + 0.06 * Math.cos(part * 9));

let all: readonly DoorPath[] | undefined;
/** All of them on the island. */
export function doorPaths(): readonly DoorPath[] {
  if (!all) {
    const { buildings, squares } = planCountry();
    all = buildings.map((b) => doorPath(b, squares)).filter((p) => !!p);
  }
  return all;
}
