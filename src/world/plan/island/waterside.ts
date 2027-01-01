import type { Point } from '../grid';
import { HONK_CITY } from '../nature';
import type { Prop, PropKind } from '../types';
import { land } from './land';

/** The bar at the river: its back to the road bridge, and in sight of the bridge of the railway. */
export const BAR = { x: 499, z: -542, yaw: Math.PI };
/** Where somebody sits and fishes in Lake Splosh, below Lake Road. North of it is the water. */
export const FISHING = { x: 96, z: -769.4 };
/** The sand in the south of Honk City where people lie in the sun. */
export const BEACH = { x: 84, z: 306 };

/** The pole at the far end of the lights, and the barrel beside the counter: from the middle of the bar. */
export const POLE = { x: BAR.x + 17, z: BAR.z + 0.2 };
export const BARREL = { x: BAR.x + 3.55, z: BAR.z - 1.2 };

/** Nothing grows here, so that one sees them from the road. */
export const atWaterside = (x: number, z: number) =>
  HONK_CITY && (Math.hypot(x - BAR.x - 8, z - BAR.z) < 19 || Math.hypot(x - FISHING.x, z - FISHING.z) < 11);

/** A rowing boat on land. `over` when it lies with its bottom up. */
export interface Boat extends Point {
  yaw: number;
  color: number;
  over?: boolean;
}
export const BOATS: readonly Boat[] = [
  // Pulled out of the lake, but only halfway
  { x: FISHING.x - 7, z: FISHING.z - 5.4, yaw: 0.35, color: 0x3f7fa8 },
  { x: BEACH.x - 9, z: BEACH.z + 0.6, yaw: 1.15, color: 0xd9574a, over: true },
];

/** The sand on the beaches of Honk City is at 0.02, and a thing stands 0.1 over its `y`. */
const SAND = 0.02 - 0.1;
/** What a car can knock over there. Added after everything else, because others go by the number of a thing. */
export function watersideProps(): Prop[] {
  if (!HONK_CITY) return [];
  const at =
    (place: Point, y?: number) =>
    ([kind, dx, dz, yaw]: [PropKind, number, number, number]): Prop => {
      const x = place.x + dx,
        z = place.z + dz;
      return { kind, x, z, yaw, y: y ?? land.open(x, z) };
    };
  return [
    ...(
      [
        // Two tables that look at the water. One chair is turned away: somebody has just left.
        ['table', 13.5, -2.6, 0],
        ['chair', 13.2, -4, 0.15],
        ['chair', 13.6, -1.2, 2.9],
        ['table', 15.2, 3, 0.4],
        ['chair', 14.1, 2.2, 1.2],
        ['chair', 16.9, 4.6, -2.3],
        ['crate', -4.3, 1.4, 0.2],
        ['crate', -4.5, 0.1, 0.1],
        ['lamp', 7.4, -2.6, Math.PI / 2],
      ] as [PropKind, number, number, number][]
    ).map(at(BAR)),
    ...(
      [
        ['angler', 0, -2.6, Math.PI],
        ['bucket', 1.3, -2, 0.4],
      ] as [PropKind, number, number, number][]
    ).map(at(FISHING)),
    ...(
      [
        ['parasol', -2.4, 0.4, 0.3],
        ['chair', -3.5, 0.2, 0.2],
        ['parasol', 4.1, 2.2, 1.1],
        ['chair', 5.4, 2.4, -0.3],
        ['chair', 3, 2.7, 0.35],
        ['bucket', 0.8, 2.8, 0],
      ] as [PropKind, number, number, number][]
    ).map(at(BEACH, SAND)),
  ];
}
