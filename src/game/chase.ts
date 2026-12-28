import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../core/math';
import { CarMesh } from '../vehicles/carMesh';
import { carSpec, type CarSpec } from '../vehicles/catalog';
import { Batch } from '../graphics/batch';
import type { Colliders } from '../world/colliders';
import { BLOCKS, CITY_HALF, LANE, PITCH, onRoad, pathLength, roadAt, route, type Point } from '../world/layout';

/** The player, as far as other cars care. */
export interface Target { x: number; y: number; z: number; vx: number; vz: number; yaw: number; r: number; mass: number }
export interface Contact { nx: number; nz: number; depth: number; into: number }

const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 });
/** Faster than this in town and the police want a word: 90 km/h. */
export const SPEED_LIMIT = 25;

/** A car that is driven by the game and goes where it is told, around corners and off walls. */
export class RoadCar {
  readonly mesh: CarMesh;
  readonly spec: CarSpec;
  x = 0; z = 0; yaw = 0; speed = 0;
  /** Seconds of sliding after a bump. */
  dizzy = 0;
  private px = 0; private pz = 0; private spin = 0;

  constructor(id: string, color: number) {
    this.spec = carSpec(id);
    this.mesh = new CarMesh(this.spec, color);
  }
  place(x: number, z: number, yaw: number) { Object.assign(this, { x, z, yaw, speed: 0, dizzy: 0 }); }

  drive(to: Point, want: number, dt: number, solid: Colliders, time: number) {
    if (this.dizzy > 0) {
      this.dizzy -= dt;
      const f = Math.exp(-2.4 * dt);
      this.px *= f; this.pz *= f; this.spin *= f;
      this.x += this.px * dt; this.z += this.pz * dt;
      this.yaw = wrapAngle(this.yaw + this.spin * dt);
      this.speed = 0;
    } else {
      const turn = wrapAngle(Math.atan2(to.x - this.x, to.z - this.z) - this.yaw);
      this.yaw = wrapAngle(this.yaw + clamp(turn * 4, -2.3, 2.3) * dt * clamp(this.speed / 4, 0.15, 1));
      const slow = want * (1 - Math.min(0.72, Math.abs(turn) * 0.9));
      this.speed = damp(this.speed, slow, slow < this.speed ? 4 : 1.1, dt);
      this.x += Math.sin(this.yaw) * this.speed * dt; this.z += Math.cos(this.yaw) * this.speed * dt;
    }
    const hit = solid.hit(this.x, this.z, this.spec.width * 0.6);
    if (hit) { this.x += hit.nx * hit.depth; this.z += hit.nz * hit.depth; this.speed *= 1 - 2 * dt; }
    this.mesh.root.position.set(this.x, 0.08, this.z);
    this.mesh.root.rotation.y = this.yaw;
    this.mesh.update(this.speed, 0, false, dt, time);
  }

  /** Pushes both cars apart when they touch. */
  touch(car: Target): Contact | undefined {
    if (car.y > 1.5) return undefined;
    let best: Contact | undefined, end = 1;
    for (const s of [-1, 1]) {
      const ox = car.x - (this.x + Math.sin(this.yaw) * s * this.spec.length * 0.25), oz = car.z - (this.z + Math.cos(this.yaw) * s * this.spec.length * 0.25);
      const d = Math.hypot(ox, oz) || 0.01, depth = car.r + this.spec.width * 0.6 - d;
      if (depth > 0 && (!best || depth > best.depth)) { best = { nx: ox / d, nz: oz / d, depth, into: 0 }; end = s; }
    }
    if (!best) return undefined;
    const vx = this.dizzy > 0 ? this.px : Math.sin(this.yaw) * this.speed, vz = this.dizzy > 0 ? this.pz : Math.cos(this.yaw) * this.speed;
    best.into = -((car.vx - vx) * best.nx + (car.vz - vz) * best.nz);
    if (best.into > 1.5) {
      const share = car.mass / (car.mass + 1.2);
      this.px = vx - best.nx * best.into * 1.4 * share; this.pz = vz - best.nz * best.into * 1.4 * share;
      this.spin = clamp((best.nx * this.pz - best.nz * this.px) * 0.25 * end, -4, 4);
      this.dizzy = 0.9;
    }
    return best;
  }
}

const inTown = (i: number) => clamp(i, 0, BLOCKS);
const crossing = (v: number) => inTown(Math.round((v + CITY_HALF) / PITCH));

/** Races through town and prefers streets that lead away from the player. */
export class Thief {
  readonly car = new RoadCar('bean', 0x23252b);
  private from: [number, number] = [0, 0];
  private to: [number, number] = [0, 0];

  constructor() {
    const b = new Batch();
    // A bag of socks on the roof
    b.add(new THREE.SphereGeometry(0.46, 16, 12).scale(1.1, 0.8, 1), 0xc9a86a, 0, 1.86, -0.5).add(new THREE.ConeGeometry(0.17, 0.3, 10), 0xc9a86a, 0, 2.3, -0.5, Math.PI);
    for (const [x, z, c] of [[0.3, -0.2, 0xf2553d], [-0.35, -0.35, 0x37b36b], [0.1, -0.95, 0x2f8fd0]]) b.add(new THREE.CapsuleGeometry(0.07, 0.26, 4, 8), c, x, 2.02, z, 0.7, x * 3).add(new THREE.CapsuleGeometry(0.07, 0.12, 4, 8), c, x, 1.9, z + 0.13, Math.PI / 2);
    this.car.mesh.body.add(b.mesh(paint)!);
  }
  /** Starts at a crossing about two blocks from the player. */
  start(p: Point) {
    const px = crossing(p.x), pz = crossing(p.z), options: [number, number][] = [];
    for (let i = 0; i <= BLOCKS; i++) for (let j = 0; j <= BLOCKS; j++) if (Math.abs(i - px) + Math.abs(j - pz) === 2) options.push([i, j]);
    this.from = options[Math.floor(Math.random() * options.length)];
    this.to = this.next(p, this.from, [-1, -1]);
    const yaw = Math.atan2(this.to[0] - this.from[0], this.to[1] - this.from[1]);
    this.car.place(roadAt(this.from[0]) - Math.cos(yaw) * LANE, roadAt(this.from[1]) + Math.sin(yaw) * LANE, yaw);
  }
  private next(p: Point, at: [number, number], back: [number, number]): [number, number] {
    const list = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([a, b]) => [at[0] + a, at[1] + b] as [number, number])
      .filter(([a, b]) => inTown(a) === a && inTown(b) === b && !(a === back[0] && b === back[1]));
    const score = ([a, b]: [number, number]) => Math.hypot(roadAt(a) - p.x, roadAt(b) - p.z) + Math.random() * 50;
    return list.map((n) => ({ n, s: score(n) })).reduce((a, b) => (b.s > a.s ? b : a)).n;
  }
  update(dt: number, time: number, p: Target, solid: Colliders): void {
    const c = this.car, dx = this.to[0] - this.from[0], dz = this.to[1] - this.from[1];
    const end = { x: roadAt(this.to[0]) - dz * LANE, z: roadAt(this.to[1]) + dx * LANE };
    if ((end.x - c.x) * dx + (end.z - c.z) * dz < 9) { const last = this.from; this.from = this.to; this.to = this.next(p, this.from, last); return this.update(0, time, p, solid); }
    const left = (end.x - c.x) * dx + (end.z - c.z) * dz, far = Math.hypot(p.x - c.x, p.z - c.z);
    // Far away the thief thinks nobody follows and slows down, so there is always a chance.
    c.drive({ x: end.x - dx * (left - 9), z: end.z - dz * (left - 9) }, far > 90 ? 6 : far > 45 ? 9.5 : 12, dt, solid, time);
  }
}

class PoliceCar extends RoadCar {
  private lights: THREE.MeshStandardMaterial[] = [];
  stuck = 0;
  distance = 999;
  constructor() {
    super('pickup', 0xf4f6f8);
    const b = new Batch();
    for (const s of [-1, 1]) b.box(0x2456b0, 0.02, 0.26, 1.88, s * 1.0, 0.72, 0).box(0xffd23e, 0.022, 0.06, 1.88, s * 1.0, 0.63, 0);
    b.box(0x17181c, 1.24, 0.06, 0.3, 0, 1.87, -0.05);
    this.mesh.body.add(b.mesh(paint)!);
    for (const [s, c] of [[-1, 0x2060ff], [1, 0xff2020]]) {
      const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, roughness: 0.3 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.17, 0.26), m);
      box.position.set(s * 0.31, 2.0, -0.05);
      this.lights.push(m);
      this.mesh.body.add(box);
    }
  }
  flash(time: number) { this.lights.forEach((m, i) => { m.emissiveIntensity = Math.sin(time * 15 + i * Math.PI) > 0 ? 3.5 : 0.1; }); }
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
  lost = 0;
  /** How close the police are to catching the player, 0..1. */
  hold = 0;
  private fast = 0;
  private time = 0;
  private calm = 0;

  constructor() {
    for (const c of this.cars) { c.mesh.root.visible = false; this.group.add(c.mesh.root); }
  }
  get nearest() { return this.active ? Math.min(...this.cars.filter((c) => c.mesh.root.visible).map((c) => c.distance)) : 999; }

  /** Everybody goes home. */
  stop() {
    this.active = false;
    this.calm = 8;
    this.fast = this.lost = this.hold = 0;
    for (const c of this.cars) c.mesh.root.visible = false;
  }
  private enter(c: PoliceCar, p: Target) {
    // Out of a side street behind the player: the crossing that is far enough and least ahead.
    let best = Infinity, x = 0, z = 0;
    for (let i = 0; i <= BLOCKS; i++) for (let j = 0; j <= BLOCKS; j++) {
      const dx = roadAt(i) - p.x, dz = roadAt(j) - p.z, d = Math.hypot(dx, dz);
      if (d < 40) continue;
      const cost = d + (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) * 0.8 + Math.random() * 15;
      if (cost < best) { best = cost; x = roadAt(i); z = roadAt(j); }
    }
    const path = route({ x, z }, p), to = path[1] ?? p;
    c.place(x, z, Math.atan2(to.x - x, to.z - z));
    c.speed = Math.max(16, Math.hypot(p.vx, p.vz) * 0.8);
    c.stuck = 0;
    c.distance = Math.hypot(x - p.x, z - p.z);
    c.mesh.root.visible = true;
  }

  update(dt: number, time: number, p: Target, solid: Colliders, allowed: boolean): ChaseEvent {
    const speed = Math.hypot(p.vx, p.vz);
    if (!this.active) {
      this.calm -= dt;
      this.fast = allowed && speed > SPEED_LIMIT && onRoad(p.x, p.z) ? this.fast + dt : Math.max(0, this.fast - dt * 2);
      if (this.fast < 1.2 || this.calm > 0) return undefined;
      this.active = true;
      this.time = this.lost = this.hold = 0;
      this.enter(this.cars[0], p);
      return 'start';
    }
    this.time += dt;
    if (this.time > 18 && !this.cars[1].mesh.root.visible) this.enter(this.cars[1], p);
    let near = Infinity, touching = false;
    for (const [i, c] of this.cars.entries()) {
      if (!c.mesh.root.visible) continue;
      const d = (c.distance = Math.hypot(p.x - c.x, p.z - c.z));
      near = Math.min(near, d);
      const path = route(c, p, { x: Math.sin(c.yaw), z: Math.cos(c.yaw) });
      // Close by they come straight at you, one on each side. Otherwise they keep to the roads.
      const side = (i ? 1 : -1) * 2.4, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      const aim = d < 26 ? { x: p.x + p.vx * 0.25 - fz * side, z: p.z + p.vz * 0.25 + fx * side } : path.find((q, k) => k > 0 && Math.hypot(q.x - c.x, q.z - c.z) > 11) ?? p;
      const way = d < 26 ? d : pathLength(path);
      const want = d < 9 ? Math.min(20, speed + 1) : clamp(speed + 3 + way * 0.07, 14, 36);
      c.drive(aim, want, dt, solid, time);
      c.flash(time + i);
      for (const o of this.cars) if (o !== c && o.mesh.root.visible) {
        const ox = c.x - o.x, oz = c.z - o.z, gap = Math.hypot(ox, oz) || 0.1;
        if (gap < 3) { c.x += (ox / gap) * (3 - gap) * 0.5; c.z += (oz / gap) * (3 - gap) * 0.5; }
      }
      c.stuck = c.speed < 2 && d > 14 && c.dizzy <= 0 ? c.stuck + dt : 0;
      if (c.stuck > 3) this.enter(c, p);
      if (d < 7.5) touching = true;
    }
    this.hold = clamp(this.hold + (touching && speed < 2.5 ? dt / 1.8 : -dt), 0, 1);
    this.lost = clamp(this.lost + (near > 70 && this.time > 8 ? dt / 5 : -dt / 3), 0, 1);
    const event: ChaseEvent = this.hold >= 1 ? 'caught' : this.lost >= 1 ? 'escaped' : this.time > 75 ? 'bored' : undefined;
    if (event) this.stop();
    return event;
  }
}
