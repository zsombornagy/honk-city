import * as THREE from 'three';
import { clamp, makeRng, pick } from '../core/math';
import { ALONE, type Company, Driver, type Reckless, slowFor, type TrafficContact } from './driver';
import type { MovingBody } from './motion';
import { BLOCKS, type Crossing, inCity, LANE, type Point, roadAt } from './plan';

/** A bend begins and ends so many metres from the middle of a crossing. */
const BEND = 10.5;
/** Sideways push that calm people like, in m/s², and how hard they brake before a bend. */
const CALM = 3.2,
  EASY = 2.6;
/** How fast people drive in the city, in m/s. */
const FAST = 11;

/** After so many seconds somebody has waited long enough, and then goes on for a moment whatever there is: no jam lasts for ever. */
const PATIENT = 5,
  BOLD = 2.5;
interface Turn {
  at: Crossing;
  from: Crossing;
  to: Crossing;
}
const same = (a: Crossing, b: Crossing) => a[0] === b[0] && a[1] === b[1];
/** -1 to the left, 1 to the right, 0 straight on. */
const sideOf = ({ at, from, to }: Turn) => {
  const [ax, az, bx, bz] = [at[0] - from[0], at[1] - from[1], to[0] - at[0], to[1] - at[1]];
  return Math.sign(ax * bz - az * bx);
};
/** Metres before the middle of a crossing at which people say where they turn. */
const SAYS = 42;
const signal = (turn: Turn) => -sideOf(turn) as -1 | 0 | 1;
/** Whether two cars can be on the same crossing and never meet. */
const getAlong = (a: Turn, b: Turn) => {
  // One behind the other
  if (same(a.from, b.from)) return true;
  if (same(a.to, b.to)) return false;
  if (sideOf(a) > 0 && sideOf(b) > 0) return true;
  // From opposite sides, and nobody turns left
  const opposite = a.from[0] + b.from[0] === a.at[0] * 2 && a.from[1] + b.from[1] === a.at[1] * 2;
  return opposite && sideOf(a) >= 0 && sideOf(b) >= 0;
};
/** A curve from `a` to `c` that would meet in `b`. `t` is how far somebody is on it, 0 to 1. */
interface Corner {
  a: Point;
  b: Point;
  c: Point;
  /** The crossing before this one. */
  from: Crossing;
  long: number;
  t: number;
  fast: number;
}
const onCorner = ({ a, b, c }: Corner, t: number): Point => {
  const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
  return { x: a.x * p + b.x * q + c.x * r, z: a.z * p + b.z * q + c.z * r };
};

class CityDriver extends Driver {
  /** Crossing it comes from, the one it drives to, and the one after that. */
  from: Crossing;
  to: Crossing;
  next: Crossing;
  /** The bend that it is in, from one lane into the other. */
  corner?: Corner;
  /** The crossing that it may drive over now, from where and to where. */
  turn?: Turn;
  /** Seconds in which it goes on although somebody is in the way. */
  bold = 0;
  constructor(i: number) {
    super(i);
    this.from = [(i * 2 + 1) % BLOCKS, (i * 3 + 1) % (BLOCKS + 1)];
    this.to = this.next = [this.from[0] + 1, this.from[1]];
  }
}

/** Calm city drivers: they keep to the right lane, brake for others and forgive every bump. */
export class Traffic {
  readonly group = new THREE.Group();
  private readonly list: CityDriver[] = [];
  private readonly rng = makeRng(11);
  onHonk: (x: number, z: number) => void = () => {};

  constructor(count: number) {
    for (let i = 0; i < count; i++) {
      const d = new CityDriver(i);
      this.group.add(d.mesh.root);
      d.next = this.choose(d);
      const p = this.lane(d, 25);
      d.x = p.x;
      d.z = p.z;
      d.yaw = Math.PI / 2;
      this.list.push(d);
    }
  }

  private choose(d: CityDriver): Crossing {
    const [x, z] = d.to;
    const options = (
      [
        [x + 1, z],
        [x - 1, z],
        [x, z + 1],
        [x, z - 1],
      ] as Crossing[]
    ).filter((n) => inCity(n) && !(n[0] === d.from[0] && n[1] === d.from[1]));
    return pick(options, this.rng);
  }
  /** A point in the right lane, `back` metres before the crossing ahead. */
  private lane(d: CityDriver, back: number, a = d.from, b = d.to) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1];
    // The right side of the direction (dx, dz) seen from above.
    return { x: roadAt(b[0]) - dx * back - dz * LANE, z: roadAt(b[1]) - dz * back + dx * LANE, dx, dz };
  }

  /** The bend at the crossing `b` for somebody who comes from `a` and goes on to `c`, or nothing when that is straight on. */
  private bend(d: CityDriver, a: Crossing, b: Crossing, c: Crossing): Corner | undefined {
    const into = this.lane(d, BEND, a, b),
      out = this.lane(d, 0, b, c),
      { dx, dz } = out;
    if (into.dx * dx + into.dz * dz > 0.5) return undefined;
    // `lane` tells a place before the next crossing, and this one is just behind the last.
    const start = { x: roadAt(b[0]) - dz * LANE, z: roadAt(b[1]) + dx * LANE },
      // Where the two lanes meet
      meet = dx ? { x: into.x, z: start.z } : { x: start.x, z: into.z },
      end = { x: start.x + dx * BEND, z: start.z + dz * BEND },
      leg = Math.hypot(meet.x - into.x, meet.z - into.z);
    return { a: into, b: meet, c: end, from: a, long: leg * 1.62, t: 0, fast: Math.sqrt(CALM * leg * 0.72) };
  }
  /** People agree before they are on a crossing and not in the middle of it. The one who is there first drives, and whoever would meet them waits at the line. */
  private agree(d: CityDriver, left: number, blocked: boolean): number {
    const { turn } = d;
    if (turn && Math.hypot(roadAt(turn.at[0]) - d.x, roadAt(turn.at[1]) - d.z) > BEND + 3 && !same(turn.at, d.to))
      d.turn = undefined;
    const line = left - BEND - 1.5;
    // Whoever stands behind somebody cannot use it, and others can.
    if (blocked && line > 0 && turn && same(turn.at, d.to)) d.turn = undefined;
    if (d.turn || blocked) return Infinity;
    if (line > 3 + d.speed ** 2 / (2 * EASY)) return Infinity;
    const wish = { at: d.to, from: d.from, to: d.next };
    if (d.bold > 0 || this.list.every((o) => !o.turn || !same(o.turn.at, wish.at) || getAlong(o.turn, wish))) {
      d.turn = wish;
      return Infinity;
    }
    return slowFor(line, EASY);
  }
  /** Where to steer to, and how fast one may be there. */
  private way(d: CityDriver): { aim: Point; fast: number } {
    const look = 4 + Math.max(0, d.speed) * 0.45,
      { corner } = d;
    if (corner) {
      // On to the place of the curve that is nearest to the car
      const off = (t: number) => {
        const p = onCorner(corner, t);
        return Math.hypot(p.x - d.x, p.z - d.z);
      };
      while (corner.t < 1 && off(corner.t + 0.02) <= off(corner.t)) corner.t += 0.02;
      const t = corner.t + look / corner.long;
      if (t < 1) return { aim: onCorner(corner, t), fast: corner.fast };
      if (corner.t >= 0.98) d.corner = undefined;
      const { dx, dz } = this.lane(d, 0),
        more = (t - 1) * corner.long;
      return { aim: { x: corner.c.x + dx * more, z: corner.c.z + dz * more }, fast: corner.fast + 1.5 };
    }
    const l = this.lane(d, 0),
      left = (l.x - d.x) * l.dx + (l.z - d.z) * l.dz,
      next = this.bend(d, d.from, d.to, d.next),
      // Slower before the bend, and not in it
      fast = next ? Math.sqrt(next.fast ** 2 + 2 * EASY * Math.max(0, left - BEND - 1)) : Infinity;
    return {
      aim: { x: l.x - l.dx * (left - look), z: l.z - l.dz * (left - look) },
      fast: clamp(fast, 0, FAST * d.mood.pace),
    };
  }

  get cars(): readonly Driver[] {
    return this.list;
  }

  /** For another computer: every car, and the crossings of its way. */
  pack(): number[][] {
    return this.list.map((d) => [...d.pack(), ...d.from, ...d.to, ...d.next]);
  }
  follow(rows: readonly number[][]) {
    rows.forEach((row, i) => {
      const d = this.list[i],
        [a, b, c, e, f, g] = row.slice(9),
        way = [
          [a, b],
          [c, e],
          [f, g],
        ] as Crossing[];
      if (!d || row.length !== 15 || !way.every((n) => n.every(Number.isInteger) && inCity(n))) return;
      if (!d.follow(row)) return;
      if (!same(d.to, way[1])) d.corner = same(d.to, way[0]) ? this.bend(d, d.from, way[0], way[1]) : undefined;
      [d.from, d.to, d.next] = way;
    });
  }

  /**
   * `reckless` are cars that brake for nobody: police and thieves. Returns the car that the player touches.
   */
  update(
    dt: number,
    time: number,
    car: MovingBody,
    reckless: readonly Reckless[] = [],
    { others }: Company = ALONE,
  ): TrafficContact | undefined {
    let contact: TrafficContact | undefined;
    for (const d of this.list) {
      d.settle(dt);
      if (d.dizzy > 0) d.slide(dt);
      else {
        const end = this.lane(d, 0);
        // Where the bend to the next street begins
        if ((end.x - d.x) * end.dx + (end.z - d.z) * end.dz < BEND) {
          d.corner = this.bend(d, d.from, d.to, d.next);
          d.from = d.to;
          d.to = d.next;
          d.next = this.choose(d);
        }
        const { aim, fast } = this.way(d);
        const line = this.lane(d, 0),
          left = (line.x - d.x) * line.dx + (line.z - d.z) * line.dz;
        let want = d.behindAll(car, d.mood.room);
        for (const o of reckless) want = Math.min(want, d.behind(o, 9));
        for (const o of others) want = Math.min(want, d.behindAll(o, d.mood.room));
        d.bold = d.waiting > PATIENT ? BOLD : Math.max(0, d.bold - dt);
        if (!d.bold) for (const o of this.list) if (o !== d) want = Math.min(want, d.behind(o, d.mood.room));
        want = Math.min(want, fast, d.corner ? Infinity : this.agree(d, left, want < 0.5));
        d.waiting = want < 0.5 ? d.waiting + dt : Math.max(0, d.waiting - dt * 2);
        const { honks } = d.mood;
        if (d.waiting > honks && d.waiting - dt <= honks && Math.hypot(car.x - d.x, car.z - d.z) < 14)
          this.onHonk(d.x, d.z);
        // Until the bend is over, or from some metres before it
        d.indicates = d.corner
          ? signal({ at: d.from, from: d.corner.from, to: d.to })
          : left < SAYS
            ? signal({ at: d.to, from: d.from, to: d.next })
            : 0;
        d.drive(aim, want, dt);
      }
      for (const o of reckless) if (d.bumpedBy(o)) this.onHonk(d.x, d.z);
      for (const o of this.list) if (o !== d) d.part(o);
      contact = d.touch(car, contact);
      d.show(dt, time, Math.hypot(car.x - d.x, car.z - d.z), 260);
    }
    return contact;
  }
}
