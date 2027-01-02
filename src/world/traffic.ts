import * as THREE from 'three';
import { clamp, damp, lerp, makeRng, pick } from '../core/math';
import { ALONE, type Company, Driver, type Reckless, slowFor, type TrafficContact } from './driver';
import { circlesOf, type MovingBody, wholeOf } from './motion';
import { ASIDE, Errand, RETURNS, STAYS } from './parking';
import { BLOCK_HALF, BLOCKS, type Crossing, inCity, LANE, PITCH, type Point, roadAt } from './plan';
import { Zebras } from './zebras';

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
/** Seconds behind somebody who stands in the lane, before one looks for a way around, and how fast that is, in m/s. */
const LOOKS_FOR_A_WAY = 2.2,
  PASSES = 4.5;
/** So much more room is left behind somebody who stands: one has to be able to pull out. And metres of air beside them. */
const PULLS_OUT = 3.5,
  AIR = 0.9;
/** Metres to the left that one drives for somebody who stands so far left of the lane and is so wide, and up to how many nobody in the other lane minds. */
const needsFor = (off: number, r: number) => off + r + 1.1 + AIR,
  LITTLE = 1;
/** The other lane has to be free for so many metres behind whoever stands there, and the own one for so many. */
const ONCOMING = 48,
  BACK_IN = 13;
/** Metres from the middle of a crossing to that of its zebras, and from there to the nose of somebody who waits. */
const ZEBRA = PITCH / 2 - BLOCK_HALF + 2.5,
  LINE = 2.6;
/** Seconds between two times that somebody parks. */
const DRIVES = [90, 240] as const;
/** Somebody looks for a place so many metres before the next crossing, and this is where the places are. */
const SEARCHES = [48, 62] as const,
  PLACES = [32, 40] as const;
/** Somebody who stands there keeps a place for themselves, in metres from its middle. And a parked car that is pushed so far away does not stay. */
const TAKEN = 7.5,
  PUSHED = 1.5;
/** No place is so near to somebody else who parks, to a bus stop, or to where the player has to go, in metres. */
const CLEAR = 15;
/** Nobody pulls out in front of somebody who comes from behind and is so near, in metres. */
const COMES = 26;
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

/** Anybody on the road, as far as one sees how they move: traffic, players, police. */
interface Moves extends Point {
  vx?: number;
  vz?: number;
  yaw?: number;
  speed?: number;
}
/** How fast somebody drives in this direction, in m/s. */
const along = ({ vx, vz, yaw = 0, speed = 0 }: Moves, dx: number, dz: number) =>
  (vx ?? Math.sin(yaw) * speed) * dx + (vz ?? Math.cos(yaw) * speed) * dz;
const placeOf = ({ x, y, z, yaw }: Driver) => ({ x, y, z, yaw });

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
  /** It stands for somebody on foot, or behind a car that does. That is no jam, and nobody honks. */
  polite = false;
  /** Metres to the left of its own lane, on the way around somebody. */
  aside = 0;
  /** It has looked, the other lane was free, and now it is on the way around somebody who stands in its own. */
  passes = false;
  /** Where it is going to stand at the kerb: metres before the crossing ahead. And for how many seconds it stands there already. */
  spot?: number;
  parks?: number;
  /** Seconds until it wants to park. */
  wish = Infinity;
  /** What whoever drives it has to do while it stands there. */
  readonly errand = new Errand(this);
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
  /** For parking, so that nobody chooses other streets because of it. */
  private readonly dice = makeRng(67);
  /** Where the player has to go. Nobody parks there either. */
  goal?: Point;
  onHonk: (x: number, z: number) => void = () => {};

  constructor(
    count: number,
    private readonly zebras = new Zebras(0),
    /** Nobody parks there: bus stops, and gates. */
    private readonly keepClear: readonly Point[] = [],
  ) {
    for (let i = 0; i < count; i++) {
      const d = new CityDriver(i);
      this.group.add(d.mesh.root);
      d.next = this.choose(d);
      const p = this.lane(d, 25);
      d.x = p.x;
      d.z = p.z;
      d.yaw = Math.PI / 2;
      d.wish = this.dice() * DRIVES[1];
      this.list.push(d);
    }
  }

  /** Whoever gets out of these cars, for the crowd. */
  get errands(): readonly Errand[] {
    return this.list.map((d) => d.errand);
  }
  /** Looks for a place at the kerb when it is time, and stands there for a while. Returns how fast one may drive because of it. */
  private park(d: CityDriver, left: number, dt: number, leads: boolean, players: readonly Moves[]): number {
    const taken = (back: number) => {
      const { x, z } = this.lane(d, back);
      return players.some((o) => Math.hypot(o.x - x, o.z - z) < TAKEN);
    };
    if (d.parks !== undefined) {
      // Whoever drives it comes running, and then it drives off.
      const { x, z, dx, dz } = this.lane(d, d.spot ?? 0);
      if (Math.hypot(x - dz * ASIDE - d.x, z + dx * ASIDE - d.z) > PUSHED)
        d.parks = Math.max(d.parks, d.errand.out ? RETURNS : STAYS);
      // Whoever has got out has to be back. Then they wait until nobody comes from behind.
      if (d.parks < STAYS) d.parks = Math.min(STAYS, d.parks + (d.errand.late ? 0 : dt));
      else if (leads && [...this.list, ...players].every((o) => o === d || !this.comesBehind(o, d))) {
        d.parks = d.spot = undefined;
        d.wish = lerp(...DRIVES, this.dice());
        return Infinity;
      }
      return 0;
    }
    if (d.spot !== undefined) {
      const room = left - d.spot;
      // Bumped away from it, or past it, or somebody else was faster
      if (room < -3 || d.corner || taken(d.spot)) {
        d.spot = undefined;
        return Infinity;
      }
      if (room < 0.8 && Math.abs(d.speed) < 0.4) d.parks = 0;
      return room < 0.5 ? 0 : Math.max(0.8, slowFor(room, EASY / 2));
    }
    // Only where the traffic is driven, or all of them would want to park when another computer takes over.
    if (leads) d.wish -= dt;
    if (d.wish > 0 || !leads || d.corner || d.aside > 0.3 || left < SEARCHES[0] || left > SEARCHES[1]) return Infinity;
    const spot = lerp(...PLACES, this.dice()),
      { x, z } = this.lane(d, spot),
      busy = [...this.keepClear, ...(this.goal ? [this.goal] : []), ...this.list.filter((o) => o !== d && o.spot)];
    // Perhaps in the next street
    if (!taken(spot) && busy.every((o) => Math.hypot(o.x - x, o.z - z) > CLEAR)) d.spot = spot;
    return Infinity;
  }
  /** Whether `o` drives up to `d` in the same direction. */
  private comesBehind(o: Moves, d: CityDriver) {
    const { dx, dz } = this.lane(d, 0),
      [ax, az] = [o.x - d.x, o.z - d.z],
      back = -(ax * dx + az * dz);
    return back > -4 && back < COMES && Math.abs(ax * dz - az * dx) < 4 && along(o, dx, dz) > 1;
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
    const wish = { at: d.to, from: d.from, to: d.next },
      out = this.lane(d, 0, d.to, d.next);
    // Somebody crosses the street behind it: whoever drives on would stand in the middle of the crossing.
    if (this.zebras.on(d.to, d.next, out.dz ? -out.dz * LANE : out.dx * LANE).length) {
      d.polite = true;
      return slowFor(line, EASY);
    }
    if (d.bold > 0 || this.list.every((o) => !o.turn || !same(o.turn.at, wish.at) || getAlong(o.turn, wish))) {
      d.turn = wish;
      return Infinity;
    }
    return slowFor(line, EASY);
  }
  /** Whoever stands so far to the right only needs a little room, and nobody in the other lane minds. */
  private atKerb(d: CityDriver, body: MovingBody) {
    const l = this.lane(d, 0);
    return circlesOf(body).every((o) => needsFor((o.x - l.x) * l.dz - (o.z - l.z) * l.dx, o.r) < LITTLE);
  }
  /**
   * How far to the left of its lane somebody has to drive, to get around those who `stand` in it. 0 when there is nobody, or no way: in front of a crossing, or when
   * somebody comes the other way.
   */
  private around(d: CityDriver, left: number, stand: readonly MovingBody[], players: readonly Moves[]): number {
    if (d.corner) {
      d.passes = false;
      return 0;
    }
    const l = this.lane(d, 0),
      half = d.mesh.spec.length / 2,
      /** Metres ahead, and to the left of the own lane. */
      place = (o: Point) => ({
        ahead: (o.x - d.x) * l.dx + (o.z - d.z) * l.dz,
        off: (o.x - l.x) * l.dz - (o.z - l.z) * l.dx,
      });
    let needs = 0,
      last = 0,
      // For those at the kerb a little room is enough, and nobody in the other lane minds.
      little = 0;
    for (const o of stand.flatMap(circlesOf)) {
      const { ahead, off } = place(o);
      if (ahead < -half - o.r - 1 || ahead > 24 || Math.abs(off) > o.r + 1.3 + AIR) continue;
      const wide = needsFor(off, o.r);
      needs = Math.max(needs, wide);
      if (wide < LITTLE) little = Math.max(little, wide);
      last = Math.max(last, ahead);
    }
    if (needs < LITTLE) d.passes = false;
    if (needs < LITTLE || d.passes) return needs;
    if (d.waiting < LOOKS_FOR_A_WAY || needs > LANE * 2 + 1.4 || left - last < ZEBRA + BACK_IN) return little;
    d.passes = [...this.list, ...players].every((o) => {
      // Who stands is no danger, and is counted above when they are in the way.
      if (o === d || (players.includes(o) && Math.abs(along(o, l.dx, l.dz)) < 0.4)) return true;
      const { ahead, off } = place(o);
      return (
        ahead < -half ||
        ahead > last + ONCOMING ||
        off > LANE * 3 ||
        (off < LANE && ahead > last + BACK_IN) ||
        off < -LANE
      );
    });
    return d.passes ? needs : little;
  }
  /** Everybody waits for people on a zebra: before the crossing ahead, and behind the one where it has just been. */
  private letsCross(d: CityDriver, left: number): number {
    const { corner } = d,
      { dx, dz } = this.lane(d, 0),
      // To which side of the street its own lane is, as `OnFoot.off` counts
      lane = dz ? -dz * LANE : dx * LANE,
      past = corner ? BEND - (1 - corner.t) * corner.long : PITCH - left,
      nose = d.mesh.spec.length / 2 + LINE;
    let want = Infinity;
    for (const [at, to, metres] of [
      [d.to, d.from, left - ZEBRA],
      [d.from, d.to, ZEBRA - past],
    ] as const) {
      const room = metres - nose;
      // Too near to stop, and then quickly over it: whoever still looks sees the car.
      if (room < -1.5 || metres > 45) continue;
      const needs = d.speed ** 2 / (2 * EASY * 2);
      if (this.zebras.on(at, to, lane).some((p) => !p.looks || needs < room + 1))
        want = Math.min(want, slowFor(room, EASY));
    }
    return want;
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
      aim: { x: l.x - l.dx * (left - look) + l.dz * d.aside, z: l.z - l.dz * (left - look) - l.dx * d.aside },
      fast: clamp(fast, 0, d.aside > 1 ? PASSES : FAST * d.mood.pace),
    };
  }

  get cars(): readonly CityDriver[] {
    return this.list;
  }

  /** For another computer: every car, and the crossings of its way. */
  pack(): number[][] {
    return this.list.map((d) => [
      ...d.pack(),
      ...d.from,
      ...d.to,
      ...d.next,
      Math.round((d.spot ?? -1) * 10) / 10,
      Math.round((d.parks ?? -1) * 10) / 10,
    ]);
  }
  follow(rows: readonly number[][]) {
    rows.forEach((row, i) => {
      const d = this.list[i],
        [a, b, c, e, f, g, spot, parks] = row.slice(9),
        way = [
          [a, b],
          [c, e],
          [f, g],
        ] as Crossing[];
      if (!d || row.length !== 17 || !way.every((n) => n.every(Number.isInteger) && inCity(n))) return;
      if (!d.follow(row)) return;
      if (!same(d.to, way[1])) d.corner = same(d.to, way[0]) ? this.bend(d, d.from, way[0], way[1]) : undefined;
      [d.from, d.to, d.next] = way;
      d.spot = spot >= 0 && spot < PITCH ? spot : undefined;
      d.parks = parks >= 0 && d.spot !== undefined ? Math.min(parks, STAYS) : undefined;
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
    { others, leads }: Company = ALONE,
  ): TrafficContact | undefined {
    let contact: TrafficContact | undefined;
    const stand = [car, ...others].filter((o) => Math.hypot(o.vx, o.vz) < 0.4 && Math.abs(o.y) < 2);
    const players: readonly Moves[] = [car, ...others, ...reckless],
      parked = this.list.filter((d) => d.parks !== undefined);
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
        const line = this.lane(d, 0),
          left = (line.x - d.x) * line.dx + (line.z - d.z) * line.dz,
          waits = this.park(d, left, dt, leads, players),
          kerb = d.spot !== undefined && left - d.spot < 16,
          side = kerb
            ? -ASIDE
            : this.around(
                d,
                left,
                [
                  ...stand,
                  ...parked.filter((o) => o !== d).map((o) => wholeOf(o.mesh.spec, { ...placeOf(o), vx: 0, vz: 0 })),
                ],
                players,
              );
        if (kerb) d.passes = false;
        d.aside = damp(d.aside, side, side ? 3 : 1.6, dt);
        const { aim, fast } = this.way(d),
          // Whoever goes around somebody has seen them.
          room = (o: MovingBody) =>
            stand.includes(o) && (d.passes || this.atKerb(d, o))
              ? Infinity
              : d.behindAll(o, d.mood.room + (stand.includes(o) ? PULLS_OUT : 0));
        let want = room(car);
        for (const o of reckless) want = Math.min(want, d.behind(o, 9));
        for (const o of others) want = Math.min(want, room(o));
        d.bold = d.waiting > PATIENT ? BOLD : Math.max(0, d.bold - dt);
        if (!d.bold) for (const o of this.list) if (o !== d) want = Math.min(want, d.behind(o, d.mood.room));
        const foot = this.letsCross(d, left);
        d.polite = foot < 0.5 || this.list.some((o) => o !== d && o.polite && d.behind(o, d.mood.room) < 0.5);
        want = Math.min(want, fast, foot, d.corner ? Infinity : this.agree(d, left, want < 0.5));
        want = Math.min(want, waits);
        d.polite ||= d.spot !== undefined;
        d.waiting = want < 0.5 ? d.waiting + (d.polite ? 0 : dt) : Math.max(0, d.waiting - dt * 2);
        const { honks } = d.mood;
        if (d.waiting > honks && d.waiting - dt <= honks && Math.hypot(car.x - d.x, car.z - d.z) < 14)
          this.onHonk(d.x, d.z);
        // Until the bend is over, or from some metres before it
        d.indicates = d.corner
          ? signal({ at: d.from, from: d.corner.from, to: d.to })
          : left < SAYS
            ? signal({ at: d.to, from: d.from, to: d.next })
            : 0;
        if (d.parks !== undefined) d.indicates = d.parks < STAYS - 2 ? 0 : 1;
        else if (d.spot !== undefined) d.indicates = -1;
        d.mesh.driverless = d.errand.out;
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
