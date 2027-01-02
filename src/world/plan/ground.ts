import { lerp } from '../../core/math';
import { FINE, iceAt, type Weather } from '../../core/weather';
import { BLOCK_KINDS } from './blocks';
import { onRoad } from './cityRoads';
import { directionOf, KERB, pondEdge, shore } from './grid';
import { type GroundKind, land } from './island/land';
import { smoothstep } from './island/noise';
import { DEEPEST, GRAVEL, SEA, seaDepth } from './island/shape';
import { blockAt } from './map';
import { atHonkCity, freshWater, HONK_CITY } from './nature';
import type { Layout, Ramp } from './types';

export function rampHeight(r: Ramp, x: number, z: number): number {
  const [dx, dz] = directionOf(r.facing);
  const along = (x - r.x) * dx + (z - r.z) * dz + r.l / 2;
  const across = Math.abs((x - r.x) * dz - (z - r.z) * dx);
  return along < 0 || along > r.l || across > r.w / 2 ? 0 : (along / r.l) * r.h;
}

/** On the last metres of the beach the ground goes down to the water. */
const WET = -1.5,
  /** The wet sand is drawn flat at this height, up to so many metres from the shore (`City.terrain`). Wheels must not sink into it. */
  WET_SAND = { y: -0.55, out: 5 },
  POND = KERB + 0.12;
/** The ground beyond the beach: down to the wet sand, from its edge to firm gravel under the water, and then bit by bit deeper. */
function seabed(x: number, z: number, out: number): number {
  if (out < WET_SAND.out) return lerp(KERB, WET_SAND.y, smoothstep(WET, WET_SAND.out - 1, out));
  return lerp(WET_SAND.y, SEA - seaDepth(x, z), smoothstep(WET_SAND.out, WET_SAND.out + 6, out));
}

/** The island of Honk City alone: how high the ground is, and what it is made of. */
export function makeCityGround(layout: Layout) {
  const lake = layout.blocks.find((b) => b.kind === 'lake')!,
    /** Metres from the edge of the pond in the park: positive in its water. */
    intoPond = (x: number, z: number) => {
      const [dx, dz] = [x - lake.x, z - lake.z];
      return pondEdge(Math.atan2(dx, dz)) - Math.hypot(dx, dz);
    };
  return {
    /** Height of the water, where there is any: in the pond of the park and in the sea. */
    waterLevel(x: number, z: number): number | undefined {
      if (intoPond(x, z) > 0) return POND;
      return shore(x, z) > 0 ? SEA : undefined;
    },
    height(x: number, z: number) {
      let h = onRoad(x, z) ? 0 : KERB;
      const out = shore(x, z),
        pond = intoPond(x, z);
      if (out > WET) h = seabed(x, z, out);
      // No step at the edge, or a car would hang there
      else if (pond > 0) h = lerp(KERB, POND - GRAVEL, smoothstep(0, 3, pond));
      for (const r of layout.ramps) {
        const up = rampHeight(r, x, z);
        // Beside a ramp this is 0, and that is higher than the ground under the water.
        if (up > 0) h = Math.max(h, up);
      }
      return h;
    },
    surface(x: number, z: number): 'road' | 'grass' | 'water' | 'ford' {
      if (onRoad(x, z)) return 'road';
      const out = shore(x, z);
      if (out > WET_SAND.out && seaDepth(x, z) >= DEEPEST) return 'water';
      // Beside the low end of a bridge it is deep, because no car fits below the deck. But nobody swims on the sand before that.
      if (out > WET_SAND.out) return seabed(x, z, out) < SEA - 0.3 && land.lowBridge(x, z, SEA) ? 'water' : 'ford';
      if (intoPond(x, z) > 0) return 'ford';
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
  const ground = groundOf(layout),
    /** What lies on the roads. The game changes it as time goes by. */
    weather: { now: Weather } = { now: FINE };
  return {
    ...ground,
    weather,
    /** Water and ice on the road here. In a tunnel it is always dry, and a meadow does not freeze over. */
    slippery(x: number, z: number, y = 0): { wet: number; ice: number } | undefined {
      const { now } = weather;
      if (!now.wet && !now.ice && !now.iceUp) return undefined;
      const over = HONK_CITY && atHonkCity(x, z) ? undefined : land.roads.overAt(x, z);
      if (over?.over === 'tunnel' && Math.abs(over.y - y) < 5) return undefined;
      const ice = iceAt(now, y),
        kind = ice && ground.surface(x, z, y);
      return { wet: now.wet, ice: kind === 'road' || kind === 'dirt' ? ice : 0 };
    },
    /** How deep the water is for somebody who stands on the ground here. 0 where it is dry. */
    depth(x: number, z: number, y?: number): number {
      const kind = ground.surface(x, z, y);
      return kind === 'ford' || kind === 'water' ? Math.max(0, ground.waterLevel(x, z) - ground.height(x, z, y)) : 0;
    },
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
      return { y: water ? Math.max(h, ground.waterLevel(x, z)) : h, water };
    },
  };
}
function groundOf(layout: Layout) {
  if (!HONK_CITY)
    return {
      waterLevel: (x: number, z: number): number => freshWater(x, z) ?? SEA,
      height: (x: number, z: number, y?: number): number => land.height(x, z, y),
      surface: (x: number, z: number, y?: number): GroundKind => land.surface(x, z, y),
      hilly: (_x: number, _z: number): boolean => true,
    };
  const city = makeCityGround(layout);
  /** On the way from the grid of the city to one of the bridges. */
  const leaving = (x: number, z: number) =>
    !onRoad(x, z) && (land.roads.near(x, z, 0.5) ?? land.roads.overAt(x, z, 0.5));
  return {
    /** Height of the water here: of a lake, a river or a pond, and everywhere else of the sea. */
    waterLevel(x: number, z: number): number {
      return (atHonkCity(x, z) ? city.waterLevel(x, z) : freshWater(x, z)) ?? SEA;
    },
    height(x: number, z: number, y?: number): number {
      return atHonkCity(x, z) && !leaving(x, z) ? city.height(x, z) : land.height(x, z, y);
    },
    surface(x: number, z: number, y?: number): GroundKind {
      return atHonkCity(x, z) && !leaving(x, z) ? city.surface(x, z) : land.surface(x, z, y);
    },
    /** Honk City is flat apart from its ramps; out there slopes pull at the car. */
    hilly: (x: number, z: number) => !atHonkCity(x, z) || !!leaving(x, z) || shore(x, z) > WET,
  };
}
export type WorldGround = ReturnType<typeof makeGround>;
