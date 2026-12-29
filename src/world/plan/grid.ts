/**
 * The measures of Honk City: 6 × 6 blocks on a round-cornered island, wide roads between them.
 * Everything is in metres, x goes east and z goes south. No Three.js in this folder, so the plan can be tested.
 */
export const BLOCKS = 6;
/** From the middle of one road to the middle of the next. */
export const PITCH = 72;
export const ROAD_HALF = 7;
export const BLOCK_HALF = PITCH / 2 - ROAD_HALF;
export const CITY_HALF = (BLOCKS * PITCH) / 2;
export const ISLAND_HALF = 266;
export const ISLAND_CORNER = 80;
export const LAKE_RADIUS = 17;
export const KERB = 0.12;
/** Everybody drives on the right, this far from the middle of the road. */
export const LANE = 3.4;

export interface Point {
  x: number;
  z: number;
}
/** A place to stop, with an address. */
export interface Spot extends Point {
  label: string;
  /** Only where it is not clear by itself: on a bridge or in a tunnel. */
  y?: number;
  /** Direction of driving, for places on a road without a house. */
  yaw?: number;
}
/** A crossing, as the numbers of its two roads (0..BLOCKS). */
export type Crossing = [number, number];

/** 0 faces +z (south), 1 +x (east), 2 -z (north), 3 -x (west) */
export type Facing = 0 | 1 | 2 | 3;
export const directionOf = (facing: Facing) =>
  [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ][facing] as [number, number];

/** Position of road number i (0..BLOCKS), the same for both directions. */
export const roadAt = (i: number) => i * PITCH - CITY_HALF;

/** Distance to the shore: negative on land. */
export function shore(x: number, z: number): number {
  const qx = Math.abs(x) - (ISLAND_HALF - ISLAND_CORNER),
    qz = Math.abs(z) - (ISLAND_HALF - ISLAND_CORNER);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - ISLAND_CORNER;
}
