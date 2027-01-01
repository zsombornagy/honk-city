import { land, PLACES, type Point } from '../world/plan';

/** Balloons for whoever has a paint gun and nobody to shoot at. */
export const BALLOON_RADIUS = 5.5,
  BALLOON_COINS = 2;
/** Seconds until a new one rises where one was hit. */
export const NEW_BALLOON = 45;
export interface Balloon extends Point {
  y: number;
  color: number;
}
const COLORS = [0xff5a5a, 0xffc93c, 0x4fc3f7, 0x7ed957, 0xc77dff, 0xff8ad8];
const HIGH = [70, 105, 140];

/** Two near each place of the island, and some over Honk City: wherever somebody flies, there is one in sight. */
export function balloons(): Balloon[] {
  const near = PLACES.flatMap(({ x, z }) => [
      { x: x + 60, z: z - 40 },
      { x: x - 90, z: z + 75 },
    ]),
    town = Array.from({ length: 6 }, (_, i) => ({
      x: Math.sin((i / 6) * 6.283) * 150,
      z: Math.cos((i / 6) * 6.283) * 150,
    }));
  return [...town, ...near].map(({ x, z }, i) => ({
    x,
    z,
    y: Math.max(land.open(x, z), 0) + HIGH[i % HIGH.length],
    color: COLORS[i % COLORS.length],
  }));
}
