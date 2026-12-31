import * as THREE from 'three';
import { clamp } from '../../core/math';
import { circlesOf } from '../../world/motion';
import { atHonkCity, BLOCKS, NETWORK, type Point, pathLength, roadAt, route } from '../../world/plan';
import { type Place, PoliceCar, SLOW } from './policeCar';
import type { Around, PlayerBody } from './roadCar';

/** Where a police car may come from: a crossing of the city, or anywhere on a road in the country. */
function startPoints(p: Point): (Point & { y: number })[] {
  const all: (Point & { y: number })[] = [];
  if (atHonkCity(p.x, p.z))
    for (let i = 0; i <= BLOCKS; i++) for (let j = 0; j <= BLOCKS; j++) all.push({ x: roadAt(i), y: 0, z: roadAt(j) });
  else
    for (const { road, points } of NETWORK.edges)
      if (road) for (const q of points) if (Math.abs(q.x - p.x) < 200 && Math.abs(q.z - p.z) < 200) all.push(q);
  if (all.length) return all;
  // Far out in the wild: from the nearest road, however far that is.
  const { edge, s } = NETWORK.nearest(p);
  return [NETWORK.along(edge, s)];
}

export type ChaseEvent = 'back' | 'lost' | 'caught' | 'found' | 'won' | undefined;

/** A chase against the clock, in seconds. */
export interface Hunt {
  left: number;
  readonly total: number;
}
/** Seconds of a head start, and of rest after the police have lost the player. */
const HEAD_START = 4,
  REST = 8;
/** After so many seconds the first, the second and the third car join in. */
const JOINS = [0, 18, 60];
/**
 * Each car can be shaken off: so many metres behind for some seconds, or stuck somewhere. Then it stays away for a
 * while. Tried out with a robot that drives like a person who is no expert: with the first car it wins more than half of the hunts of five
 * minutes, and only a fast car gets rid of all of them.
 */
const BEHIND = 45,
  BEHIND_SECONDS = 3,
  AWAY = 12;
/** They never come out of nowhere next to the player: at least so many metres away. */
const ENTRY = 70;
/** A car gets so many seconds to come close before it can be too far behind. */
const FIRST_LOOK = 8;
/**
 * Nobody wins by hiding: whoever stays within so many metres for so many seconds is found, wherever that is. There will
 * always be a roof, a hill or a yard that no police car can reach.
 */
const HIDING = { metres: 25, seconds: 20 };
/**
 * A police car so close to the middle of the player's car has a hold of it, also while both are driving. One alone does not stop anybody,
 * because nobody could keep that up for minutes, but two or three do after so many seconds. Shaken off, all of that time is there again soon.
 */
const GRIP = 5,
  GRIP_SECONDS = [Infinity, Infinity, 7, 4.5],
  LOOSE_SECONDS = 1;
/** Slower than this next to them, in m/s, for so many seconds: caught. Enough time for a small car to back out of a corner. */
const CREEPS = 3,
  PATIENCE = 3.5;
/** Metres to the player from which on they no longer keep to the roads. */
const CLOSE = 26;
/** Being stopped: the player's car brakes, stands for a moment between them, and after so many seconds it is over in any case. */
const ARREST = { stands: 1.6, longest: 6 };
/** Afterwards the police drive away. They are gone when nobody can see it so well any more. */
const GOING = { metres: 60, seconds: 9 };
/** Seconds between two cars that come at the same time, so that they do not come out of the same street as one. */
const APART = 3;

/**
 * The police of Honk City. They come only when somebody asks for a chase, and for as long as was agreed: first one car, later up to
 * three. They follow the roads until they are close. Whoever shakes them all off can rest for a moment, and then they are back. Whoever
 * does not shake them off when they are at the bumper is stopped.
 */
export class Police {
  readonly group = new THREE.Group();
  readonly cars = [new PoliceCar(0.35), new PoliceCar(0.6), new PoliceCar(0.5)];
  /** From the start until they have said what they had to say to somebody whom they caught. */
  active = false;
  /** Gone as soon as it is decided. */
  hunt?: Hunt;
  /** How close the police are to catching the player, 0..1. */
  caught = 0;
  /** So many of them are at the bumper now. Two or three hold a car together. */
  holding = 0;
  /** Caught: seconds since then, and seconds of standing. The player cannot drive as long as it goes on. */
  arrest?: { since: number; stood: number };
  /**
   * Set when these cars help the police of a game with others. Then the referee decides when it is over: nobody is won, caught or found here, and
   * all of them come one after the other. The number says how many.
   */
  helpers?: number;
  /** Seconds until those who drive home are gone. */
  private going = 0;
  private time = 0;
  /** What the cars around a slow player have agreed on. */
  private places = new Map<PoliceCar, Place>();
  /** Seconds until they are back. */
  private rest = 0;
  /** Where the player has been for some time, and for how long. */
  private spot = { x: 0, z: 0, seconds: 0 };

  constructor() {
    for (const c of this.cars) {
      c.visible = false;
      this.group.add(c.mesh.root);
    }
  }
  get nearest() {
    return this.active ? Math.min(...this.cars.filter((c) => c.visible).map((c) => c.distance)) : 999;
  }

  /** Everybody is gone at once. */
  stop() {
    this.end();
    for (const c of this.cars) c.visible = false;
  }
  /** The player is in the water, where it is easy to pick somebody up. Returns the hunt that ends with it. */
  fishOut(): Hunt | undefined {
    const { hunt } = this;
    this.leave();
    return hunt;
  }
  /** Everybody goes home, on wheels. */
  private leave() {
    this.end();
    this.going = GOING.seconds;
  }
  private end() {
    this.active = false;
    this.hunt = this.arrest = this.helpers = undefined;
    this.caught = this.going = this.holding = 0;
  }
  startHunt(seconds: number, headStart = HEAD_START) {
    this.stop();
    this.active = true;
    this.hunt = { left: seconds, total: seconds };
    this.time = 0;
    this.rest = headStart;
    this.spot = { x: 0, z: 0, seconds: 0 };
  }
  /** Some cars help to catch this player, until `sendHome`. */
  help(cars: number, headStart: number) {
    this.startHunt(Number.POSITIVE_INFINITY, headStart);
    this.helpers = cars;
  }
  /** Nobody is chased any more, and they drive away. */
  sendHome() {
    if (this.active) this.leave();
  }
  /** How nearly somebody who stays in one place is found, 0..1. */
  get found() {
    return this.hunt && !this.helpers ? Math.min(1, this.spot.seconds / HIDING.seconds) : 0;
  }
  private lookAround(p: PlayerBody, dt: number) {
    const { spot } = this;
    if (Math.hypot(p.x - spot.x, p.z - spot.z) > HIDING.metres) this.spot = { x: p.x, z: p.z, seconds: 0 };
    else spot.seconds += dt;
  }
  /** Whether it is time for a car that is not there yet. */
  private joins(i: number, { total, left }: Hunt) {
    const invited = this.helpers ? i < this.helpers : total - left > JOINS[i];
    return invited && this.time > i * APART && this.cars[i].away <= 0;
  }
  private enter(c: PoliceCar, p: PlayerBody) {
    let best = Infinity,
      { x, y, z } = p;
    for (const q of startPoints(p)) {
      const dx = q.x - p.x,
        dz = q.z - p.z,
        d = Math.hypot(dx, dz);
      if (d < ENTRY) continue;
      // Not where a colleague stands already
      if (this.cars.some((o) => o !== c && o.visible && Math.hypot(o.x - q.x, o.z - q.z) < 9)) continue;
      // They know where the player will be in some seconds: from behind they would never see a fast car again.
      const cost = Math.hypot(dx - p.vx * 4, dz - p.vz * 4) + Math.random() * 15;
      if (cost < best) {
        best = cost;
        ({ x, y, z } = q);
      }
    }
    const path = route({ x, z }, p),
      to = path[1] ?? p;
    c.place(x, z, Math.atan2(to.x - x, to.z - z), y);
    c.speed = Math.max(16, Math.hypot(p.vx, p.vz) * 0.8);
    c.arrive();
    c.distance = Math.hypot(x - p.x, z - p.z);
    c.visible = true;
  }

  update(dt: number, time: number, p: PlayerBody, around: Around): ChaseEvent {
    const speed = Math.hypot(p.vx, p.vz),
      { hunt } = this;
    if (this.arrest) this.standAround(this.arrest, dt, time, p, around);
    else if (this.going > 0) this.driveHome(dt, time, p, around);
    if (!hunt) return undefined;
    hunt.left -= dt;
    if (hunt.left <= 0) {
      this.leave();
      return 'won';
    }
    if (this.rest > 0) {
      this.rest -= dt;
      if (this.rest > 0) return undefined;
      this.time = 0;
      this.enter(this.cars[0], p);
      return 'back';
    }
    this.lookAround(p, dt);
    if (this.found >= 1) {
      this.leave();
      return 'found';
    }
    this.time += dt;
    for (const [i, c] of this.cars.entries()) {
      c.away -= dt;
      if (!c.visible && this.joins(i, hunt)) this.enter(c, p);
    }
    const places = this.sharePlaces(p);
    let touching = false,
      holding = 0;
    for (const [i, c] of this.cars.entries()) {
      if (!c.visible) continue;
      const d = Math.hypot(p.x - c.x, p.z - c.z),
        closer = c.distance - d;
      c.distance = d;
      c.here += dt;
      // Close by they come straight at you. Otherwise they keep to the roads.
      if (d < CLOSE) {
        const { aim, want } = c.chase(p, time, dt, places.get(c));
        c.drive(aim, want, dt, around, time);
      } else {
        c.forget();
        const path = route(c, p, { x: Math.sin(c.yaw), z: Math.cos(c.yaw) }),
          leaves = path.at(-2) ?? p,
          // The player is somewhere beside the road, and this is the nearest it gets on wheels: now straight on.
          beside = d < Math.hypot(p.x - leaves.x, p.z - leaves.z) + 12,
          aim = (!beside && path.find((q, k) => k > 0 && Math.hypot(q.x - c.x, q.z - c.z) > 11)) || p;
        // They catch up with somebody who dawdles. Faster than about 80 km/h they can be left behind by somebody who drives well.
        const want = clamp(speed * 0.66 + 5 + pathLength(path) * 0.03, 12, 34);
        c.drive(aim, want, dt, around, time);
      }
      c.flash(time + i);
      this.keepApart(c);
      // In the tunnel below the player it is close only on the map.
      const wrongFloor = Math.abs(c.y - p.y) > 8;
      if (d < BEHIND && !wrongFloor) c.behind = 0;
      // One that still comes closer has not lost anybody, however long the way is.
      else if (c.here > FIRST_LOOK && (wrongFloor || closer < dt)) c.behind += dt;
      if ((c.goesNowhere() && d > 8 && c.dizzy <= 0) || c.behind > BEHIND_SECONDS) {
        c.visible = false;
        c.away = AWAY;
      }
      if (Math.abs(c.y - p.y) > 4) continue;
      if (d < 7.5) touching = true;
      if (c.dizzy <= 0 && circlesOf(p).some((o) => Math.hypot(o.x - c.x, o.z - c.z) < GRIP)) holding++;
    }
    this.holding = holding;
    const change =
      touching && speed < CREEPS ? 1 / PATIENCE : holding > 1 ? 1 / GRIP_SECONDS[holding] : -1 / LOOSE_SECONDS;
    this.caught = this.helpers ? 0 : clamp(this.caught + change * dt, 0, 1);
    if (this.caught >= 1) {
      this.arrest = { since: 0, stood: 0 };
      this.hunt = undefined;
      return 'caught';
    }
    if (this.cars.some((c) => c.visible)) return undefined;
    this.caught = 0;
    this.rest = REST;
    return 'lost';
  }
  /**
   * Who goes where around a slow car. Two or more: the one that is ahead already to the front, the others to its sides. They keep to that as long as the same
   * cars are there: a car needs seconds to get to the other side, and with a new plan in every moment two of them would only change places for ever.
   */
  private sharePlaces(p: PlayerBody): Map<PoliceCar, Place> {
    const near = this.cars.filter((c) => c.visible && c.distance < CLOSE);
    // At speed nobody needs a place, and until the player is slow everything can have changed.
    if (near.length < 2 || Math.hypot(p.vx, p.vz) > SLOW) {
      this.places.clear();
      return this.places;
    }
    if (near.length === this.places.size && near.every((c) => this.places.has(c))) return this.places;
    const fx = Math.sin(p.yaw),
      fz = Math.cos(p.yaw),
      ahead = (c: PoliceCar) => (c.x - p.x) * fx + (c.z - p.z) * fz,
      left = (c: PoliceCar) => (c.x - p.x) * fz - (c.z - p.z) * fx,
      [first, a, b] = near.sort((c, d) => ahead(d) - ahead(c));
    // Of two on the same side the last one crosses over, behind the player.
    const side: Place = left(a) > 0 ? 'left' : 'right';
    this.places = new Map<PoliceCar, Place>([[first, 'front']]).set(a, side);
    if (b) this.places.set(b, side === 'left' ? 'right' : 'left');
    return this.places;
  }
  /** They stop beside the player, and drive on when they have said what they had to say. */
  private standAround(
    arrest: { since: number; stood: number },
    dt: number,
    time: number,
    p: PlayerBody,
    around: Around,
  ) {
    arrest.since += dt;
    if (Math.hypot(p.vx, p.vz) < 1) arrest.stood += dt;
    const places = this.sharePlaces(p);
    for (const [i, c] of this.cars.entries()) {
      if (!c.visible) continue;
      c.distance = Math.hypot(p.x - c.x, p.z - c.z);
      const { aim, want } = c.chase(p, time, dt, places.get(c));
      c.drive(aim, c.distance < 8 ? 0 : want, dt, around, time);
      c.flash(time + i);
      this.keepApart(c);
    }
    if (arrest.stood > ARREST.stands || arrest.since > ARREST.longest) this.leave();
  }
  private driveHome(dt: number, time: number, p: PlayerBody, around: Around) {
    this.going -= dt;
    for (const c of this.cars) {
      if (!c.visible) continue;
      c.distance = Math.hypot(p.x - c.x, p.z - c.z);
      if (this.going <= 0 || c.distance > GOING.metres) {
        c.visible = false;
        continue;
      }
      // Straight ahead along the road, or whichever way leads away from the player.
      const { edge, s } = NETWORK.nearest(c),
        here = NETWORK.along(edge, s),
        away = here.dx * (c.x - p.x) + here.dz * (c.z - p.z) < 0 ? -1 : 1,
        aim = {
          x: here.x + (here.dx * 14 - here.dz * edge.lane) * away,
          z: here.z + (here.dz * 14 + here.dx * edge.lane) * away,
        };
      c.drive(aim, 14, dt, around, time);
      this.keepApart(c);
    }
  }
  /** Colleagues do not drive through each other either: bumper to bumper, and the one behind brakes. */
  private keepApart(c: PoliceCar) {
    for (const o of this.cars) if (o !== c && o.visible) c.part(o);
  }
}
