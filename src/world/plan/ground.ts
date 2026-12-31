import { BLOCK_KINDS } from './blocks';
import { onRoad } from './cityRoads';
import { directionOf, inPond, KERB, shore } from './grid';
import { type GroundKind, land } from './island/land';
import { SEA } from './island/shape';
import { blockAt } from './map';
import { atHonkCity, freshWater, HONK_CITY } from './nature';
import type { Layout, Ramp } from './types';

export function rampHeight(r: Ramp, x: number, z: number): number {
  const [dx, dz] = directionOf(r.facing);
  const along = (x - r.x) * dx + (z - r.z) * dz + r.l / 2;
  const across = Math.abs((x - r.x) * dz - (z - r.z) * dx);
  return along < 0 || along > r.l || across > r.w / 2 ? 0 : (along / r.l) * r.h;
}

/** The island of Honk City alone: how high the ground is, and what it is made of. */
export function makeCityGround(layout: Layout) {
  const lake = layout.blocks.find((b) => b.kind === 'lake')!;
  return {
    height(x: number, z: number) {
      let h = onRoad(x, z) ? 0 : KERB;
      for (const r of layout.ramps) h = Math.max(h, rampHeight(r, x, z));
      return h;
    },
    surface(x: number, z: number): 'road' | 'grass' | 'water' {
      if (onRoad(x, z)) return 'road';
      if (shore(x, z) > 0 || inPond(x - lake.x, z - lake.z)) return 'water';
      const kind = blockAt(x, z);
      return kind && !BLOCK_KINDS[kind].green ? 'road' : 'grass';
    },
  };
}

/**
 * What the wheels feel, everywhere. `y` is where the wheel is now: under a bridge or on it, in a tunnel or on the hill
 * above. Without it the answer is the highest place to stand on.
 */
export function makeGround(layout: Layout) {
  const ground = groundOf(layout);
  return {
    ...ground,
    /**
     * What a plane has below it: hills also where a tunnel goes through, a bridge only for who is above it, and water with its
     * surface instead of its bed.
     */
    below(x: number, z: number, y: number) {
      const over = land.roads.overAt(x, z, 0.6);
      if (over?.over === 'bridge' && y > over.y - 0.7) return { y: over.y, water: false };
      // Far below every bridge, so that none of them counts
      const kind = ground.surface(x, z, -1e3),
        water = kind === 'water' || kind === 'ford',
        h = HONK_CITY && atHonkCity(x, z) ? ground.height(x, z, y) : land.open(x, z);
      return { y: water ? Math.max(h, freshWater(x, z) ?? SEA) : h, water };
    },
  };
}
function groundOf(layout: Layout) {
  if (!HONK_CITY)
    return {
      height: (x: number, z: number, y?: number): number => land.height(x, z, y),
      surface: (x: number, z: number, y?: number): GroundKind => land.surface(x, z, y),
      hilly: (_x: number, _z: number): boolean => true,
    };
  const city = makeCityGround(layout);
  /** On the way from the grid of the city to one of the bridges. */
  const leaving = (x: number, z: number) =>
    !onRoad(x, z) && (land.roads.near(x, z, 0.5) ?? land.roads.overAt(x, z, 0.5));
  return {
    height(x: number, z: number, y?: number): number {
      return atHonkCity(x, z) && !leaving(x, z) ? city.height(x, z) : land.height(x, z, y);
    },
    surface(x: number, z: number, y?: number): GroundKind {
      return atHonkCity(x, z) && !leaving(x, z) ? city.surface(x, z) : land.surface(x, z, y);
    },
    /** Honk City is flat apart from its ramps; out there slopes pull at the car. */
    hilly: (x: number, z: number) => !atHonkCity(x, z) || !!leaving(x, z),
  };
}
export type WorldGround = ReturnType<typeof makeGround>;
