import * as THREE from 'three';
import { clamp } from '../../core/math';
import { atHonkCity, BLOCKS, inTownTraffic, NETWORK, type Point, pathLength, roadAt, route } from '../../world/plan';
import { PoliceCar } from './policeCar';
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
  return all;
}

export type ChaseEvent = 'start' | 'escaped' | 'bored' | 'caught' | undefined;

/**
 * The police of Honk City. Driving too fast in town for a moment brings one car, later a second one. They
 * follow the roads until they are close. Out of their sight for some seconds, or simply for long enough, and
 * they give up; standing still next to them costs a few coins.
 */
export class Police {
  readonly group = new THREE.Group();
  readonly cars = [new PoliceCar(), new PoliceCar()];
  active = false;
  /** How close the player is to getting away, 0..1. */
  escaped = 0;
  /** How close the police are to catching the player, 0..1. */
  caught = 0;
  /** Seconds of driving too fast. */
  private speeding = 0;
  private time = 0;
  /** Seconds until they get interested again. */
  private calm = 0;

  constructor() {
    for (const c of this.cars) {
      c.visible = false;
      this.group.add(c.mesh.root);
    }
  }
  get nearest() {
    return this.active ? Math.min(...this.cars.filter((c) => c.visible).map((c) => c.distance)) : 999;
  }

  /** Everybody goes home. */
  stop() {
    this.active = false;
    this.calm = 8;
    this.speeding = this.escaped = this.caught = 0;
    for (const c of this.cars) c.visible = false;
  }
  private enter(c: PoliceCar, p: PlayerBody) {
    // Out of a side street behind the player: the crossing that is far enough and least ahead.
    let best = Infinity,
      { x, y, z } = p;
    for (const q of startPoints(p)) {
      const dx = q.x - p.x,
        dz = q.z - p.z,
        d = Math.hypot(dx, dz);
      if (d < 40) continue;
      const cost = d + (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) * 0.8 + Math.random() * 15;
      if (cost < best) {
        best = cost;
        ({ x, y, z } = q);
      }
    }
    const path = route({ x, z }, p),
      to = path[1] ?? p;
    c.place(x, z, Math.atan2(to.x - x, to.z - z), y);
    c.speed = Math.max(16, Math.hypot(p.vx, p.vz) * 0.8);
    c.stuck = 0;
    c.distance = Math.hypot(x - p.x, z - p.z);
    c.visible = true;
  }

  update(dt: number, time: number, p: PlayerBody, around: Around, limitApplies: boolean): ChaseEvent {
    const speed = Math.hypot(p.vx, p.vz);
    if (!this.active) {
      this.calm -= dt;
      this.speeding =
        limitApplies && speed > SPEED_LIMIT && inTownTraffic(p.x, p.z)
          ? this.speeding + dt
          : Math.max(0, this.speeding - dt * 2);
      if (this.speeding < 1.2 || this.calm > 0) return undefined;
      this.active = true;
      this.time = this.escaped = this.caught = 0;
      this.enter(this.cars[0], p);
      return 'start';
    }
    this.time += dt;
    if (this.time > 18 && !this.cars[1].visible) this.enter(this.cars[1], p);
    let near = Infinity,
      touching = false;
    for (const [i, c] of this.cars.entries()) {
      if (!c.visible) continue;
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      c.distance = d;
      near = Math.min(near, d);
      const path = route(c, p, { x: Math.sin(c.yaw), z: Math.cos(c.yaw) });
      // Close by they come straight at you, one on each side. Otherwise they keep to the roads.
      const side = (i ? 1 : -1) * 2.4,
        fx = Math.sin(p.yaw),
        fz = Math.cos(p.yaw);
      const aim =
        d < 26
          ? { x: p.x + p.vx * 0.25 - fz * side, z: p.z + p.vz * 0.25 + fx * side }
          : (path.find((q, k) => k > 0 && Math.hypot(q.x - c.x, q.z - c.z) > 11) ?? p);
      const way = d < 26 ? d : pathLength(path);
      const want = d < 9 ? Math.min(20, speed + 1) : clamp(speed + 3 + way * 0.07, 14, 36);
      c.drive(aim, want, dt, around, time);
      c.flash(time + i);
      for (const o of this.cars)
        if (o !== c && o.visible) {
          const ox = c.x - o.x,
            oz = c.z - o.z,
            gap = Math.hypot(ox, oz) || 0.1;
          if (gap < 3) {
            c.x += (ox / gap) * (3 - gap) * 0.5;
            c.z += (oz / gap) * (3 - gap) * 0.5;
          }
        }
      c.stuck = c.speed < 2 && d > 14 && c.dizzy <= 0 ? c.stuck + dt : 0;
      if (c.stuck > 3) this.enter(c, p);
      if (d < 7.5) touching = true;
    }
    this.caught = clamp(this.caught + (touching && speed < 2.5 ? dt / 1.8 : -dt), 0, 1);
    this.escaped = clamp(this.escaped + (near > 70 && this.time > 8 ? dt / 5 : -dt / 3), 0, 1);
    const event: ChaseEvent =
      this.caught >= 1 ? 'caught' : this.escaped >= 1 ? 'escaped' : this.time > 75 ? 'bored' : undefined;
    if (event) this.stop();
    return event;
  }
}
