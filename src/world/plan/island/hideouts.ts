import { onRoad } from '../cityRoads';
import { directionOf, KERB, type Point } from '../grid';
import { HONK_CITY } from '../nature';
import type { Building } from '../types';
import { land } from './land';

/** What can be found out there without anybody saying so. The ids are in the saves: never change one. */
export type Discovery = 'cat' | 'bigCat' | 'train' | 'bricks' | 'cubes' | 'gem' | 'wall' | 'broom' | 'owl';

/** Where the big things are hidden. Nothing grows within `free` metres of their middle. */
export const HIDEOUTS = {
  /** East of Tootopolis, in sight of the last street. */
  train: { x: 1240, z: -10, free: 44 },
  /** South of Tootopolis. */
  bricks: { x: 800, z: 232, free: 27 },
  /** Between Cabbage Corner and the forest. */
  cubes: { x: -420, z: -450, free: 24 },
  /** Outside of the wall of Old Crumbleton. `yaw` is where the front looks: to the road at the south gate. */
  yard: { x: 1029, z: -647, free: 15, yaw: Math.atan2(-96, 52) },
  /** The top of Sheep Hill. */
  bigCat: { x: -100, z: -652, free: 11 },
} as const;
/** Half of the walled yard, and of the part of its front that only looks like a wall. */
export const YARD = { half: 8, door: 2.9, height: 3.2 };

export const inHideout = (x: number, z: number) =>
  HONK_CITY && Object.values(HIDEOUTS).some((h) => Math.hypot(h.x - x, h.z - z) < h.free);

/** From the middle of the yard: metres to its right, and metres to the front. */
export function fromYard(x: number, z: number): [aside: number, front: number] {
  const { x: mx, z: mz, yaw } = HIDEOUTS.yard,
    c = Math.cos(yaw),
    s = Math.sin(yaw),
    dx = x - mx,
    dz = z - mz;
  return [dx * c - dz * s, dx * s + dz * c];
}
export const inYard = (x: number, z: number) => HONK_CITY && fromYard(x, z).every((v) => Math.abs(v) < YARD.half);

/** A cat and the way it looks. */
export interface CatPlace extends Point {
  y: number;
  yaw: number;
}
/** Beside the front door, where the sun is. Undefined where the street begins at the door. */
function byTheDoor(b: Building, side: 1 | -1): CatPlace | undefined {
  const [fx, fz] = directionOf(b.facing),
    angle = Math.atan2(fx, fz) + (b.yaw ?? 0),
    along = b.w * 0.36 * side;
  // In front of the bushes, or close to the wall in a narrow lane
  for (const out of [2.4, 0.8]) {
    const x = b.x + Math.sin(angle) * (b.d / 2 + out) + Math.cos(angle) * along,
      z = b.z + Math.cos(angle) * (b.d / 2 + out) - Math.sin(angle) * along;
    if (onRoad(x, z) || land.roads.near(x, z, 0.5)) continue;
    return { x, z, y: b.y === undefined ? KERB + 0.08 : land.height(x, z), yaw: angle + side * 0.4 };
  }
}
/** Every so many houses there is a cat, in Honk City and in the country around it. */
export function catPlaces(city: readonly Building[], country: readonly Building[]): CatPlace[] {
  const pick = (all: readonly Building[], kinds: Building['kind'][], every: number) =>
    all
      .filter((b) => kinds.includes(b.kind))
      .filter((_, i) => i % every === 2)
      .flatMap((b, i) => byTheDoor(b, i % 2 ? 1 : -1) ?? []);
  return [
    ...pick(city, ['house'], 5),
    ...pick(city, ['shop'], 9),
    ...pick(country, ['house'], HONK_CITY ? 9 : 30),
    ...pick(country, ['timber'], 36),
    ...pick(country, ['chalet'], 5),
  ];
}
