import { lerp } from '../../../core/math';
import { Chart } from '../chart';
import { shore } from '../grid';
import { type Dot, nearestOn, through } from './curve';
import { AIRPORT, CANYON, COAST, LAKE, MESAS, PEAKS, RIVER, STADIUM, TOWNS } from './drawing';
import { hills, ridges, rough, smoothstep } from './noise';

/** The square of the world that has land in it, with some sea around. */
export const WORLD = { west: -1536, east: 1728, north: -2304, south: 768 };
export const SEA = -0.9;
/** Under water the ground goes down to here. */
const DEEP = -13;

const coastLine = through(COAST, 24, true);
/** Metres to the coast: positive on the big land, negative in the sea. */
function toCoast(x: number, z: number): number {
  let best = Infinity,
    inside = false;
  for (let i = 0, j = coastLine.length - 1; i < coastLine.length; j = i++) {
    const a = coastLine[j],
      b = coastLine[i];
    best = Math.min(best, nearestOn(a.x, a.z, b.x, b.z, x, z).d);
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside ? best : -best;
}
let coastChart: Chart | undefined;
/** Metres to the coast with small bays and points; positive on land. Honk City is not land here. */
export function coast(x: number, z: number): number {
  coastChart ??= new Chart(WORLD, 16, toCoast);
  return coastChart.at(x, z) + rough(x / 90, z / 90, 2, 71) * 13;
}

export type Region = 'plain' | 'forest' | 'mountains' | 'desert';
/** How much of a region is here, 0 to 1. The borders wind in big and in small bends. */
export function inRegion(region: Region, x: number, z: number): number {
  const wind = rough(x / 260, z / 260, 2, 31) * 150 + rough(x / 60, z / 60, 2, 33) * 30,
    wx = x + wind,
    wz = z - wind;
  switch (region) {
    case 'desert':
      return smoothstep(170, 330, wx) * smoothstep(-1010, -1150, wz);
    case 'mountains':
      return smoothstep(330, 170, wx) * smoothstep(-960, -1110, wz);
    case 'forest':
      return smoothstep(-390, -470, wx) * smoothstep(-1110, -960, wz);
    case 'plain':
      return Math.max(0, 1 - inRegion('desert', x, z) - inRegion('mountains', x, z) - inRegion('forest', x, z));
  }
}

/** Distance from the middle of an oval, 1 at its edge. */
function oval(x: number, z: number, at: Dot, size: Dot, turn: number): number {
  const dx = x - at[0],
    dz = z - at[1],
    c = Math.cos(turn),
    s = Math.sin(turn);
  return Math.hypot((dx * c + dz * s) / size[0], (dz * c - dx * s) / size[1]);
}
/** Metres to the edge of the lake: negative in the water. */
export const toLake = (x: number, z: number) =>
  (oval(x, z, LAKE.at, LAKE.size, LAKE.turn) - 1 + rough(x / 60, z / 60, 2, 12) * 0.07) * LAKE.size[1];

export interface RiverPlace {
  /** Metres to the middle of the river. */
  d: number;
  /** Height of the water there. */
  level: number;
}
const riverLine = through(RIVER.line, 14);
export const riverLevel = (part: number) => lerp(LAKE.level, SEA, smoothstep(0, 0.93, part) * 0.55 + part * 0.45);
export const riverPoints = riverLine.map((p, i) => ({ ...p, level: riverLevel(i / (riverLine.length - 1)) }));
export function river(x: number, z: number): RiverPlace | undefined {
  if (x < 260 || x > 640 || z < -960) return undefined;
  let best: RiverPlace | undefined;
  for (let i = 1; i < riverPoints.length; i++) {
    const a = riverPoints[i - 1],
      b = riverPoints[i];
    if (Math.abs(z - a.z) > 90) continue;
    const { d, t } = nearestOn(a.x, a.z, b.x, b.z, x, z);
    if (d < (best?.d ?? 80)) best = { d, level: lerp(a.level, b.level, t) };
  }
  return best;
}
const canyonLine = through(CANYON.line, 20);
function toCanyon(x: number, z: number): number {
  let best = 200;
  if (x < 330 || x > 1230 || z > -1360 || z < -1800) return best;
  for (let i = 1; i < canyonLine.length; i++)
    best = Math.min(
      best,
      nearestOn(canyonLine[i - 1].x, canyonLine[i - 1].z, canyonLine[i].x, canyonLine[i].z, x, z).d,
    );
  return best;
}

/** How much of a town is here: 1 on its flat ground, 0 far outside. */
const inTown = (x: number, z: number, at: Dot, half: Dot, soft: number) => {
  // A square with round corners
  const round = Math.min(...half) * 0.6,
    dx = Math.max(0, Math.abs(x - at[0]) - half[0] + round),
    dz = Math.max(0, Math.abs(z - at[1]) - half[1] + round);
  return smoothstep(soft, 0, Math.hypot(dx, dz) - round);
};
export const townAt = (x: number, z: number) =>
  TOWNS.find((t) => Math.abs(x - t.at[0]) <= t.half[0] && Math.abs(z - t.at[1]) <= t.half[1]);

/** The land as nature made it: before there were roads. */
export function wildHeight(x: number, z: number): number {
  const c = coast(x, z);
  if (c < 0) return Math.max(DEEP, SEA + c * 0.1);
  const inland = smoothstep(0, 170, c),
    desert = inRegion('desert', x, z),
    mountains = inRegion('mountains', x, z),
    forest = inRegion('forest', x, z);
  let h =
    1.2 +
    inland * (8 + 8 * smoothstep(-350, -900, z) + 7 * hills(x / 330, z / 330, 1) + 2.2 * hills(x / 95, z / 95, 2));
  h += forest * inland * (7 + 9 * hills(x / 150, z / 150, 3) + 2.5 * hills(x / 48, z / 48, 4));
  h += rough(x / 26, z / 26, 2, 5) * 0.55 * inland;

  for (const p of PEAKS) {
    const t = Math.hypot(x - p.at[0], z - p.at[1]) / p.reach;
    if (t >= 1) continue;
    const rise = (1 - t * t) ** 2;
    const crags = p.height > 80 ? 0.62 + 0.55 * ridges(x / 170, z / 170, 4, 9) : 0.95 + 0.1 * hills(x / 60, z / 60, 8);
    h += p.height * rise * crags * smoothstep(0, 120, c);
  }
  h += mountains * inland * (10 + 26 * ridges(x / 240, z / 240, 3, 19));

  if (desert > 0) {
    // Dunes: steep on one side
    const along = x * 0.8 + z * 0.6 + rough(x / 120, z / 120, 2, 41) * 60,
      wave = ((along / 74) % 1) + 1,
      t = wave % 1,
      dune =
        (t < 0.7 ? smoothstep(0, 0.7, t) : 1 - smoothstep(0.7, 1, t)) *
        (0.4 + 0.6 * (hills(x / 160, z / 160, 6) * 0.5 + 0.5));
    let d = 23 + 6 * hills(x / 300, z / 300, 7) + dune * 5.5;
    for (const m of MESAS) {
      const edge = (oval(x, z, m.at, m.size, m.turn) - 1) * Math.min(...m.size) + rough(x / 34, z / 34, 3, 51) * 11;
      if (edge > 60) continue;
      // Two steps of rock, and a slope of rubble around them
      const top =
        m.height * (0.62 * smoothstep(7, -1, edge) + 0.22 * smoothstep(-9, -16, edge) + 0.16 * smoothstep(42, 6, edge));
      d += top;
    }
    const k = toCanyon(x, z) + rough(x / 30, z / 30, 3, 61) * 9;
    d -=
      CANYON.depth *
      (0.7 * smoothstep(CANYON.width + 3, CANYON.width - 5, k) + 0.3 * smoothstep(CANYON.width + 34, CANYON.width, k));
    h = lerp(h, 1.2 + inland * d, desert);
  }

  for (const t of TOWNS) {
    const k = inTown(x, z, t.at, t.half, t.id === 'newCity' ? 90 : 60);
    if (k > 0) h = lerp(h, t.y, k);
  }

  for (const { at, half, y } of [AIRPORT, STADIUM]) {
    const k = inTown(x, z, at, half, 45);
    if (k > 0) h = lerp(h, y, k);
  }

  // The beach
  if (c < 30) h = lerp(SEA + c * 0.05, h, smoothstep(0, 30, c));

  const l = toLake(x, z);
  if (l < 90) {
    const bank = l < 0 ? LAKE.level + Math.max(-7, l * 0.16) : LAKE.level + Math.min(l * 0.09, 1.6);
    h = lerp(bank, h, smoothstep(6, 90, l));
  }
  const r = river(x, z);
  if (r) {
    const off = r.d - RIVER.width + rough(x / 22, z / 22, 2, 14) * 2.5;
    const bank = off < 0 ? r.level + Math.max(-3, off * 0.4) : r.level + off * 0.16;
    h = lerp(bank, h, smoothstep(5, 62, off));
  }
  return h;
}

/** Height of the lake or the river here, or undefined where there is neither. The sea is everywhere at `SEA`. */
export function freshWater(x: number, z: number): number | undefined {
  if (toLake(x, z) < 1.5) return LAKE.level;
  const r = river(x, z);
  return r && r.d < RIVER.width + 3 ? r.level : undefined;
}
/** Wheels find firm gravel so many metres below the water of a river and near every shore. What one sees of the bed is deeper and in the dark. */
export const GRAVEL = 0.55;
/** So many metres from the shore the water is shallow: wide enough to play in. */
export const SHALLOWS = 28;
/** Deeper than this, in metres, there is no ground for anybody, not even for the highest car. */
export const DEEPEST = 3.2;
/** So much deeper for each metre, in the open sea. */
const GENTLE = 0.024;
/**
 * How deep the firm ground is, `out` metres from the shore. Beyond the shallows it goes down bit by bit, for a long way. `wide` is the whole width of the water there: in the middle
 * it is too deep for everybody, or nobody would need the bridges.
 */
export function depthAt(out: number, wide = Infinity): number {
  const middle = Math.max(4, wide / 2 - SHALLOWS - 8),
    slope = Math.max(GENTLE, (DEEPEST - GRAVEL) / middle);
  return GRAVEL + Math.max(0, out - SHALLOWS) * slope;
}
/** How deep the firm ground of the sea is. What counts is the nearest shore, that of the island or that of Honk City. `c` is how far the coast of the island is, if that is known. */
export function seaDepth(x: number, z: number, c = coast(x, z)): number {
  const city = shore(x, z);
  return depthAt(Math.max(0, Math.min(city, -c)), city - c);
}
/** Its shore winds, so its middle is nearer than half of its width. */
const lakeDepth = (lake: number) => depthAt(-lake, LAKE.size[1] * 1.7);
/** How deep wheels sink here, where there is water that one can drive through. */
export function bedDepth(x: number, z: number): number {
  const lake = toLake(x, z);
  if (lake < 4) return lakeDepth(lake);
  const r = river(x, z),
    c = coast(x, z);
  if (r && r.d < RIVER.width + 3 && c > -SHALLOWS) return GRAVEL;
  return seaDepth(x, z, c);
}
/** Height of the water that one can drive through: a river everywhere, a lake and the sea until they are too deep for every car. */
export function ford(x: number, z: number): number | undefined {
  const lake = toLake(x, z);
  if (lake < 4) return lakeDepth(lake) < DEEPEST ? LAKE.level : undefined;
  const c = coast(x, z);
  // Also where a river flows into the sea
  if (seaDepth(x, z, c) >= DEEPEST) return undefined;
  const r = river(x, z);
  if (r && r.d < RIVER.width + 3 && c > -SHALLOWS) return r.level;
  return c < 8 ? SEA : undefined;
}
