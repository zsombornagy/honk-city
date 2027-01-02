import { clamp, lerp } from '../../core/math';
import { cityRoute, onRoad } from './cityRoads';
import { BLOCKS, type Crossing, LANE, type Point, ROAD_HALF, roadAt } from './grid';
import { nearestOn } from './island/curve';
import { land } from './island/land';
import type { Road } from './island/roadNet';
import { atHonkCity, fromCity, HONK_CITY } from './nature';
import { inVillage } from './place/village';
import { NODES } from './ways';

/** A place where roads meet, or where one ends. */
export interface Node extends Point {
  id: string;
  edges: Edge[];
  /** Set for the crossings of Honk City. */
  crossing?: Crossing;
}
export interface WayPoint extends Point {
  /** Metres from the start of the edge. */
  s: number;
  y: number;
}
/** A piece of road between two nodes. */
export interface Edge {
  id: number;
  a: Node;
  b: Node;
  points: readonly WayPoint[];
  length: number;
  half: number;
  /** Everybody drives on the right, this far from the middle. */
  lane: number;
  name: string;
  /** Not set in Honk City. */
  road?: Road;
}
/** Somewhere on an edge. */
interface Place {
  edge: Edge;
  s: number;
  at: Point;
  d: number;
}

/** Turning around costs so many metres when a way is chosen. */
const TURNING = 50;
/** Driving the wrong way counts as so many times the distance: only when there is no other way. On the highway not even then: once around the island is better. */
const WRONG_WAY = 8,
  NEVER = 2000;
const against = ({ road }: Edge) => (road?.oneWay ? (road.kind === 'highway' ? NEVER : WRONG_WAY) : 1);
/** From the middle of the highway to the middle of the third of its four lanes. Painted lines are at 0 and 4.3 m. */
export const THIRD_LANE = 2.15;

class Network {
  readonly nodes = new Map<string, Node>();
  readonly edges: Edge[] = [];
  /** How far to the right one drives at a point of a road outside of the city. */
  private readonly lanes = new WeakMap<Point, number>();

  constructor() {
    const names: Record<string, string> = { '5,0': 'cityN', '6,1': 'cityE', '0,5': 'cityW', '3,6': 'cityS' };
    const node = (id: string, x: number, z: number, crossing?: Crossing) => {
      this.nodes.set(id, { id, x, z, edges: [], crossing });
    };
    const crossingId = (i: number, j: number) => names[`${i},${j}`] ?? `${i},${j}`;
    if (HONK_CITY)
      for (let i = 0; i <= BLOCKS; i++)
        for (let j = 0; j <= BLOCKS; j++) node(crossingId(i, j), roadAt(i), roadAt(j), [i, j]);
    for (const [id, { at }] of Object.entries(NODES)) if (!this.nodes.has(id)) node(id, ...at);
    // The order decides which way calm drivers choose, so it is the one of the old city: east, west, south, north.
    const straight = (from: Node, to: Node) => {
      const length = Math.hypot(to.x - from.x, to.z - from.z);
      this.join(from, to, {
        points: [
          { x: from.x, z: from.z, y: 0, s: 0 },
          { x: to.x, z: to.z, y: 0, s: length },
        ],
        length,
        half: ROAD_HALF,
        lane: LANE,
        name: 'Honk City',
      });
    };
    for (let i = 0; HONK_CITY && i <= BLOCKS; i++)
      for (let j = 0; j <= BLOCKS; j++) {
        const here = this.nodes.get(crossingId(i, j))!;
        if (i < BLOCKS) straight(here, this.nodes.get(crossingId(i + 1, j))!);
        if (j < BLOCKS) straight(here, this.nodes.get(crossingId(i, j + 1))!);
      }
    for (const road of land.roads.roads)
      this.join(this.nodes.get(road.from)!, this.nodes.get(road.to)!, {
        points: road.points,
        length: road.length,
        half: road.half,
        lane: road.kind === 'highway' ? THIRD_LANE : road.half * (LANE / ROAD_HALF),
        name: road.name,
        road,
      });
  }
  private join(a: Node, b: Node, edge: Omit<Edge, 'id' | 'a' | 'b'>) {
    const e = { ...edge, id: this.edges.length, a, b };
    this.edges.push(e);
    for (const p of e.points) this.lanes.set(p, e.lane);
    a.edges.push(e);
    b.edges.push(e);
  }

  laneAt(p: Point): number | undefined {
    return this.lanes.get(p);
  }
  /** A place on an edge, and the direction from a to b there. */
  along(edge: Edge, s: number): Point & { y: number; dx: number; dz: number } {
    const { points } = edge;
    let low = 1,
      high = points.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (points[middle].s < s) low = middle + 1;
      else high = middle;
    }
    const p = points[low - 1],
      q = points[low],
      long = q.s - p.s || 1,
      t = clamp((s - p.s) / long, 0, 1);
    return {
      x: lerp(p.x, q.x, t),
      z: lerp(p.z, q.z, t),
      y: lerp(p.y, q.y, t),
      dx: (q.x - p.x) / long,
      dz: (q.z - p.z) / long,
    };
  }
  /** The nearest place on any road. */
  nearest(p: Point): Place {
    let best: Place | undefined;
    for (const edge of this.edges) {
      const { points } = edge;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          enough = best ? best.d + b.s - a.s : Infinity;
        if (Math.abs(a.x - p.x) > enough || Math.abs(a.z - p.z) > enough) continue;
        const { d, t } = nearestOn(a.x, a.z, b.x, b.z, p.x, p.z);
        if (best && d >= best.d) continue;
        best = { edge, s: lerp(a.s, b.s, t), at: { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) }, d };
      }
    }
    return best!;
  }
  /** The shortest way through the network from one place on a road to another. */
  way(from: Place, to: Place, heading?: Point): Point[] {
    // A road that ends where it begins has two ends at one crossing, so the metres of the chosen end are remembered too.
    const cost = new Map<Node, number>(),
      leaves = new Map<Node, number>(),
      arrives = new Map<Node, number>(),
      last = new Map<Node, Edge | undefined>(),
      done = new Set<Node>();
    const direct =
      from.edge === to.edge ? Math.abs(from.s - to.s) * (to.s < from.s ? against(from.edge) : 1) : Infinity;
    for (const [node, way, at] of [
      [from.edge.a, from.s * against(from.edge), 0],
      [from.edge.b, from.edge.length - from.s, from.edge.length],
    ] as const) {
      let c = way;
      if (heading && way > 8) {
        const { dx, dz } = this.along(from.edge, from.s),
          ahead = (dx * heading.x + dz * heading.z) * (at ? 1 : -1);
        if (ahead < 0) c += TURNING;
      }
      if (c >= (cost.get(node) ?? Infinity)) continue;
      cost.set(node, c);
      leaves.set(node, at);
      last.set(node, undefined);
    }
    const ends = new Map<Node, number>();
    for (const [node, way, at] of [
      [to.edge.a, to.s, 0],
      [to.edge.b, (to.edge.length - to.s) * against(to.edge), to.edge.length],
    ] as const) {
      if (way >= (ends.get(node) ?? Infinity)) continue;
      ends.set(node, way);
      arrives.set(node, at);
    }
    let best = direct,
      end: Node | undefined;
    for (;;) {
      let here: Node | undefined,
        least = best;
      for (const [node, c] of cost)
        if (!done.has(node) && c < least) {
          here = node;
          least = c;
        }
      if (!here) break;
      done.add(here);
      const rest = ends.get(here);
      if (rest !== undefined && least + rest < best) {
        best = least + rest;
        end = here;
      }
      for (const e of here.edges) {
        const next = e.a === here ? e.b : e.a,
          c = least + e.length * (e.b === here ? against(e) : 1);
        if (c >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, c);
        last.set(next, e);
      }
    }
    if (!end) return [from.at, ...this.piece(from.edge, from.s, to.s), to.at];
    // From the end back to the start
    const back: Point[] = [];
    let node = end;
    for (let e = last.get(node); e; e = last.get(node)) {
      const points = e.b === node ? [...e.points].reverse() : e.points;
      back.push(...points.slice(0, -1));
      node = e.a === node ? e.b : e.a;
    }
    const start = this.piece(from.edge, from.s, leaves.get(node)!),
      finish = this.piece(to.edge, arrives.get(end)!, to.s);
    return [from.at, ...start, node, ...back.reverse(), ...finish, to.at];
  }
  /** The points of an edge between two places, without those. */
  private piece(edge: Edge, from: number, to: number): Point[] {
    const between = edge.points.filter((p) => p.s > Math.min(from, to) + 0.5 && p.s < Math.max(from, to) - 0.5);
    return from <= to ? between : between.reverse();
  }
}
/** Every road of the world: the grid of Honk City and the free roads outside. */
export const NETWORK = new Network();

/** The way to drive from one place to another. `heading` is where the car looks: turning around costs a little. */
export function route(from: Point, to: Point, heading?: Point): Point[] {
  // Inside of the city there is no need to search.
  if (atHonkCity(from.x, from.z) && atHonkCity(to.x, to.z)) return cityRoute(from, to, heading);
  const path = [from, ...NETWORK.way(NETWORK.nearest(from), NETWORK.nearest(to), heading), to];
  return path.filter((p, i) => i === 0 || Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z) > 0.5);
}
export const pathLength = (path: Point[]) =>
  path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.z - path[i].z), 0);

/** On a road in a town, where one must not drive too fast. */
export function inTownTraffic(x: number, z: number): boolean {
  if (fromCity(x, z) < 0) return onRoad(x, z);
  const kind = land.roads.near(x, z)?.road.kind;
  // The main road of a village is also the road to the next one.
  return kind === 'street' || kind === 'lane' || kind === 'village' || (kind === 'road' && inVillage(x, z));
}
