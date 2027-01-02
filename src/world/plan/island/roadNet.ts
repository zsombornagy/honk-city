import { clamp, lerp } from '../../../core/math';
import type { Point } from '../grid';
import { HONK_CITY, roadBed } from '../nature';
import { NODES, WAYS } from '../ways';
import { type Dot, nearestOn, through } from './curve';
import { HALF_WIDTH, type RoadKind, type Way } from './drawing';
import { smoothstep } from './noise';
import { layTrack, type Rails } from './track';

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
  /** Everybody drives from the first point to the last. */
  oneWay: boolean;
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

/** How much of its rise a bridge has so many metres from its start. */
function bow(s: number, long: number, ramp?: number): number {
  if (!ramp) return Math.sin((s / long) * Math.PI) ** 2;
  const way = Math.min(ramp, long / 2);
  return smoothstep(0, way, s) * smoothstep(0, way, long - s);
}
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
    // A street between two crossings that are close together has less room for flat ends.
    level = Math.min(LEVEL, length / 4),
    first = height(way.from),
    last = height(way.to);
  const closest = ([x, z]: Dot) =>
    points.reduce(
      (best, p, i) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(points[best].x - x, points[best].z - z) ? i : best),
      0,
    );
  const spans = (way.over ?? []).map((o) => ({ ...o, a: closest(o.from), b: closest(o.to) }));

  const between = () => {
    for (const { a, b, rise = 0, ramp } of spans)
      for (let i = a + 1; i < b; i++) {
        const s = points[i].s - points[a].s,
          long = points[b].s - points[a].s;
        points[i].y = lerp(points[a].y, points[b].y, s / long) + rise * bow(s, long, ramp);
      }
  };
  if (way.even) {
    for (const p of points) {
      // Two crossings of a real map may be at the same spot.
      const t = clamp((p.s - level) / (length - 2 * level || 1), 0, 1);
      p.y = lerp(first, last, lerp(t, smoothstep(0, 1, t), 0.25));
    }
    between();
  } else {
    for (const p of points) p.y = roadBed(p.x, p.z);
    points[0].y = first;
    points[n].y = last;
    // Honk City is flat up to the bridges.
    const start = way.from.startsWith('city') ? closest(way.over![0].from) : points.findIndex((p) => p.s >= level) - 1,
      end = points.findIndex((p) => p.s > length - level);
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
  return {
    id,
    name: way.name,
    kind: way.kind,
    half: HALF_WIDTH[way.kind],
    from: way.from,
    to: way.to,
    points,
    length,
    oneWay: !!way.oneWay,
  };
}

/** From the road below to the one on the bridge, metres, and the most that a bridge rises over its ends. */
const ROOM_BELOW = 5.8,
  HIGHEST = 16,
  SHORTEST_RAMP = 32;
/** Where the bridges of a road cross another road that lies on the ground. */
function crossings(road: Road, other: Road) {
  const found: { x: number; z: number; deck: number; below: number }[] = [];
  for (let i = 1; i < road.points.length; i++) {
    const a = road.points[i - 1],
      b = road.points[i];
    if (a.over !== 'bridge') continue;
    for (let j = 1; j < other.points.length; j++) {
      const c = other.points[j - 1],
        d = other.points[j];
      if (c.over || Math.abs(c.x - a.x) + Math.abs(c.z - a.z) > 4 * STEP) continue;
      const rx = b.x - a.x,
        rz = b.z - a.z,
        sx = d.x - c.x,
        sz = d.z - c.z,
        cross = rx * sz - rz * sx;
      if (!cross) continue;
      const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / cross,
        u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / cross;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      found.push({ x: a.x + rx * t, z: a.z + rz * t, deck: lerp(a.y, b.y, t), below: lerp(c.y, d.y, u) });
    }
  }
  return found;
}

/** All roads outside of Honk City, and what they do to the land. */
export class RoadNet {
  readonly roads: Road[];
  /** The railway. It shapes the land like a road, but no way leads over it. */
  readonly rails?: Rails;
  readonly heights = new Map<string, number>();
  private readonly ground = new Map<number, Piece[]>();
  private readonly above = new Map<number, Piece[]>();

  constructor() {
    const height = (node: string) => {
      const known = this.heights.get(node);
      if (known !== undefined) return known;
      const { at, y = roadBed(...at) } = NODES[node];
      this.heights.set(node, y);
      return y;
    };
    this.roads = WAYS.map((way, id) => makeRoad(way, id, height));
    // The bridges of the island were drawn by hand, and they are high enough.
    if (!HONK_CITY) this.liftBridges(height);
    else this.rails = layTrack(this.roads);
    for (const road of [...this.roads, ...(this.rails ? [this.rails.track, ...this.rails.yards] : [])])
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
  /** Nobody measured how high real bridges are: each one rises until there is room for a car on the road below it. */
  private liftBridges(height: (node: string) => number) {
    const better = new Map<number, NonNullable<Way['over']>>();
    for (let round = 0; round < 4; round++)
      for (const [id, way] of WAYS.entries()) {
        if (!way.over) continue;
        const road = this.roads[id],
          over = better.get(id) ?? way.over.map((o) => ({ ...o }));
        let changed = false;
        for (const other of this.roads)
          if (other !== road)
            for (const { deck, below, x, z } of crossings(road, other)) {
              const lack = ROOM_BELOW - (deck - below);
              if (lack <= 0) continue;
              const spans: { o: (typeof over)[number]; d: number; end: number; lift: number }[] = over.map((o) => {
                const [ax, az] = o.from,
                  [bx, bz] = o.to,
                  { d, t } = nearestOn(ax, az, bx, bz, x, z),
                  long = Math.hypot(bx - ax, bz - az);
                return { o, d, end: Math.min(t, 1 - t) * long, lift: bow(t * long, long, o.ramp) };
              });
              const { o, end, lift } = spans.reduce((a, b) => (b.d < a.d ? b : a));
              changed = true;
              // Up sooner first, because that makes a lower bridge than only going up higher.
              if (o.ramp && lift < 0.9 && o.ramp > Math.max(SHORTEST_RAMP, end)) o.ramp = Math.max(SHORTEST_RAMP, end);
              else o.rise = Math.min(HIGHEST, (o.rise ?? 0) + lack / Math.max(0.35, lift));
            }
        if (!changed) continue;
        better.set(id, over);
        this.roads[id] = makeRoad({ ...way, over }, id, height);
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
