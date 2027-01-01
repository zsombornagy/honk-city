import { clamp, lerp } from '../../../core/math';
import { Chart, type Edges } from '../chart';
import { nearestOn, through } from '../island/curve';
import { rough, smoothstep } from '../island/noise';
import { GRAVEL, SHALLOWS } from '../island/shape';
import type { Nature } from '../nature';
import type { PlaceMap } from './format';
import { edgesOf, inAnyOf, toEdge } from './shapes';

const SEA = -0.9,
  /** Under water the ground goes down to here. */
  DEEP = -13;
/** The lowest place of the map lies this high above the sea. */
const BASE = 4;
/** Sea around the land. A multiple of 16, because the foam at the coast is painted in squares of that size. */
const AROUND = 208;
/** Side of the squares in which pieces of a river are looked up, and how far its banks reach. */
const CELL = 64,
  BANK = 34;

export interface Water {
  /** Metres to the edge of the water: negative in it. */
  off: number;
  level: number;
  /** A river, and no pond. */
  flows?: boolean;
}
export interface RiverBed {
  wide: number;
  points: { x: number; z: number; level: number }[];
}
export interface PlaceNature extends Nature {
  /** The river or pond near a point. */
  water(x: number, z: number): Water | undefined;
  rivers: RiverBed[];
  ponds: { shape: PlaceMap['ponds'][number]; level: number }[];
}

/**
 * The land of a real place: heights from the file, with rivers and ponds cut into them. The place becomes an island. That
 * way it ends at a beach and not at a wall, and the sea of Honk City fits around it.
 */
export function placeNature(map: PlaceMap): PlaceNature {
  const { land, heights } = map,
    up = (v: number) => Math.ceil((Math.abs(v) + AROUND) / 16) * 16,
    WORLD: Edges = { west: -up(land.west), east: up(land.east), north: -up(land.north), south: up(land.south) };

  const coast = (x: number, z: number) => {
    // A rectangle with round corners, and small bays
    const r = 60,
      dx = Math.abs(x - (land.west + land.east) / 2) - (land.east - land.west) / 2 + r,
      dz = Math.abs(z - (land.north + land.south) / 2) - (land.south - land.north) / 2 + r,
      out = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - r;
    return -out - 12 + rough(x / 90, z / 90, 2, 71) * 13;
  };

  const rows = heights.values.length / heights.columns,
    value = (i: number, j: number) =>
      heights.values[clamp(j, 0, rows - 1) * heights.columns + clamp(i, 0, heights.columns - 1)] / 10;
  /** Weights of four neighbours: a soft curve without corners between the measured points. */
  const soft = (t: number) => [
    (1 - t) ** 3 / 6,
    (3 * t ** 3 - 6 * t * t + 4) / 6,
    (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6,
    t ** 3 / 6,
  ];
  const measured = (x: number, z: number) => {
    const u = (x - land.west) / heights.cell,
      v = (z - land.north) / heights.cell,
      i = Math.floor(u),
      j = Math.floor(v),
      a = soft(u - i),
      b = soft(v - j);
    let sum = 0;
    for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) sum += value(i + p - 1, j + q - 1) * a[p] * b[q];
    return sum;
  };
  /** Without water. */
  const dry = (x: number, z: number, c = coast(x, z)) => {
    if (c < 0) return Math.max(DEEP, SEA + c * 0.1);
    // Hills are as high as they are up to the end, so that streets there are not steep: they end at a cliff, and low
    // land ends at a beach.
    const h = BASE + measured(x, z) + rough(x / 26, z / 26, 2, 5) * 0.25,
      slope = 16 + h * 0.32;
    return c < slope ? lerp(SEA + c * 0.05, h, smoothstep(2, slope, c)) : h;
  };

  const rivers = map.rivers.map(({ wide, line }): RiverBed => {
    const points = through(line, 14);
    // Never uphill, and always a bit below the land beside it.
    let last = Infinity;
    const levels = points.map((p) => {
      last = Math.min(last, BASE + measured(p.x, p.z) - 1);
      return Math.max(SEA, Math.min(last, dry(p.x, p.z) - 0.8));
    });
    return {
      wide,
      points: points.map((p, i) => {
        const near = levels.slice(Math.max(0, i - 2), i + 3);
        return { ...p, level: near.reduce((a, b) => a + b, 0) / near.length };
      }),
    };
  });
  const pieces = new Map<number, { river: RiverBed; i: number }[]>(),
    key = (x: number, z: number) => (Math.floor(x / CELL) + 500) * 1000 + Math.floor(z / CELL) + 500;
  for (const river of rivers)
    for (let i = 1; i < river.points.length; i++) {
      const a = river.points[i - 1],
        b = river.points[i],
        reach = river.wide / 2 + BANK;
      for (let x = Math.min(a.x, b.x) - reach; x < Math.max(a.x, b.x) + reach + CELL; x += CELL)
        for (let z = Math.min(a.z, b.z) - reach; z < Math.max(a.z, b.z) + reach + CELL; z += CELL) {
          const k = key(x, z),
            list = pieces.get(k);
          if (!list) pieces.set(k, [{ river, i }]);
          else if (list.at(-1)?.river !== river || list.at(-1)?.i !== i) list.push({ river, i });
        }
    }
  const ponds = map.ponds.map((shape) => ({
    shape,
    around: edgesOf(shape),
    level: Math.min(...shape.map(([x, z]) => dry(x, z))) - 0.3,
  }));

  const islands = (map.islands ?? []).map((shape) => ({ shape, around: edgesOf(shape) }));

  const water = (x: number, z: number): Water | undefined => {
    let best: Water | undefined;
    for (const { river, i } of pieces.get(key(x, z)) ?? []) {
      const a = river.points[i - 1],
        b = river.points[i],
        { d, t } = nearestOn(a.x, a.z, b.x, b.z, x, z),
        off = d - river.wide / 2;
      if (off < (best?.off ?? BANK)) best = { off, level: lerp(a.level, b.level, t), flows: true };
    }
    for (const { shape, around, level } of ponds) {
      if (x < around.west - BANK || x > around.east + BANK || z < around.north - BANK || z > around.south + BANK)
        continue;
      let off = toEdge(shape, x, z);
      if (off < 0)
        // Beside an island the water is as shallow as at the shore.
        for (const { shape: island, around: a } of islands)
          if (x > a.west - BANK && x < a.east + BANK && z > a.north - BANK && z < a.south + BANK)
            off = Math.max(off, -toEdge(island, x, z));
      if (off < (best?.off ?? BANK)) best = { off, level };
    }
    return best;
  };

  const isWood = inAnyOf(map.woods);
  let woods: Chart | undefined;
  const forest = (x: number, z: number) => {
    woods ??= new Chart(WORLD, 10, (a, b) => (isWood(a, b) ? 1 : 0));
    return smoothstep(0.3, 0.7, woods.at(x, z));
  };

  return {
    WORLD,
    coast,
    rivers,
    ponds,
    water,
    inRegion(region, x, z) {
      if (region === 'forest') return forest(x, z);
      // Real meadows have few trees of their own: the woods are where the map has them.
      return region === 'plain' ? 0.3 * (1 - forest(x, z)) : 0;
    },
    wildHeight(x, z) {
      const h = dry(x, z),
        w = water(x, z);
      if (!w || h < SEA) return h;
      const bank = w.off < 0 ? w.level + Math.max(-2.6, w.off * 0.4) : w.level + w.off * 0.16;
      return lerp(bank, h, smoothstep(2, BANK, w.off));
    },
    roadBed(x, z) {
      const w = water(x, z);
      return Math.max(dry(x, z), 1.6, w && w.off < BANK / 2 ? w.level + 1.4 : 0);
    },
    freshWater(x, z) {
      const w = water(x, z);
      return w && w.off < 1.5 && w.level > SEA + 0.05 ? w.level : undefined;
    },
    ford(x, z) {
      const c = coast(x, z);
      if (c <= -SHALLOWS) return undefined;
      const w = water(x, z);
      if (w && w.off < 1.5) return w.flows || w.off > -SHALLOWS ? w.level : undefined;
      return c < 8 ? SEA : undefined;
    },
    bedDepth: () => GRAVEL,
    fromCity: () => Infinity,
  };
}
