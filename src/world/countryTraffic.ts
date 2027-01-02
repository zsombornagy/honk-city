import * as THREE from 'three';
import { clamp, wrapAngle } from '../core/math';
import type { Ground } from '../vehicles/carPhysics';
import { ALONE, type Company, Driver, type Reckless, type TrafficContact, type Traveller } from './driver';
import type { MovingBody } from './motion';
import { atHonkCity, type Edge, land, NETWORK, type Node, type Point, type RoadKind, THIRD_LANE } from './plan';

/** Cars appear and disappear this far from the player: near by only behind the back of the driver, and ahead where they are a dot. */
const APPEAR = [170, 345],
  AHEAD = 310,
  GONE = 400,
  SIGHT = 360;
/** Tracks and race courses have no traffic. */
const hasTraffic = (e: Edge) => !!e.road && e.road.kind !== 'dirt' && e.road.kind !== 'track';
/** How fast people drive on each kind of road, in metres a second. */
const FAST: Partial<Record<RoadKind, number>> = {
  road: 14.5,
  motorway: 27,
  highway: 30,
  slip: 13,
  village: 10,
  street: 10,
};
/** How many cars there are for each kilometre of road around the player, on the land and in town. */
const PER_KILOMETRE = 5,
  PER_KILOMETRE_IN_TOWN = 11,
  /** All of them drive in the same direction, and the player passes them all. */
  PER_KILOMETRE_OF_HIGHWAY = 18;
/** Seconds between two looks for a place where a car may appear. On the highway the next kilometre is there in a moment. */
const LOOKS = 1,
  LOOKS_WHEN_FAST = 0.3,
  /** m/s */
  FAST_PLAYER = 38,
  /** Metres behind such a player after which a car on the highway is gone. It is needed again in front. */
  LEFT_BEHIND = 190;

/** The end of the lane in front of a level crossing. `yaw` is where the drivers look who have to wait there. */
export interface Barrier extends Point {
  y: number;
  yaw: number;
}

/** After so many seconds a driver goes on although another one is in the way, or a jam at a junction would never end. */
const PATIENT = 5;
/** Metres before a junction at which people say where they turn. */
const SAYS = 45;
/** Nobody counts further than this. So two who wait for each other notice that there is no barrier. */
const LONGEST_QUEUE = 8;

/** The roads of one sort around one player. The highway is a sort of its own: it wants many cars, and the lane beside it does not. */
interface Around {
  near: { edge: Edge; s: number }[];
  /** How many cars belong on them, and how many are there. */
  wanted: number;
  there: number;
}
/** Which of them is the nearest one. */
function nearest(all: readonly Point[], { x, z }: Point): number {
  let best = 0,
    least = Infinity;
  all.forEach((p, i) => {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < least) [best, least] = [i, d];
  });
  return best;
}

/** The right lane, the one beside it, and now and then the next one. The left lane is for those who are really fast. */
const LANES = [
  [THIRD_LANE * 3, 0.8],
  [THIRD_LANE, 0.95],
  [THIRD_LANE * 3, 0.86],
  [-THIRD_LANE, 1.1],
  [THIRD_LANE, 1],
] as const;

/** The roads of the island: always asphalt, and with hills. A little higher than the wheels, or a bridge would be the ground below it. */
const LAND: Ground = {
  height: (x, z, y) => land.height(x, z, y === undefined ? undefined : y + 1.5),
  surface: () => 'road',
  hilly: () => true,
};

class CountryDriver extends Driver {
  edge!: Edge;
  /** 1 from `edge.a` to `edge.b`, -1 back. */
  way: 1 | -1 = 1;
  /** Metres from `edge.a`. */
  s = 0;
  parked = true;
  /** Which one it is in the line in front of a barrier. 0 is in no line. */
  queue = 0;
  /** What the indicator has said last. */
  says = 0;
  /** On the highway: metres from the middle to the lane of this driver, and how much of the speed there is enough for them. Further to the left one is faster. */
  readonly highwayLane: number;
  readonly hurry: number;

  constructor(number: number) {
    super(number, LAND);
    [this.highwayLane, this.hurry] = LANES[number % LANES.length];
  }
}

/** Drivers on the free roads outside of the city. There are only a few: they are always where the player is. */
export class CountryTraffic {
  readonly group = new THREE.Group();
  private readonly list: CountryDriver[] = [];
  /** Where the next car may appear, renewed now and then. Empty when there are enough. */
  private near: Around['near'] = [];
  private pause = 0;
  onHonk: (x: number, z: number) => void = () => {};

  constructor(count: number) {
    this.grow(count);
  }
  /** At least so many cars. When several people play, each of them wants some around. */
  grow(count: number) {
    for (let i = this.list.length; i < count; i++) {
      const d = new CountryDriver(i + 3);
      d.mesh.root.visible = false;
      this.group.add(d.mesh.root);
      this.list.push(d);
    }
  }
  get cars(): readonly Driver[] {
    return this.list.filter((d) => !d.parked);
  }
  /** All of them, also those that are not there at the moment: the number of a car is its place in this list. */
  get everyCar(): readonly CountryDriver[] {
    return this.list;
  }

  /** For another computer: every car and where it is on its road. An empty row is a car that is not there. */
  pack(): number[][] {
    return this.list.map((d) => (d.parked ? [] : [...d.pack(), d.edge.id, d.way, Math.round(d.s * 10) / 10]));
  }
  follow(rows: readonly number[][]) {
    this.grow(rows.length);
    // Left over from a larger room, or from playing alone: the other one does not know these.
    for (const d of this.list.slice(rows.length)) if (!d.parked) this.park(d);
    rows.forEach((row, i) => {
      const d = this.list[i],
        [id, way, s] = row.slice(9),
        edge = NETWORK.edges[id];
      if (!row.length) {
        if (!d.parked) this.park(d);
        return;
      }
      if (row.length !== 12 || !edge?.road) return;
      // Whatever it was before, somewhere else
      if (d.parked) {
        d.mesh.repair();
        d.visit = {};
      }
      if (!d.follow(row)) return;
      Object.assign(d, { edge, way: way < 0 ? -1 : 1, s: clamp(s, 0, edge.length), parked: false });
    });
  }

  /** Looks for places on roads where a car may appear. `yaw` is where the driver looks. */
  private survey(p: Traveller, yaw: number, others: readonly Traveller[]) {
    const everybody = [p, ...others],
      fresh = (): Around => ({ near: [], wanted: 0, there: 0 }),
      around = everybody.map(() => ({ road: fresh(), highway: fresh() })),
      /** Metres that a place on the highway is ahead of somebody who is faster than everybody there. They never see who comes from behind. */
      ahead = (who: number, q: Point) => {
        const { x, z, vx = 0, vz = 0 } = everybody[who],
          v = Math.hypot(vx, vz);
        return v > FAST_PLAYER ? ((q.x - x) * vx + (q.z - z) * vz) / v : undefined;
      };
    for (const edge of NETWORK.edges) {
      if (!hasTraffic(edge)) continue;
      const { kind } = edge.road!,
        highway = kind === 'highway',
        calm = kind !== 'street' && kind !== 'lane',
        busy = (highway ? PER_KILOMETRE_OF_HIGHWAY : calm ? PER_KILOMETRE : PER_KILOMETRE_IN_TOWN) / 1000,
        metres = edge.length / (edge.points.length - 1);
      for (const q of edge.points) {
        const who = nearest(everybody, q),
          d = Math.hypot(q.x - everybody[who].x, q.z - everybody[who].z),
          front = highway ? ahead(who, q) : undefined,
          at = around[who][highway ? 'highway' : 'road'];
        if (d >= APPEAR[1] || atHonkCity(q.x, q.z)) continue;
        if (front === undefined ? d > APPEAR[0] : front > 0) at.wanted += metres * busy;
        if (d <= APPEAR[0] || q.s <= 25 || q.s >= edge.length - 25) continue;
        // Whoever sits in the car sees half a circle, when they turn their head a little.
        const seen = (q.x - p.x) * Math.sin(yaw) + (q.z - p.z) * Math.cos(yaw) > 0;
        // Where the others look is not known here, so for them a car always appears far away.
        if (front === undefined ? d > AHEAD || (!seen && who === 0) : front > AHEAD - 60 && d > AHEAD)
          at.near.push({ edge, s: q.s });
      }
    }
    for (const c of this.list) {
      if (c.parked) continue;
      const who = nearest(everybody, c),
        highway = c.edge.road!.kind === 'highway';
      // Whoever is behind somebody so fast is of no use to them any more.
      if (!highway || (ahead(who, c) ?? 1) > 0) around[who][highway ? 'highway' : 'road'].there++;
    }
    // Everybody has a number of cars of their own. With one number for all, a player with many roads around would get every car, and the friend
    // in the hills none. So it is the turn of whoever has the smallest part of what they should have.
    let least = 1;
    this.near = [];
    for (const { road, highway } of around)
      for (const at of [road, highway]) {
        const wanted = at === road ? Math.max(1, Math.round(at.wanted)) : Math.round(at.wanted),
          part = at.there / wanted;
        if (!at.near.length || at.there >= wanted || part >= least) continue;
        least = part;
        this.near = at.near;
      }
  }
  private appear(d: CountryDriver) {
    const { edge, s } = this.near[Math.floor(Math.random() * this.near.length)];
    d.edge = edge;
    d.way = edge.road!.oneWay || Math.random() < 0.5 ? 1 : -1;
    d.s = s;
    const at = this.lane(d, 0);
    if (this.list.some((o) => o !== d && !o.parked && Math.hypot(o.x - at.x, o.z - at.z) < 25)) return;
    Object.assign(d, {
      x: at.x,
      y: at.y,
      z: at.z,
      yaw: Math.atan2(at.dx, at.dz),
      speed: edge.road!.kind === 'highway' ? 24 : 8,
      dizzy: 0,
      waiting: 0,
    });
    d.mesh.repair();
    d.parked = false;
    d.visit = {};
  }
  private park(d: CountryDriver) {
    d.parked = true;
    d.mesh.root.visible = false;
  }
  /** So far away, or so far behind somebody who is much faster, that it is not missed. */
  private leaves(d: CountryDriver, { x, z, vx = 0, vz = 0 }: Traveller) {
    const far = Math.hypot(x - d.x, z - d.z);
    if (far > GONE) return true;
    return (
      far > LEFT_BEHIND &&
      d.edge.road!.kind === 'highway' &&
      Math.hypot(vx, vz) > FAST_PLAYER &&
      (d.x - x) * vx + (d.z - z) * vz < 0
    );
  }
  /** A point in the right lane, `ahead` metres further on. */
  private lane(d: CountryDriver, ahead: number) {
    const { x, y, z, dx, dz } = NETWORK.along(d.edge, clamp(d.s + ahead * d.way, 0, d.edge.length)),
      fx = dx * d.way,
      fz = dz * d.way,
      lane = d.edge.road!.kind === 'highway' ? d.highwayLane : d.edge.lane;
    return { x: x - fz * lane, y, z: z + fx * lane, dx: fx, dz: fz };
  }
  /**
   * Where somebody goes on at the next junction: any road that has asphalt, but not the way back. Nothing when there is none. Long before it is the same as at the junction,
   * and the same on every computer: so it can be told by an indicator.
   */
  private goesOn(d: CountryDriver): { node: Node; edge?: Edge } {
    const node: Node = d.way > 0 ? d.edge.b : d.edge.a;
    // Not into a one-way street from its end
    let roads = node.edges.filter((e) => e !== d.edge && hasTraffic(e) && !(e.road!.oneWay && e.a !== node));
    // Whoever is on the highway stays there: at that speed nobody takes an exit.
    const on = d.edge.road!.kind === 'highway' ? roads.filter((e) => e.road!.kind === 'highway') : [];
    if (on.length) roads = on;
    // The city has drivers of its own.
    if (!roads.length || node.crossing) return { node };
    return { node, edge: roads[(d.edge.id * 7 + this.list.indexOf(d) * 5 + node.edges.length) % roads.length] };
  }
  private turnOff(d: CountryDriver) {
    const { node, edge } = this.goesOn(d);
    if (!edge) {
      // At the end of a road one turns around. But nobody does that on a motorway: at the edge of the map the car is gone.
      if (d.edge.road!.oneWay) this.park(d);
      else d.way = d.way > 0 ? -1 : 1;
      return;
    }
    d.edge = edge;
    d.way = edge.a === node ? 1 : -1;
    d.s = d.way > 0 ? 0 : edge.length;
  }
  /** What the indicator says, `left` metres before the junction. Where the road only goes on there is nothing to say. */
  private signal(d: CountryDriver, left: number): -1 | 0 | 1 {
    if (left > SAYS) return 0;
    const { node, edge } = this.goesOn(d);
    if (!edge || node.edges.length < 3) return 0;
    const now = this.lane(d, left),
      way = edge.a === node ? 1 : -1,
      then = NETWORK.along(edge, way > 0 ? Math.min(12, edge.length) : Math.max(0, edge.length - 12)),
      turn = now.dz * then.dx * way - now.dx * then.dz * way;
    return Math.abs(turn) < 0.35 ? 0 : turn > 0 ? 1 : -1;
  }

  update(
    dt: number,
    time: number,
    car: MovingBody,
    reckless: readonly Reckless[] = [],
    yaw = Math.atan2(car.vx, car.vz),
    /** Barriers that are down. */
    closed: readonly Barrier[] = [],
    { others, around, leads }: Company = ALONE,
  ): TrafficContact | undefined {
    this.pause -= dt;
    if (this.pause < 0 && leads) {
      const fast = [car, ...around].some(({ vx = 0, vz = 0 }) => Math.hypot(vx, vz) > FAST_PLAYER);
      this.pause = fast ? LOOKS_WHEN_FAST : LOOKS;
      this.survey(car, yaw, around);
      const idle = this.list.find((d) => d.parked);
      if (idle && this.near.length) this.appear(idle);
    }
    let contact: TrafficContact | undefined;
    for (const d of this.list) {
      if (d.parked) continue;
      const dist = Math.hypot(car.x - d.x, car.z - d.z);
      if (leads && [car, ...around].every((o) => this.leaves(d, o))) {
        this.park(d);
        continue;
      }
      d.settle(dt);
      if (d.dizzy > 0) d.slide(dt);
      else this.drive(d, dt, car, reckless, closed, others);
      if (d.parked) continue;
      for (const o of reckless) if (d.bumpedBy(o)) this.onHonk(d.x, d.z);
      for (const o of this.list) if (o !== d && !o.parked) d.part(o);
      contact = d.touch(car, contact);
      d.show(dt, time, dist, SIGHT);
    }
    return contact;
  }
  private drive(
    d: CountryDriver,
    dt: number,
    car: MovingBody,
    reckless: readonly Reckless[],
    closed: readonly Barrier[],
    others: readonly MovingBody[],
  ) {
    // How far it really came along the road. Before the first and after the last point `lane` stays at that point.
    const here = this.lane(d, 0);
    d.s = clamp(d.s, 0, d.edge.length) + ((d.x - here.x) * here.dx + (d.z - here.z) * here.dz) * d.way;
    const left = d.way > 0 ? d.edge.length - d.s : d.s;
    if (left < 6) this.turnOff(d);
    if (d.parked) return;
    // For a moment after the junction as well, until the car is straight again
    const says = this.signal(d, left);
    if (left >= 6) d.says = says || d.says * Number(Math.abs(wrapAngle(Math.atan2(here.dx, here.dz) - d.yaw)) > 0.12);
    d.indicates = Math.sign(d.says) as -1 | 0 | 1;
    const aim = this.lane(d, 6 + Math.max(0, d.speed) * 0.35),
      turn = wrapAngle(Math.atan2(aim.x - d.x, aim.z - d.z) - d.yaw),
      later = this.lane(d, 10 + d.speed * 1.5),
      bend = Math.abs(wrapAngle(Math.atan2(later.dx, later.dz) - d.yaw)),
      fast = (FAST[d.edge.road!.kind] ?? 6) * (d.edge.road!.kind === 'highway' ? d.hurry : d.mood.pace);
    const highway = d.edge.road!.kind === 'highway',
      // On a straight road as fast as it allows, in a bend slower. Nobody leaves the highway, so nobody brakes for its exits.
      straight = Math.max(14.5, fast);
    let want = Math.min(
      fast,
      left < 22 && !highway ? 7 : Infinity,
      5 + (straight - 5) / (1 + bend * 2.5) - Math.abs(turn) * 4,
    );
    want = Math.max(2.5, want);
    want = Math.min(want, d.behindAll(car, d.mood.room));
    for (const o of reckless) want = Math.min(want, d.behind(o, 9));
    for (const o of others) want = Math.min(want, d.behindAll(o, d.mood.room));
    // Only for who comes from this side: the other way around it is behind the rails, and there one may not stop.
    d.queue = 0;
    for (const b of closed)
      if (Math.cos(d.yaw - b.yaw) > 0) {
        const stop = d.behind(b, 3.4);
        want = Math.min(want, stop);
        if (stop < 0.5) d.queue = 1;
      }
    if (d.waiting < PATIENT)
      for (const o of this.list) {
        if (o === d || o.parked) continue;
        const stop = d.behind(o, d.mood.room);
        want = Math.min(want, stop);
        // Whoever stands in front of a barrier comes to no crossing for a while.
        if (o.edge !== d.edge && !o.queue) want = Math.min(want, d.givesWay(o));
        if (stop < 0.5 && o.queue && o.queue < LONGEST_QUEUE) d.queue ||= o.queue + 1;
      }
    // At a barrier one waits as long as it takes.
    if (d.queue) d.waiting = 0;
    else d.waiting = want < 0.5 ? d.waiting + dt : Math.max(0, d.waiting - dt * 2);
    const { honks } = d.mood;
    if (d.waiting > honks && d.waiting - dt <= honks && Math.hypot(car.x - d.x, car.z - d.z) < 14)
      this.onHonk(d.x, d.z);
    d.drive(aim, want, dt);
  }
}
