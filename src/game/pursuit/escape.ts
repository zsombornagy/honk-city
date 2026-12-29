import {
  BLOCKS,
  type Crossing,
  type Edge,
  HONK_CITY,
  inCity,
  LANE,
  NETWORK,
  type Node,
  nearestCrossing,
  type Point,
  roadAt,
} from '../../world/plan';

/** So far before a crossing the thief already steers into the next street, metres. */
const TURN = 9;

/** Knows the streets, and which of them lead away from the player. */
export interface Escape {
  /** A place on a street that is not far from the player. */
  begin(player: Point): Point & { y: number; yaw: number };
  /** Where to steer to from here. */
  aim(car: Point, player: Point): Point;
}

/** From crossing to crossing in the grid of Honk City. */
class CityEscape implements Escape {
  private from: Crossing = [0, 0];
  private to: Crossing = [0, 0];

  /** Starts at a crossing about two blocks from the player. */
  begin(p: Point) {
    const [px, pz] = nearestCrossing(p),
      options: Crossing[] = [];
    for (let i = 0; i <= BLOCKS; i++)
      for (let j = 0; j <= BLOCKS; j++) if (Math.abs(i - px) + Math.abs(j - pz) === 2) options.push([i, j]);
    this.from = options[Math.floor(Math.random() * options.length)];
    this.to = this.next(p, this.from, [-1, -1]);
    const yaw = Math.atan2(this.to[0] - this.from[0], this.to[1] - this.from[1]);
    return {
      x: roadAt(this.from[0]) - Math.cos(yaw) * LANE,
      y: 0,
      z: roadAt(this.from[1]) + Math.sin(yaw) * LANE,
      yaw,
    };
  }
  private next(p: Point, at: Crossing, back: Crossing): Crossing {
    const list = (
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const
    )
      .map(([a, b]) => [at[0] + a, at[1] + b] as Crossing)
      .filter((n) => inCity(n) && !(n[0] === back[0] && n[1] === back[1]));
    const score = ([a, b]: Crossing) => Math.hypot(roadAt(a) - p.x, roadAt(b) - p.z) + Math.random() * 50;
    return list.map((n) => ({ n, s: score(n) })).reduce((a, b) => (b.s > a.s ? b : a)).n;
  }
  aim(c: Point, p: Point): Point {
    const dx = this.to[0] - this.from[0],
      dz = this.to[1] - this.from[1],
      end = { x: roadAt(this.to[0]) - dz * LANE, z: roadAt(this.to[1]) + dx * LANE },
      left = (end.x - c.x) * dx + (end.z - c.z) * dz;
    if (left < TURN) {
      const last = this.from;
      this.from = this.to;
      this.to = this.next(p, this.from, last);
      return this.aim(c, p);
    }
    return { x: end.x - dx * (left - TURN), z: end.z - dz * (left - TURN) };
  }
}

/** On the winding streets of a real place, where many roads just end. */
class RoadEscape implements Escape {
  private edge!: Edge;
  private way: 1 | -1 = 1;

  begin(p: Point) {
    const away = (q: Point) => Math.hypot(q.x - p.x, q.z - p.z),
      streets = NETWORK.edges.filter(({ road }) => road?.kind === 'road' || road?.kind === 'village'),
      spots = streets.flatMap((edge) => edge.points.map((q) => ({ edge, s: q.s, far: Math.abs(away(q) - 150) }))),
      close = spots.filter((o) => o.far < 45),
      { edge, s } = close.length
        ? close[Math.floor(Math.random() * close.length)]
        : spots.reduce((a, b) => (b.far < a.far ? b : a));
    this.edge = edge;
    this.way = !edge.road?.oneWay && away(edge.a) > away(edge.b) ? -1 : 1;
    const at = this.lane(s);
    return { x: at.x, y: at.y, z: at.z, yaw: Math.atan2(at.dx, at.dz) };
  }
  private lane(s: number) {
    const { x, y, z, dx, dz } = NETWORK.along(this.edge, s),
      { lane } = this.edge,
      { way } = this;
    return { x: x - dz * way * lane, y, z: z + dx * way * lane, dx: dx * way, dz: dz * way };
  }
  aim(c: Point, p: Point): Point {
    const s = this.metres(c),
      left = this.way > 0 ? this.edge.length - s : s;
    if (left < TURN) this.turn(p);
    return this.lane(left < TURN ? (this.way > 0 ? TURN : this.edge.length - TURN) : s + this.way * TURN);
  }
  /** How far along the street the car is. */
  private metres(c: Point) {
    let best = Infinity,
      s = 0;
    for (const q of this.edge.points) {
      const d = Math.hypot(q.x - c.x, q.z - c.z);
      if (d < best) {
        best = d;
        s = q.s;
      }
    }
    const { x, z, dx, dz } = NETWORK.along(this.edge, s);
    return s + (c.x - x) * dx + (c.z - z) * dz;
  }
  /** At a crossing: away from the player, and not into a street without another end. */
  private turn(p: Point) {
    const node = this.way > 0 ? this.edge.b : this.edge.a,
      other = (e: Edge): Node => (e.a === node ? e.b : e.a),
      open = node.edges.filter((e) => e !== this.edge && e.road?.kind !== 'dirt' && !(e.road?.oneWay && e.b === node)),
      score = (e: Edge) => {
        const end = other(e);
        return Math.hypot(end.x - p.x, end.z - p.z) + Math.random() * 50 - (end.edges.length < 2 ? 1000 : 0);
      };
    if (open.length) this.edge = open.map((e) => ({ e, s: score(e) })).reduce((a, b) => (b.s > a.s ? b : a)).e;
    this.way = this.edge.a === node ? 1 : -1;
  }
}

export const makeEscape = (): Escape => (HONK_CITY ? new CityEscape() : new RoadEscape());
