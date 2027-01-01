import { clamp } from '../../../core/math';
import { freshWater, fromCity, HONK_CITY, inRegion, townAt, WORLD } from '../nature';
import { inAirport } from './airport';
import { land } from './land';
import { chance, hills, rough, smoothstep } from './noise';
import { SEA } from './shape';
import { inStadium } from './stadium';

export type PlantKind = 'pine' | 'broad' | 'bush' | 'cactus' | 'shrub' | 'rock';
export interface Plant {
  kind: PlantKind;
  x: number;
  y: number;
  z: number;
  size: number;
  /** A number from 0 to 1 of its own: for its turn, its tint and which of several shapes it has. */
  luck: number;
}
/** Plants are planned and kept in squares of this size. */
export const PLOT = 64;
/** At most one plant grows on a square of this size. */
const ROOM = 64 / 9;

/**
 * What nature puts here, if there is room. `most` is the chance that anything grows at all, on the best ground there could be.
 * It is known without the height of the ground, which takes much longer to find out. `mix` is the chance of every kind.
 */
function soil(x: number, z: number) {
  const desert = inRegion('desert', x, z),
    forest = inRegion('forest', x, z),
    mountains = inRegion('mountains', x, z),
    plain = Math.max(0, 1 - desert - forest - mountains),
    // Woods with clearings between them
    grove = smoothstep(0.05, 0.4, hills(x / 85, z / 85, 21)),
    clearing = smoothstep(-0.62, -0.4, hills(x / 62, z / 62, 23));
  /** `green` is how well trees grow, `flat` how flat the ground is; at a road there are more broad trees. */
  const chances = (green: number, flat: number, road: number, cliff: number, scree: number): [PlantKind, number][] => [
    ['pine', green * (forest * clearing * 0.5 + mountains * (0.05 + 0.34 * grove) + plain * grove * 0.07)],
    ['broad', green * (forest * clearing * 0.17 + plain * (0.012 + grove * 0.2 + road * 0.09))],
    ['bush', green * (forest * 0.13 + plain * (0.02 + grove * 0.1) + mountains * 0.05)],
    ['cactus', desert * flat * 0.05],
    ['shrub', desert * 0.07],
    ['rock', desert * (0.015 + 0.1 * cliff) + mountains * (0.02 + 0.06 * scree) + 0.004],
  ];
  return {
    // A hair more, because sums of such numbers are never quite exact.
    most: chances(1, 1, 1, 1, 1).reduce((sum, [, part]) => sum + part, 1e-9),
    mix(y: number, steep: number) {
      const flat = smoothstep(0.75, 0.4, steep),
        low = smoothstep(150, 95, y + rough(x / 40, z / 40, 2, 22) * 20),
        road = land.roads.near(x, z, 7) ? 1 : 0;
      return chances(flat * low, flat, road, smoothstep(0.2, 0.6, steep), smoothstep(0.3, 0.7, steep));
    },
  };
}
const SIZES: Record<PlantKind, [least: number, more: number]> = {
  pine: [0.95, 1.0],
  broad: [1.0, 0.75],
  bush: [0.7, 0.8],
  cactus: [0.7, 0.8],
  shrub: [0.5, 0.7],
  rock: [0.5, 2.2],
};
/** How far each kind stays away from the edge of a road. */
const AWAY: Record<PlantKind, number> = { pine: 3.6, broad: 3.6, bush: 2.4, cactus: 3.4, shrub: 1.6, rock: 5 };

/** Trees stand in groups: 0 where they are low, 1 where they are tall, and it changes over some forty metres. */
const group = (x: number, z: number) => clamp(0.5 + hills(x / 21, z / 21, 83) * 0.9, 0, 1);

/** The twigs of the biggest trees reach so many metres from the trunk. */
const TWIGS = 6.3;

/** Everything that grows on one square. The same every time. */
function plant(px: number, pz: number, taken: (x: number, z: number) => boolean): Plant[] {
  const all: Plant[] = [];
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 9; j++) {
      const gx = px * 9 + i,
        gz = pz * 9 + j,
        x = (gx + 0.12 + chance(gx, gz, 1) * 0.76) * ROOM,
        z = (gz + 0.12 + chance(gx, gz, 2) * 0.76) * ROOM;
      let left = chance(gx, gz, 3);
      // Most places stay empty anywhere.
      if (left > 0.8 || fromCity(x, z) < 40) continue;
      const { most, mix } = soil(x, z);
      if (left >= most) continue;
      const y = land.drawn(x, z);
      if (y < SEA + 2.6) continue;
      const steep =
        Math.hypot(land.drawn(x + 2, z) - land.drawn(x - 2, z), land.drawn(x, z + 2) - land.drawn(x, z - 2)) / 4;
      const found = mix(y, steep).find(([, part]) => {
        left -= part;
        return left < 0;
      });
      if (!found) continue;
      const [kind] = found,
        [least, more] = SIZES[kind],
        luck = chance(gx, gz, 4);
      if (land.roads.near(x, z, AWAY[kind] + (kind === 'rock' ? 2 : 0)) || land.roads.overAt(x, z, 7)) continue;
      if (
        townAt(x, z) ||
        (HONK_CITY && (inAirport(x, z) || inStadium(x, z, 8))) ||
        taken(x, z) ||
        freshWater(x, z) !== undefined
      )
        continue;
      const big = kind === 'rock' ? luck ** 3 : chance(gx, gz, 5),
        own = least + more * big,
        tree = kind === 'pine' || kind === 'broad',
        grown = tree ? own * (0.76 + 0.48 * group(x, z)) : own;
      // Beside a road none is bigger than its own size: its twigs would hang over the cars.
      all.push({ kind, x, y, z, size: tree && land.roads.near(x, z, TWIGS) ? Math.min(grown, own) : grown, luck });
    }
  return all;
}

export class Plants {
  private readonly plots = new Map<string, Plant[]>();
  /** `taken` says where something else stands: a field, a house. */
  constructor(
    private readonly taken: (x: number, z: number) => boolean,
    /** What people have planted. */
    private readonly garden: readonly Plant[] = [],
  ) {}
  /** The plants of one square, by its number east and south. */
  plot(i: number, j: number): Plant[] {
    const key = `${i},${j}`;
    let known = this.plots.get(key);
    if (!known) {
      known = plant(i, j, this.taken);
      for (const p of this.garden) if (Math.floor(p.x / PLOT) === i && Math.floor(p.z / PLOT) === j) known.push(p);
      this.plots.set(key, known);
    }
    return known;
  }
  /** The numbers of all squares of the island. */
  static squares(): [number, number][] {
    const all: [number, number][] = [];
    for (let i = Math.floor(WORLD.west / PLOT); i < WORLD.east / PLOT; i++)
      for (let j = Math.floor(WORLD.north / PLOT); j < WORLD.south / PLOT; j++) all.push([i, j]);
    return all;
  }
}
