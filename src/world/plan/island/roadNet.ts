import { clamp, lerp } from '../../../core/math';
import type { Point } from '../grid';
import { type Dot, nearestOn, through } from './curve';
import { HALF_WIDTH, NODES, type RoadKind, WAYS, type Way } from './drawing';
import { smoothstep } from './noise';
import { wildHeight } from './shape';

export type Over = 'bridge' | 'tunnel' | undefined;
export interface RoadPoint extends Point {
  y: number;
  /** Metres from the start of the road. */
  s: number;
  /** Set where the road leaves the ground: the piece from here to the next point. */
  over: Over;
}
export interface Road {
  id: number;
  name: string;
  kind: RoadKind;
  half: number;
  from: string;
  to: string;
  points: RoadPoint[];
  length: number;
}
interface Piece {
  a: RoadPoint;
  b: RoadPoint;
  half: number;
  road: Road;
  long: number;
  /** Set at both ends of a bridge or a tunnel: behind them the road on the ground counts. */
  first?: boolean;
  last?: boolean;
}
/** The nearest place on a road. */
export interface RoadPlace {
  road: Road;
  d: number;
  s: number;
  y: number;
}

/** Metres between two points of a road. */
const STEP = 6;
/** The steepest that a road follows the land. */
const STEEPEST = 0.085;
/** Around a place where roads meet everything is flat, so many metres far. */
const LEVEL = 10;
/** Side of the squares in which pieces of road are looked up, and how far a road shapes the land around it. */
const CELL = 32,
  REACH = 78;
/** So many metres beside a road are as high as the road. */
const SHOULDER = 2.5;
/** Where a road and the wild land count the same, in metres from the edge of the road. */
const EVEN = 15;

function makeRoad(way: Way, id: number, height: (node: string) => number): Road {
  const from = NODES[way.from],
    to = NODES[way.to];
  const line = through([from.at, ...way.via, to.at], STEP);
  let s = 0;
  const points: RoadPoint[] = line.map((p, i) => {
    if (i) s += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z);
    return { ...p, y: 0, s, over: undefined };
  });
  const n = points.length - 1,
    length = s,
    first = height(way.from),
    last = height(way.to);
  const closest = ([x, z]: Dot) =>
    points.reduce(
      (best, p, i) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(points[best].x - x, points[best].z - z) ? i : best),
      0,
    );
  const spans = (way.over ?? []).map((o) => ({ ...o, a: closest(o.from), b: closest(o.to) }));

  if (way.even)
    for (const p of points) {
      const t = clamp((p.s - LEVEL) / (length - 2 * LEVEL), 0, 1);
      p.y = lerp(first, last, lerp(t, smoothstep(0, 1, t), 0.25));
    }
  else {
    for (const p of points) p.y = wildHeight(p.x, p.z);
    const between = () => {
      for (const { a, b, rise = 0 } of spans)
        for (let i = a + 1; i < b; i++) {
          const t = (points[i].s - points[a].s) / (points[b].s - points[a].s);
          points[i].y = lerp(points[a].y, points[b].y, t) + rise * Math.sin(t * Math.PI) ** 2;
        }
    };
    points[0].y = first;
    points[n].y = last;
    // Honk City is flat up to the bridges.
    const start = way.from.startsWith('city') ? closest(way.over![0].from) : points.findIndex((p) => p.s >= LEVEL) - 1,
      end = points.findIndex((p) => p.s > length - LEVEL);
    for (let round = 0; round < 40; round++) {
      const y = points.map((p) => p.y);
      for (let i = 1; i < n; i++) points[i].y = (y[i - 1] + y[i] + y[i + 1]) / 3;
      for (let i = 0; i <= start; i++) points[i].y = first;
      for (let i = end; i <= n; i++) points[i].y = last;
      // From both ends, not steeper than allowed
      const limit = (i: number, j: number) => {
        const most = Math.abs(points[i].s - points[j].s) * (way.steepest ?? STEEPEST);
        points[i].y = clamp(points[i].y, points[j].y - most, points[j].y + most);
      };
      for (let i = start + 1; i < end; i++) limit(i, i - 1);
      for (let i = end - 1; i > start; i--) limit(i, i + 1);
      if (round % 8 === 7) between();
    }
    between();
  }
  for (const { a, b, kind } of spans) for (let i = a; i < b; i++) points[i].over = kind;
  return { id, name: way.name, kind: way.kind, half: HALF_WIDTH[way.kind], from: way.from, to: way.to, points, length };
}

/** All roads outside of Honk City, and what they do to the land. */
export class RoadNet {
  readonly roads: Road[];
  readonly heights = new Map<string, number>();
  private readonly ground = new Map<number, Piece[]>();
  private readonly above = new Map<number, Piece[]>();

  constructor() {
    const height = (node: string) => {
      const known = this.heights.get(node);
      if (known !== undefined) return known;
      const { at, y = wildHeight(...at) } = NODES[node];
      this.heights.set(node, y);
      return y;
    };
    this.roads = WAYS.map((way, id) => makeRoad(way, id, height));
    for (const road of this.roads)
      for (let i = 1; i < road.points.length; i++) {
        const a = road.points[i - 1],
          b = road.points[i];
        this.file({
          a,
          b,
          half: road.half,
          road,
          long: b.s - a.s,
          first: !!a.over && !road.points[i - 2]?.over,
          last: !!a.over && !b.over,
        });
      }
  }
  private key = (x: number, z: number) => (Math.floor(x / CELL) + 500) * 1000 + Math.floor(z / CELL) + 500;
  private file(piece: Piece) {
    const { a, b } = piece,
      reach = a.over ? piece.half + 6 : piece.half + REACH,
      into = a.over ? this.above : this.ground;
    for (let x = Math.min(a.x, b.x) - reach; x < Math.max(a.x, b.x) + reach + CELL; x += CELL)
      for (let z = Math.min(a.z, b.z) - reach; z < Math.max(a.z, b.z) + reach + CELL; z += CELL) {
        const k = this.key(x, z),
          list = into.get(k);
        if (!list) into.set(k, [piece]);
        else if (list.at(-1) !== piece) list.push(piece);
      }
  }

  /** The nearest road on the ground whose edge is less than `margin` away. */
  near(x: number, z: number, margin = 0): RoadPlace | undefined {
    return this.closest(this.ground, x, z, margin);
  }
  /** The bridge or the tunnel at this place. */
  overAt(x: number, z: number, margin = 0): (RoadPlace & { over: Over }) | undefined {
    const found = this.closest(this.above, x, z, margin);
    return found && { ...found, over: found.over };
  }
  private closest(from: Map<number, Piece[]>, x: number, z: number, margin: number) {
    let best: (RoadPlace & { over: Over }) | undefined,
      least = margin,
      outside: boolean | undefined;
    for (const { a, b, half, road, first, last } of from.get(this.key(x, z)) ?? []) {
      const { d, t } = nearestOn(a.x, a.z, b.x, b.z, x, z);
      if (d - half >= least) continue;
      least = d - half;
      best = { road, d, s: lerp(a.s, b.s, t), y: lerp(a.y, b.y, t), over: a.over };
      outside = (first && t === 0) || (last && t === 1);
    }
    return outside ? undefined : best;
  }

  /**
   * The land with the roads cut into it. Every piece of road pulls the land to its own height, the nearer the stronger.
   * `edge` is how far the nearest edge of a road is: negative on the road.
   */
  shape(x: number, z: number, wild: () => number): { y: number; edge: number } {
    const list = this.ground.get(this.key(x, z));
    if (!list) return { y: wild(), edge: REACH };
    let sum = 0,
      all = 0,
      edge = REACH;
    for (const { a, b, half, long } of list) {
      const { d, t } = nearestOn(a.x, a.z, b.x, b.z, x, z),
        out = d - half;
      if (out >= REACH) continue;
      edge = Math.min(edge, out);
      const near = Math.max(out - SHOULDER, 0.5),
        w = long * (1 / near ** 3 - 1 / REACH ** 3);
      sum += w * lerp(a.y, b.y, t);
      all += w;
    }
    if (edge < SHOULDER + 0.5) return { y: sum / all, edge };
    const free = 2 / EVEN ** 2;
    return { y: (sum + free * wild()) / (all + free), edge };
  }
}
