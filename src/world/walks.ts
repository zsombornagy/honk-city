import { clamp, lerp, makeRng } from '../core/math';
import { BLOCK_HALF, type Block, KERB, land, type Point, planCountry, TOWN_WALL, TOWNS, townAt } from './plan';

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

/** Pavements, village streets and the market square of the island. Every walk is there as often as it needs people. */
export function countryWalks(): Walk[] {
  const all: Walk[] = [];
  for (const s of planCountry().squares) {
    if (s.kind !== 'paving' || s.round) continue;
    const walk = squareWalk(s, s.w / 2 - 1.7, land.drawn(s.x, s.z) + 0.14);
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
      points.push({ x, y: land.open(x, z) + 0.05, z });
    });
    if (points.length > 5) {
      const walk = lineWalk(points);
      all.push(walk, walk);
    }
  }
  return all;
}
/** The same people walk the same ways every time. */
export const COUNTRY_RNG = () => makeRng(8);
