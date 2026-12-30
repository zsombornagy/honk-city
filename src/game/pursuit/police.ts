import * as THREE from 'three';
import { clamp } from '../../core/math';
import { circlesOf } from '../../world/motion';
import { atHonkCity, BLOCKS, inTownTraffic, NETWORK, type Point, pathLength, roadAt, route } from '../../world/plan';
import { type Place, PoliceCar } from './policeCar';
import type { Around, PlayerBody } from './roadCar';

/** Faster than this in town and the police want a word: 90 km/h. */
export const SPEED_LIMIT = 25;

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

/** The last four only happen in a hunt. */
export type ChaseEvent = 'start' | 'escaped' | 'bored' | 'caught' | 'lost' | 'back' | 'found' | 'won' | undefined;

/** A chase against the clock, in seconds. */
export interface Hunt {
  left: number;
  readonly total: number;
}
/** In a hunt: seconds of a head start, and of rest after the police have lost the player. */
const HEAD_START = 4,
  REST = 8;
/** In a hunt: after so many seconds the first, the second and the third car join in. */
const JOINS = [0, 18, 60];
/**
 * In a hunt each car can be shaken off: so many metres behind for some seconds, or stuck somewhere. Then it stays away for a
 * while. Tried out with a robot that drives like a person who is no expert: with the first car it wins more than half of the hunts of five
 * minutes, and only a fast car gets rid of all of them.
 */
const BEHIND = 45,
  BEHIND_SECONDS = 3,
  AWAY = 12;
/** A car gets so many seconds to come close before it can be too far behind. */
const FIRST_LOOK = 8;
/**
 * In a hunt nobody wins by hiding: whoever stays within so many metres for so many seconds is found, wherever that is. There will
 * always be a roof, a hill or a yard that no police car can reach.
 */
const HIDING = { metres: 25, seconds: 20 };
/** Seconds after which the police lose interest in the usual chase. */
const LONGEST = 60;
/**
 * In the usual chase: a police car so close to the middle of the player's car has got it, also while both are driving. Somebody
 * who shakes it off in between has all the time again after a while. In seconds.
 */
const GRIP = 5,
  GRIP_SECONDS = 6,
  LOOSE_SECONDS = 2,
  /** In a hunt one is free again sooner, because there it happens often. */
  HUNT_LOOSE_SECONDS = 1;
/** Metres to the player from which on they no longer keep to the roads. */
const CLOSE = 26;
/** The same in a hunt, which lasts for minutes: one alone does not hold anybody, but two or three do. */
const HUNT_GRIP_SECONDS = [Infinity, Infinity, 7, 4.5];
/** Being stopped: the player's car brakes, stands for a moment between them, and after so many seconds it is over in any case. */
const ARREST = { stands: 1.6, longest: 6 };
/** Afterwards the police drive away. They are gone when nobody can see it so well any more. */
const GOING = { metres: 60, seconds: 9 };
/** Seconds between two cars that come at the same time, so that they do not come out of the same street as one. */
const APART = 3;

/**
 * The police of Honk City. Driving too fast in town for a moment brings one car, later a second one. They
 * follow the roads until they are close. Out of their sight for some seconds, or simply for long enough, and
 * they give up. Whoever does not shake them off when they are at the bumper is stopped, and pays a few coins.
 *
 * In a hunt they never give up. Whoever gets out of their sight can rest for a moment, and then they are back.
 */
export class Police {
  readonly group = new THREE.Group();
  /** The third one only comes in a hunt. */
  readonly cars = [new PoliceCar(0.35), new PoliceCar(0.6), new PoliceCar(0.5)];
  active = false;
  hunt?: Hunt;
  /** How close the player is to getting away, 0..1. */
  escaped = 0;
  /** How close the police are to catching the player, 0..1. */
  caught = 0;
  /** So many of them are at the bumper now. Two or three hold a car together. */
  holding = 0;
  /** Caught: seconds since then, and seconds of standing. The player cannot drive as long as it goes on. */
  arrest?: { since: number; stood: number };
  /** Seconds until those who drive home are gone. */
  private going = 0;
  /** Seconds of driving too fast. */
  private speeding = 0;
  private time = 0;
  private afterHunt = false;
  /** Seconds until they get interested again. */
  private calm = 0;
  /** In a hunt: seconds until they are back. */
  private rest = 0;
  /** In a hunt: where the player has been for some time, and for how long. */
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
    // After a hunt the player is still fast, and has earned some peace.
    this.calm = this.hunt || this.afterHunt ? 20 : 8;
    this.afterHunt = false;
    this.hunt = this.arrest = undefined;
    this.speeding = this.escaped = this.caught = this.going = this.holding = 0;
  }
  call(p: PlayerBody) {
    this.stop();
    this.calm = 0;
    this.active = true;
    this.time = this.escaped = this.caught = 0;
    this.enter(this.cars[0], p);
  }
  startHunt(seconds: number) {
    this.stop();
    this.active = true;
    this.hunt = { left: seconds, total: seconds };
    this.time = 0;
    this.rest = HEAD_START;
    this.spot = { x: 0, z: 0, seconds: 0 };
  }
  /** In a hunt: how nearly somebody who stays in one place is found, 0..1. */
  get found() {
    return this.hunt ? Math.min(1, this.spot.seconds / HIDING.seconds) : 0;
  }
  private lookAround(p: PlayerBody, dt: number) {
    const { spot } = this;
    if (Math.hypot(p.x - spot.x, p.z - spot.z) > HIDING.metres) this.spot = { x: p.x, z: p.z, seconds: 0 };
    else spot.seconds += dt;
  }
  /** Whether it is time for a car that is not there yet. */
  private joins(i: number) {
    if (!this.hunt) return i === 1 && this.time > 18;
    return this.hunt.total - this.hunt.left > JOINS[i] && this.time > i * APART && this.cars[i].away <= 0;
  }
  private enter(c: PoliceCar, p: PlayerBody) {
    const { hunt } = this,
      far = hunt ? 70 : 40;
    let best = Infinity,
      { x, y, z } = p;
    for (const q of startPoints(p)) {
      const dx = q.x - p.x,
        dz = q.z - p.z,
        d = Math.hypot(dx, dz);
      if (d < far) continue;
      // Out of a side street behind the player. In a hunt they know where the player will be in some seconds: from
      // behind they would never see a fast car again.
      const way = hunt
        ? Math.hypot(dx - p.vx * 4, dz - p.vz * 4)
        : d + (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) * 0.8;
      const cost = way + Math.random() * 15;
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

  update(dt: number, time: number, p: PlayerBody, around: Around, limitApplies: boolean): ChaseEvent {
    const speed = Math.hypot(p.vx, p.vz);
    if (!this.active) {
      if (this.going > 0) this.driveHome(dt, time, p, around);
      this.calm -= dt;
      this.speeding =
        limitApplies && speed > SPEED_LIMIT && inTownTraffic(p.x, p.z)
          ? this.speeding + dt
          : Math.max(0, this.speeding - dt * 2);
      if (this.speeding < 1.2 || this.calm > 0) return undefined;
      this.call(p);
      return 'start';
    }
    if (this.arrest) {
      this.standAround(this.arrest, dt, time, p, around);
      return undefined;
    }
    const { hunt } = this;
    if (hunt) {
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
    }
    this.time += dt;
    for (const [i, c] of this.cars.entries()) {
      c.away -= dt;
      if (!c.visible && this.joins(i)) this.enter(c, p);
    }
    const places = this.sharePlaces(p);
    let near = Infinity,
      touching = false,
      holding = 0;
    for (const [i, c] of this.cars.entries()) {
      if (!c.visible) continue;
      const d = Math.hypot(p.x - c.x, p.z - c.z),
        closer = c.distance - d;
      c.distance = d;
      c.here += dt;
      near = Math.min(near, d);
      // Close by they come straight at you. Otherwise they keep to the roads.
      if (d < CLOSE) {
        const { aim, want } = c.chase(p, time, dt, places.get(c));
        c.drive(aim, want, dt, around, time);
      } else {
        c.forget();
        const path = route(c, p, { x: Math.sin(c.yaw), z: Math.cos(c.yaw) }),
          leaves = path.at(-2) ?? p,
          // The player is somewhere beside the road, and this is the nearest it gets on wheels: now straight on.
          beside = hunt && d < Math.hypot(p.x - leaves.x, p.z - leaves.z) + 12,
          aim = (!beside && path.find((q, k) => k > 0 && Math.hypot(q.x - c.x, q.z - c.z) > 11)) || p;
        // Those of a hunt can be left behind by somebody who drives well.
        const want = hunt
          ? clamp(speed * 0.85 + 1 + pathLength(path) * 0.03, 12, 34)
          : clamp(speed + 3 + pathLength(path) * 0.07, 14, 36);
        c.drive(aim, want, dt, around, time);
      }
      c.flash(time + i);
      this.keepApart(c);
      if (hunt) {
        // In the tunnel below the player it is close only on the map.
        const wrongFloor = Math.abs(c.y - p.y) > 8;
        if (d < BEHIND && !wrongFloor) c.behind = 0;
        // One that still comes closer has not lost anybody, however long the way is.
        else if (c.here > FIRST_LOOK && (wrongFloor || closer < dt)) c.behind += dt;
        if ((c.goesNowhere() && d > 8 && c.dizzy <= 0) || c.behind > BEHIND_SECONDS) {
          c.visible = false;
          c.away = AWAY;
        }
      } else {
        c.stuck = c.speed < 2 && d > 14 && c.dizzy <= 0 ? c.stuck + dt : 0;
        if (c.stuck > 3) this.enter(c, p);
      }
      if (Math.abs(c.y - p.y) > 4) continue;
      if (d < 7.5) touching = true;
      if (c.dizzy <= 0 && circlesOf(p).some((o) => Math.hypot(o.x - c.x, o.z - c.z) < GRIP)) holding++;
    }
    // In a hunt there is more time, because a small car has to back out of a corner with three of them around it.
    const [slow, patience] = hunt ? [3, 3.5] : [2.5, 1.8];
    this.holding = holding;
    const seconds = hunt ? HUNT_GRIP_SECONDS[holding] : holding ? GRIP_SECONDS / holding ** 0.5 : Infinity;
    const change =
      touching && speed < slow
        ? 1 / patience
        : seconds < Infinity
          ? 1 / seconds
          : -1 / (hunt ? HUNT_LOOSE_SECONDS : LOOSE_SECONDS);
    this.caught = clamp(this.caught + change * dt, 0, 1);
    this.escaped = clamp(this.escaped + (near > 70 && this.time > 8 ? dt / 5 : -dt / 3), 0, 1);
    if (hunt && this.caught < 1) {
      if (this.cars.some((c) => c.visible)) return undefined;
      this.escaped = this.caught = 0;
      this.rest = REST;
      return 'lost';
    }
    const event: ChaseEvent =
      this.caught >= 1 ? 'caught' : this.escaped >= 1 ? 'escaped' : this.time > LONGEST ? 'bored' : undefined;
    if (event === 'caught') {
      this.arrest = { since: 0, stood: 0 };
      // From here on both kinds of chase are the same, only the calm afterwards is not.
      this.afterHunt = !!hunt;
      this.hunt = undefined;
    } else if (event) this.leave();
    return event;
  }
  /** Who goes where around a slow car. Two or more: one to the front, the others to the side on which they are already. */
  private sharePlaces(p: PlayerBody): Map<PoliceCar, Place> {
    const [first, ...others] = this.cars.filter((c) => c.visible && c.distance < CLOSE),
      left = (c: PoliceCar) => (c.x - p.x) * Math.cos(p.yaw) - (c.z - p.z) * Math.sin(p.yaw);
    if (!others.length) return new Map();
    const places = new Map<PoliceCar, Place>([[first, 'front']]);
    if (others.length === 1) return places.set(others[0], left(others[0]) > 0 ? 'left' : 'right');
    const [a, b] = others.sort((c, d) => left(d) - left(c));
    return places.set(a, 'left').set(b, 'right');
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
  private keepApart(c: PoliceCar) {
    for (const o of this.cars) {
      if (o === c || !o.visible) continue;
      const ox = c.x - o.x,
        oz = c.z - o.z,
        gap = Math.hypot(ox, oz) || 0.1;
      if (gap >= 3) continue;
      c.x += (ox / gap) * (3 - gap) * 0.5;
      c.z += (oz / gap) * (3 - gap) * 0.5;
    }
  }
}
