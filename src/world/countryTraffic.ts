import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../core/math';
import { Driver, type TrafficContact } from './driver';
import type { MovingBody } from './motion';
import { atHonkCity, type Edge, land, NETWORK, type Node, type Point, type RoadKind } from './plan';

/** Cars appear and disappear this far from the player: near by only behind the back of the driver, and ahead where they are a dot. */
const APPEAR = [170, 345],
  AHEAD = 310,
  GONE = 400,
  SIGHT = 360;
/** Tracks and race courses have no traffic. */
const hasTraffic = (e: Edge) => !!e.road && e.road.kind !== 'dirt' && e.road.kind !== 'track';
/** How fast people drive on each kind of road, in metres a second. */
const FAST: Partial<Record<RoadKind, number>> = { road: 14.5, motorway: 27, slip: 13, village: 10, street: 10 };
/** How many cars there are for each kilometre of road around the player, on the land and in town. */
const PER_KILOMETRE = 5,
  PER_KILOMETRE_IN_TOWN = 11;

/** The end of the lane in front of a level crossing. `yaw` is where the drivers look who have to wait there. */
export interface Barrier extends Point {
  y: number;
  yaw: number;
}

/** After so many seconds a driver goes on although another one is in the way, or a jam at a junction would never end. */
const PATIENT = 5;
/** Nobody counts further than this. So two who wait for each other notice that there is no barrier. */
const LONGEST_QUEUE = 8;

class CountryDriver extends Driver {
  edge!: Edge;
  /** 1 from `edge.a` to `edge.b`, -1 back. */
  way: 1 | -1 = 1;
  /** Metres from `edge.a`. */
  s = 0;
  parked = true;
  /** Which one it is in the line in front of a barrier. 0 is in no line. */
  queue = 0;
}

/** Drivers on the free roads outside of the city. There are only a few: they are always where the player is. */
export class CountryTraffic {
  readonly group = new THREE.Group();
  private readonly list: CountryDriver[] = [];
  /** Roads near the player, renewed now and then. */
  private near: { edge: Edge; s: number }[] = [];
  /** How many cars belong on those roads. */
  private wanted = 0;
  private pause = 0;
  onHonk: (x: number, z: number) => void = () => {};

  constructor(count: number) {
    for (let i = 0; i < count; i++) {
      const d = new CountryDriver(i + 3);
      d.mesh.root.visible = false;
      this.group.add(d.mesh.root);
      this.list.push(d);
    }
  }
  get cars(): readonly Driver[] {
    return this.list.filter((d) => !d.parked);
  }

  /** Looks for places on roads where a car may appear. `yaw` is where the driver looks. */
  private survey(p: Point, yaw: number) {
    this.near = [];
    this.wanted = 0;
    for (const edge of NETWORK.edges) {
      if (!hasTraffic(edge)) continue;
      const calm = edge.road!.kind !== 'street' && edge.road!.kind !== 'lane',
        busy = (calm ? PER_KILOMETRE : PER_KILOMETRE_IN_TOWN) / 1000,
        metres = edge.length / (edge.points.length - 1);
      for (const q of edge.points) {
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        // Whoever sits in the car sees half a circle, when they turn their head a little.
        const seen = (q.x - p.x) * Math.sin(yaw) + (q.z - p.z) * Math.cos(yaw) > 0;
        if (d > APPEAR[0] && d < APPEAR[1] && q.s > 25 && q.s < edge.length - 25 && !atHonkCity(q.x, q.z)) {
          if (!seen || d > AHEAD) this.near.push({ edge, s: q.s });
          this.wanted += metres * busy;
        }
      }
    }
  }
  private appear(d: CountryDriver) {
    const { edge, s } = this.near[Math.floor(Math.random() * this.near.length)];
    d.edge = edge;
    d.way = edge.road!.oneWay || Math.random() < 0.5 ? 1 : -1;
    d.s = s;
    const at = this.lane(d, 0);
    if (this.list.some((o) => o !== d && !o.parked && Math.hypot(o.x - at.x, o.z - at.z) < 25)) return;
    Object.assign(d, { x: at.x, y: at.y, z: at.z, yaw: Math.atan2(at.dx, at.dz), speed: 8, dizzy: 0, waiting: 0 });
    d.mesh.repair();
    d.parked = false;
  }
  private park(d: CountryDriver) {
    d.parked = true;
    d.mesh.root.visible = false;
  }
  /** A point in the right lane, `ahead` metres further on. */
  private lane(d: CountryDriver, ahead: number) {
    const { x, y, z, dx, dz } = NETWORK.along(d.edge, clamp(d.s + ahead * d.way, 0, d.edge.length)),
      fx = dx * d.way,
      fz = dz * d.way,
      { lane } = d.edge;
    return { x: x - fz * lane, y, z: z + fx * lane, dx: fx, dz: fz };
  }
  /** At a junction: any road that has asphalt, but not the way back. */
  private turnOff(d: CountryDriver) {
    const node: Node = d.way > 0 ? d.edge.b : d.edge.a,
      // Not into a one-way street from its end
      roads = node.edges.filter((e) => e !== d.edge && hasTraffic(e) && !(e.road!.oneWay && e.a !== node));
    // The city has drivers of its own, and at the end of a road one turns around.
    if (!roads.length || node.crossing) {
      // Nobody turns around on a motorway: at the edge of the map the car is gone.
      if (d.edge.road!.oneWay) this.park(d);
      else d.way = d.way > 0 ? -1 : 1;
      return;
    }
    d.edge = roads[Math.floor(Math.random() * roads.length)];
    d.way = d.edge.a === node ? 1 : -1;
    d.s = d.way > 0 ? 0 : d.edge.length;
  }

  update(
    dt: number,
    time: number,
    car: MovingBody,
    reckless: readonly (Point & { y?: number })[] = [],
    yaw = Math.atan2(car.vx, car.vz),
    /** Barriers that are down. */
    closed: readonly Barrier[] = [],
  ): TrafficContact | undefined {
    this.pause -= dt;
    if (this.pause < 0) {
      this.pause = 1;
      this.survey(car, yaw);
      const idle = this.list.find((d) => d.parked);
      if (idle && this.near.length && this.cars.length < Math.max(1, Math.round(this.wanted))) this.appear(idle);
    }
    let contact: TrafficContact | undefined;
    for (const d of this.list) {
      if (d.parked) continue;
      const dist = Math.hypot(car.x - d.x, car.z - d.z);
      if (dist > GONE) {
        this.park(d);
        continue;
      }
      if (d.dizzy > 0) d.slide(dt);
      else this.drive(d, dt, car, reckless, closed);
      if (d.parked) continue;
      const steep =
        (land.height(d.x + Math.sin(d.yaw) * 1.5, d.z + Math.cos(d.yaw) * 1.5, d.y + 1.5) -
          land.height(d.x - Math.sin(d.yaw) * 1.5, d.z - Math.cos(d.yaw) * 1.5, d.y + 1.5)) /
        3;
      d.pitch = damp(d.pitch, -Math.atan(clamp(steep, -1, 1)), 10, dt);
      d.y = damp(d.y, land.height(d.x, d.z, d.y + 1.5), 18, dt);
      for (const o of reckless) if (d.bumpedBy(o)) this.onHonk(d.x, d.z);
      contact = d.touch(car, contact);
      d.show(dt, time, dist, SIGHT);
    }
    return contact;
  }
  private drive(
    d: CountryDriver,
    dt: number,
    car: MovingBody,
    reckless: readonly (Point & { y?: number })[],
    closed: readonly Barrier[],
  ) {
    // How far it really came along the road. Before the first and after the last point `lane` stays at that point.
    const here = this.lane(d, 0);
    d.s = clamp(d.s, 0, d.edge.length) + ((d.x - here.x) * here.dx + (d.z - here.z) * here.dz) * d.way;
    const left = d.way > 0 ? d.edge.length - d.s : d.s;
    if (left < 6) this.turnOff(d);
    if (d.parked) return;
    const turn = d.steer(this.lane(d, 6 + d.speed * 0.35), dt),
      later = this.lane(d, 10 + d.speed * 1.5),
      bend = Math.abs(wrapAngle(Math.atan2(later.dx, later.dz) - d.yaw)),
      fast = FAST[d.edge.road!.kind] ?? 6;
    let want = Math.min(fast, left < 22 ? 7 : Infinity, 5 + 9.5 / (1 + bend * 2.5) - Math.abs(turn) * 4);
    want = Math.max(2.5, want);
    want = Math.min(want, d.behindAll(car, 6.5));
    for (const o of reckless) want = Math.min(want, d.behind(o, 9));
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
        const stop = d.behind(o, 6.5);
        want = Math.min(want, stop);
        if (stop < 0.5 && o.queue && o.queue < LONGEST_QUEUE) d.queue ||= o.queue + 1;
      }
    // At a barrier one waits as long as it takes.
    if (d.queue) d.waiting = 0;
    else d.waiting = want < 0.5 ? d.waiting + dt : Math.max(0, d.waiting - dt * 2);
    if (d.waiting > 3 && d.waiting - dt <= 3 && Math.hypot(car.x - d.x, car.z - d.z) < 14) this.onHonk(d.x, d.z);
    d.speed = damp(d.speed, want, want < d.speed ? 4 : 0.9, dt);
    d.x += Math.sin(d.yaw) * d.speed * dt;
    d.z += Math.cos(d.yaw) * d.speed * dt;
  }
}
