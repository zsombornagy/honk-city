import { clamp } from '../../core/math';
import { BLOCKS, CITY_HALF, type Crossing, PITCH, type Point, ROAD_HALF, roadAt } from './grid';

/** Number of the road that is closest to a position, 0..BLOCKS. */
const roadNumber = (v: number) => clamp(Math.round((v + CITY_HALF) / PITCH), 0, BLOCKS);
const nearestRoad = (v: number) => roadAt(roadNumber(v));
export const nearestCrossing = (p: Point): Crossing => [roadNumber(p.x), roadNumber(p.z)];
export const inCity = ([a, b]: Crossing) => a >= 0 && b >= 0 && a <= BLOCKS && b <= BLOCKS;

export function onRoad(x: number, z: number): boolean {
  const edge = CITY_HALF + ROAD_HALF;
  if (Math.abs(x) > edge || Math.abs(z) > edge) return false;
  return Math.abs(x - nearestRoad(x)) <= ROAD_HALF || Math.abs(z - nearestRoad(z)) <= ROAD_HALF;
}

/**
 * The way to drive, along the roads. The road grid has no gaps, so the shortest way between two
 * crossings always has at most one corner.
 */
export function route(from: Point, to: Point, heading?: Point): Point[] {
  const ends = (p: Point) => {
    const rx = nearestRoad(p.x),
      rz = nearestRoad(p.z);
    const vertical = Math.abs(p.x - rx) < Math.abs(p.z - rz);
    const c = clamp(vertical ? p.z : p.x, -CITY_HALF, CITY_HALF);
    const i = clamp(Math.floor((c + CITY_HALF) / PITCH), 0, BLOCKS - 1);
    const at = (v: number): Point => (vertical ? { x: rx, z: v } : { x: v, z: rz });
    return { snap: at(c), nodes: [at(roadAt(i)), at(roadAt(i + 1))], vertical, line: vertical ? rx : rz, i };
  };
  const a = ends(from),
    b = ends(to);
  if (a.vertical === b.vertical && a.line === b.line && a.i === b.i) return [from, to];
  let best: Point[] = [],
    cost = Infinity;
  for (const p of a.nodes)
    for (const q of b.nodes) {
      const start = Math.hypot(p.x - a.snap.x, p.z - a.snap.z);
      let c = start + Math.abs(p.x - q.x) + Math.abs(p.z - q.z) + Math.hypot(q.x - b.snap.x, q.z - b.snap.z);
      // Prefer going on ahead to turning around.
      if (heading && start > 8 && (p.x - a.snap.x) * heading.x + (p.z - a.snap.z) * heading.z < 0) c += 50;
      if (c >= cost) continue;
      cost = c;
      const corner = a.vertical ? { x: p.x, z: q.z } : { x: q.x, z: p.z };
      best = [from, p, corner, q, to];
    }
  return best.filter((p, i) => i === 0 || Math.hypot(p.x - best[i - 1].x, p.z - best[i - 1].z) > 0.5);
}
export const pathLength = (path: Point[]) =>
  path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.z - path[i].z), 0);
