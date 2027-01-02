import { clamp, lerp, makeRng } from '../core/math';
import {
  BLOCK_HALF,
  type Block,
  HONK_CITY,
  inVillage,
  KERB,
  land,
  type Point,
  planCountry,
  ROAD_HALF,
  TOWN_WALL,
  TOWNS,
  townAt,
} from './plan';

export interface Step extends Point {
  /** Height of the pavement. */
  y: number;
  yaw: number;
}
/** Where somebody walks, again and again. */
export interface Walk {
  /** Metres until one is back at the start. */
  length: number;
  at(s: number): Step;
}
/** Height of the asphalt as one sees it. */
const ROAD_TOP = 0.1;
/** Where feet are in a street of the city, so many metres from its middle: down from the kerb and up again within half a metre. */
export const streetTop = (off: number) =>
  KERB + (ROAD_TOP - KERB) * clamp((ROAD_HALF + 0.25 - Math.abs(off)) / 0.5, 0, 1);

/** A walk on which a clock says where somebody is, and not their own feet: so everybody who plays together sees them at the same place. */
export interface Timed extends Walk {
  /** Metres since the beginning, at this moment. */
  metres(time: number): number;
  /** They stand at the kerb and look to both sides. */
  looks(time: number): boolean;
  /** Nobody is there at the moment: they sit in a car. */
  readonly hidden?: boolean;
  /** Where they really are, after a fright for example. */
  seen?(at: Point): void;
}
const around = (s: number, length: number) => ((s % length) + length) % length;

/** Around a square, `half` metres from its middle. */
function squareWalk(b: Point, half: number, y: number): Walk {
  const side = half * 2;
  return {
    length: side * 4,
    at(s) {
      const t = around(s, side * 4),
        k = Math.floor(t / side),
        a = t - k * side - half;
      const [x, z] = [
        [a, -half],
        [half, a],
        [-a, half],
        [-half, -a],
      ][k];
      return { x: b.x + x, z: b.z + z, y, yaw: [Math.PI / 2, 0, -Math.PI / 2, Math.PI][k] };
    },
  };
}
export const blockWalk = (b: Block) => squareWalk(b, BLOCK_HALF - 1.7, KERB);

/** Along a line and back again. */
function lineWalk(points: (Point & { y: number })[]): Walk {
  const ends = [0];
  for (let i = 1; i < points.length; i++)
    ends.push(ends[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  const long = ends.at(-1)!;
  return {
    length: long * 2,
    at(s) {
      const t = around(s, long * 2),
        back = t > long,
        d = back ? long * 2 - t : t;
      let i = 1;
      while (i < points.length - 1 && ends[i] < d) i++;
      const a = points[i - 1],
        b = points[i],
        k = clamp((d - ends[i - 1]) / (ends[i] - ends[i - 1] || 1), 0, 1);
      return {
        x: lerp(a.x, b.x, k),
        y: lerp(a.y, b.y, k),
        z: lerp(a.z, b.z, k),
        yaw: Math.atan2(b.x - a.x, b.z - a.z) + (back ? Math.PI : 0),
      };
    },
  };
}

/** Lawns and paving of the island lie on the land like a slab, and the wheels do not feel them. How high is the top? */
export function slabAt(x: number, z: number): number | undefined {
  let top: number | undefined;
  for (const s of planCountry().squares) {
    const dx = Math.abs(x - s.x),
      dz = Math.abs(z - s.z);
    if (s.round ? Math.hypot(dx, dz) > s.w / 2 : dx > s.w / 2 || dz > s.d / 2) continue;
    // In the middle of the market the land lies lower, under the lane.
    const y = land.drawn(s.x + (s.round ? 20 : 0), s.z) + (s.round ? 0.13 : s.kind === 'grass' ? 0.18 : 0.14);
    top = Math.max(top ?? y, y);
  }
  return top;
}

/** Pavements, village streets and the market square of the island. Every walk is there as often as it needs people. */
export function countryWalks(): Walk[] {
  if (!HONK_CITY) return villageWalks();
  const all: Walk[] = [];
  for (const s of planCountry().squares) {
    if (s.kind !== 'paving' || s.round) continue;
    const walk = squareWalk(s, s.w / 2 - 1.7, slabAt(s.x + s.w / 2 - 1.7, s.z)!);
    all.push(walk, walk, walk);
  }
  const market = lineWalk(
    Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return {
        x: TOWN_WALL.x + Math.sin(a) * 18,
        y: land.drawn(TOWN_WALL.x + 20, TOWN_WALL.z) + 0.13,
        z: TOWN_WALL.z + Math.cos(a) * 18,
      };
    }),
  );
  all.push(market, market, market, market);
  for (const road of land.roads.roads) {
    if (road.kind === 'street' || road.kind === 'dirt' || road.kind === 'track') continue;
    // Beside the road in a village; in the old town the lane belongs to everybody.
    const away = road.kind === 'lane' ? road.half - 0.8 : road.half + 1.8,
      points: (Point & { y: number })[] = [];
    road.points.forEach((p, i) => {
      const town = townAt(p.x, p.z);
      if (!town || !TOWNS.includes(town) || p.over || p.s < 12 || p.s > road.length - 12) return;
      const q = road.points[Math.min(i + 1, road.points.length - 1)],
        o = road.points[Math.max(i - 1, 0)],
        l = Math.hypot(q.x - o.x, q.z - o.z),
        x = p.x - ((q.z - o.z) / l) * away,
        z = p.z + ((q.x - o.x) / l) * away;
      points.push({ x, y: Math.max(land.open(x, z) + 0.05, slabAt(x, z) ?? -Infinity), z });
    });
    if (points.length > 5) {
      const walk = lineWalk(points);
      all.push(walk, walk);
    }
  }
  return all;
}
/** At most so many people live on the map of a real place: every one of them is thought of in every frame. */
const VILLAGERS = 170;
/** Beside the streets of a real village, where there are houses. */
function villageWalks(): Walk[] {
  const all: Walk[] = [];
  for (const road of land.roads.roads) {
    if (road.kind !== 'village' && road.kind !== 'road') continue;
    let points: (Point & { y: number })[] = [];
    const end = () => {
      if (points.length > 6) all.push(lineWalk(points));
      points = [];
    };
    for (let i = 1; i < road.points.length - 1; i++) {
      const p = road.points[i],
        q = road.points[i + 1],
        o = road.points[i - 1],
        l = Math.hypot(q.x - o.x, q.z - o.z) || 1,
        away = road.half + 1.5,
        x = p.x - ((q.z - o.z) / l) * away,
        z = p.z + ((q.x - o.x) / l) * away;
      // Not on a bridge, and not where another street begins
      if (p.over || !inVillage(x, z) || p.s < 10 || p.s > road.length - 10 || land.roads.near(x, z, 0.6)) end();
      else points.push({ x, y: land.open(x, z) + 0.05, z });
    }
    end();
  }
  const metres = all.reduce((sum, w) => sum + w.length, 0);
  return all.flatMap((w) => Array.from({ length: Math.ceil((w.length / metres) * VILLAGERS) }, () => w));
}
/** The same people walk the same ways every time. */
export const COUNTRY_RNG = () => makeRng(8);
