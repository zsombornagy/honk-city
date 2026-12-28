import { BLOCK_KINDS } from './blocks';
import { KERB, LAKE_RADIUS, directionOf, shore } from './grid';
import { blockAt } from './map';
import { onRoad } from './roads';
import type { Layout, Ramp } from './types';

export function rampHeight(r: Ramp, x: number, z: number): number {
  const [dx, dz] = directionOf(r.facing);
  const along = (x - r.x) * dx + (z - r.z) * dz + r.l / 2;
  const across = Math.abs((x - r.x) * dz - (z - r.z) * dx);
  return along < 0 || along > r.l || across > r.w / 2 ? 0 : (along / r.l) * r.h;
}

/** What the wheels feel: how high the ground is, and what it is made of. */
export function makeGround(layout: Layout) {
  const lake = layout.blocks.find((b) => b.kind === 'lake')!;
  return {
    height(x: number, z: number) {
      let h = onRoad(x, z) ? 0 : KERB;
      for (const r of layout.ramps) h = Math.max(h, rampHeight(r, x, z));
      return h;
    },
    surface(x: number, z: number): 'road' | 'grass' | 'water' {
      if (onRoad(x, z)) return 'road';
      if (shore(x, z) > 0 || Math.hypot(x - lake.x, z - lake.z) < LAKE_RADIUS) return 'water';
      const kind = blockAt(x, z);
      return kind && !BLOCK_KINDS[kind].green ? 'road' : 'grass';
    },
  };
}

