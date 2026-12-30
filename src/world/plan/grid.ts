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
/** Everything on the block of the lake keeps this far from its middle. */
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

/**
 * Points of land that reach out into the sea: where, how wide, and how far. They make an island of what would be a square with round
 * corners. None of them is near a bridge.
 */
export const HEADLANDS: readonly (Point & { reach: number; out: number })[] = [
  { x: 95, z: 262, reach: 92, out: 62 },
  { x: -150, z: 258, reach: 62, out: 26 },
  { x: 258, z: 215, reach: 66, out: 34 },
  { x: 262, z: 45, reach: 58, out: 24 },
  { x: -30, z: -262, reach: 72, out: 30 },
  { x: -262, z: -120, reach: 66, out: 30 },
  { x: -240, z: 235, reach: 50, out: 26 },
];
/** Here the bridges land, and the coast stays as straight as their roads were made for. */
const LANDINGS: readonly Point[] = [
  { x: 144, z: -266 },
  { x: 266, z: -144 },
  { x: -266, z: 144 },
];
/** Distance to the shore: negative on land. Exact close to the shore, and only about right far away from it. */
export function shore(x: number, z: number): number {
  const qx = Math.abs(x) - (ISLAND_HALF - ISLAND_CORNER),
    qz = Math.abs(z) - (ISLAND_HALF - ISLAND_CORNER),
    d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - ISLAND_CORNER;
  // In the middle of town and far out at sea it is all the same.
  if (d < -70 || d > 220) return d;
  // Small bays, never deeper than what already stands on the beach
  let out = 4.5 + 3.5 * Math.sin(x * 0.043 + 1) * Math.sin(z * 0.039 + 2) + 2 * Math.sin((x - z) * 0.085);
  for (const h of HEADLANDS) out += h.out * Math.exp(-((x - h.x) ** 2 + (z - h.z) ** 2) / h.reach ** 2);
  for (const l of LANDINGS) out *= 1 - Math.exp(-((x - l.x) ** 2 + (z - l.z) ** 2) / 50 ** 2);
  return d - out;
}
/** The place on a ray from the middle of town that is so many metres from the shore. */
export function shoreAt(angle: number, off = 0): Point {
  const dx = Math.sin(angle),
    dz = Math.cos(angle);
  let land = 190,
    sea = 480;
  for (let i = 0; i < 22; i++) {
    const r = (land + sea) / 2;
    if (shore(dx * r, dz * r) < off) land = r;
    else sea = r;
  }
  return { x: dx * land, z: dz * land };
}
const ROUND = 540;
/** Once around the island, so many metres from the shore: a coast to draw. */
export const shoreLine = (off = 0): Point[] =>
  Array.from({ length: ROUND }, (_, i) => shoreAt((i / ROUND) * Math.PI * 2, off));
/** Where the meadow ends and the beach begins: narrow and wide by turns, not along a ruler. */
export const meadowLine = (): Point[] =>
  Array.from({ length: ROUND }, (_, i) => {
    const a = (i / ROUND) * Math.PI * 2;
    return shoreAt(
      a,
      -17 - 6 * Math.sin(a * 9 + 1) - 3.5 * Math.sin(a * 23) - 1.2 * Math.sin(a * 61 + 2) - 0.7 * Math.sin(a * 97),
    );
  });

/** The edge of the pond in town, seen from its middle: a bit longer than wide, and nowhere quite round. */
export const pondEdge = (angle: number) =>
  LAKE_RADIUS *
  (0.84 + 0.1 * Math.sin(2 * angle + 0.7) + 0.045 * Math.sin(3 * angle + 2) + 0.015 * Math.sin(7 * angle));
export const inPond = (dx: number, dz: number) => Math.hypot(dx, dz) < pondEdge(Math.atan2(dx, dz));
export const pondLine = (more = 0): Point[] =>
  Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2,
      r = pondEdge(a) + more;
    return { x: Math.sin(a) * r, z: Math.cos(a) * r };
  });
