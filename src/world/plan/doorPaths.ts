import { doorOffset } from './gardens';
import { CITY_HALF, type Point, ROAD_HALF, roadAt } from './grid';
import { nearestOn } from './island/curve';
import { land } from './island/land';
import { chance } from './island/noise';
import { townAt } from './island/shape';
import type { Country } from './island/towns';
import { BEACH, FISHING } from './island/waterside';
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
const DOORS: Partial<
  Record<BuildingKind, (b: Building) => { along: number; steps: number; wide: number; longest?: number }>
> = {
  house: (b) => ({ along: doorOffset(b), steps: 1.7, wide: 1.3 }),
  chalet: (b) => ({ along: -b.w * 0.28, steps: 0.2, wide: 1.3 }),
  shop: () => ({ along: 0, steps: 0.2, wide: 3 }),
  diner: (b) => {
    const n = Math.max(2, Math.round(b.w / 2.4));
    return { along: -b.w / 2 + ((Math.floor(n / 2) + 0.5) * b.w) / n, steps: 0.2, wide: 3 };
  },
  church: () => ({ along: 0, steps: 1.5, wide: 2.4 }),
  // Off the road on purpose, and worth the walk
  bar: () => ({ along: 0, steps: 0.3, wide: 1.8, longest: 40 }),
  barn: () => ({ along: 0, steps: 0, wide: 2.6 }),
};
/** Directions in which a way may leave the house, when something stands straight ahead. */
const SLANTS = [0, 0.3, -0.3, 0.55, -0.55];
/** Nobody mows a longer way than this, in metres. */
const LONGEST = 22;

/** Undefined where no road is ahead, or where there is pavement already: in the two towns. */
export function doorPath(b: Building, { squares, props }: Pick<Country, 'squares' | 'props'>): DoorPath | undefined {
  const door = DOORS[b.kind]?.(b);
  if (!door || !HONK_CITY || ['oldTown', 'newCity'].includes(townAt(b.x, b.z)?.id ?? '')) return;
  if (squares.some((s) => Math.max(Math.abs(b.x - s.x), Math.abs(b.z - s.z)) < s.w / 2 + 6)) return;
  const yaw = (b.facing * Math.PI) / 2 + (b.yaw ?? 0),
    s = Math.sin(yaw),
    c = Math.cos(yaw),
    wide = door.wide * (0.9 + 0.25 * chance(Math.round(b.x), Math.round(b.z), 91)),
    start = b.d / 2 + door.steps,
    from = { x: b.x + c * door.along + s * start, z: b.z - s * door.along + c * start };
  for (const slant of SLANTS) {
    const to = roadAhead(from, yaw + slant, door.longest);
    if (!to) continue;
    // Nobody walks through a lamp post.
    if (props.some((p) => nearestOn(from.x, from.z, to.x, to.z, p.x, p.z).d < wide / 2 + 0.25)) continue;
    return { from, to, wide };
  }
  return;
}
function roadAhead({ x, z }: Point, yaw: number, longest = LONGEST): Point | undefined {
  for (let out = 0; out < longest; out += 0.25) {
    const p = { x: x + Math.sin(yaw) * out, z: z + Math.cos(yaw) * out };
    // Right at the road there is nothing to walk on.
    if (land.roads.near(p.x, p.z)) return out < 0.8 ? undefined : p;
  }
  return;
}

/**
 * Whether the grass keeps away from this corner of the map of the meadow. Its corners are 4 m apart, so a way may lie between two rows of them:
 * both have to be free of grass, or it would grow in the gravel.
 */
export const trodden = (paths: readonly DoorPath[], x: number, z: number) =>
  paths.some(({ from, to, wide }) => nearestOn(from.x, from.z, to.x, to.z, x, z).d < wide / 2 + 2.9);

/** Half of the width at a part of the way, 0 at the door and 1 at the road: there it opens, because people come from both sides. */
export const halfAt = ({ wide }: DoorPath, part: number, metresLeft: number) =>
  (wide / 2) * (1 + 0.9 * Math.max(0, 1 - metresLeft / 2) ** 2) * (0.94 + 0.06 * Math.cos(part * 9));

/** Ways to the water that begin at no door. `flat` is the height of the ground where that is the one of Honk City. */
export function waterWays(): { path: DoorPath; flat?: number }[] {
  if (!HONK_CITY) return [];
  const bank = roadAhead(FISHING, 0.12, 40);
  return [
    ...(bank ? [{ path: { from: { x: FISHING.x, z: FISHING.z }, to: bank, wide: 0.9 } }] : []),
    {
      path: {
        from: { x: BEACH.x - 2, z: BEACH.z - 3.4 },
        to: { x: roadAt(4) + 1, z: CITY_HALF + ROAD_HALF },
        wide: 1.5,
      },
      flat: 0.06,
    },
  ];
}

let all: readonly DoorPath[] | undefined;
/** All of them on the island. */
export function doorPaths(): readonly DoorPath[] {
  if (!all) {
    const country = planCountry();
    all = [
      ...country.buildings.map((b) => doorPath(b, country)).filter((p) => !!p),
      ...waterWays().flatMap(({ path, flat }) => (flat === undefined ? [path] : [])),
    ];
  }
  return all;
}
