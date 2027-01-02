import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import type { MovingBody } from '../../world/motion';
import { type Edge, NETWORK, type Point } from '../../world/plan';
import { trim } from './materials';
import { PoliceCar } from './policeCar';
import type { Around, PlayerBody } from './roadCar';

/** Metres ahead at which something waits on the road: far enough to see it in time, and near enough that most drivers still come by. */
const AHEAD = { near: 100, best: 140, far: 200 };
/** Slower than this nobody needs a road block, in m/s. */
const TOO_SLOW = 9;
/** So much of the road stays free beside the cars, in metres: any car fits through for whoever aims well. */
const GAP = 4.4;
/** Half of a police car that stands across the road, and the space between two of them. */
const ACROSS = 2.5,
  BETWEEN = 0.2;
/** It is cleared away when the player is so many metres behind it or far away from it, or after so many seconds when nobody is near. */
const PASSED = 45,
  FAR = 330,
  OLD = 40;
/** From the middle of the strip to its ends, in metres: one side of a road. */
const STRIP = 2.9;

/** A place on a road, and which way somebody comes there. */
export interface Spot extends Point {
  y: number;
  /** One metre along the road, away from the player. */
  dx: number;
  dz: number;
  edge: Edge;
}
/** Where somebody who drives on like this will soon be. Nothing when no road leads that way. */
export function roadAhead(p: PlayerBody): Spot | undefined {
  const v = Math.hypot(p.vx, p.vz);
  if (v < TOO_SLOW) return undefined;
  const fx = p.vx / v,
    fz = p.vz / v;
  let best: Spot | undefined,
    least = Infinity;
  for (const edge of NETWORK.edges) {
    const { a, b, length, road } = edge;
    // On the highway cars come at 300 km/h, and nobody would see it in time.
    if (road?.kind === 'highway') continue;
    if (Math.min(Math.hypot(a.x - p.x, a.z - p.z), Math.hypot(b.x - p.x, b.z - p.z)) > length + AHEAD.far) continue;
    // Not on a crossing, where one could go around it without noticing.
    for (let s = 16; s < length - 16; s += 8) {
      const { x, y, z, dx, dz } = NETWORK.along(edge, s),
        d = Math.hypot(x - p.x, z - p.z);
      if (d < AHEAD.near || d > AHEAD.far || Math.abs(y - p.y) > 25) continue;
      const ahead = ((x - p.x) * fx + (z - p.z) * fz) / d,
        along = dx * fx + dz * fz,
        cost = Math.abs(d - AHEAD.best) * 0.3 + (1 - ahead) * 400 + (1 - Math.abs(along)) * 60;
      if (ahead < 0.85 || Math.abs(along) < 0.7 || cost >= least) continue;
      const way = Math.sign(along);
      if (road?.oneWay && way < 0) continue;
      least = cost;
      best = { x, y, z, dx: dx * way, dz: dz * way, edge };
    }
  }
  return best;
}
/** So many metres to the left of the middle of the road. */
const beside = ({ x, z, dx, dz }: Spot, left: number): Point => ({ x: x + dz * left, z: z - dx * left });

let strip: THREE.BufferGeometry | undefined;
function drawStrip(): THREE.BufferGeometry {
  const b = new Batch();
  b.box(0x24262c, STRIP * 2, 0.05, 0.62, 0, 0.03, 0);
  for (const s of [-1, 1]) b.box(0xffd23e, 0.16, 0.07, 0.66, s * (STRIP - 0.08), 0.04, 0);
  for (let i = 0; i < 22; i++)
    for (const z of [-0.18, 0.06, 0.24])
      b.add(new THREE.ConeGeometry(0.045, 0.17, 5), 0xd5dae2, -STRIP + 0.35 + i * 0.245, 0.13, z);
  return b.geometry()!;
}
/** Spikes across one lane. Whoever drives over them has flat tyres for a while. */
export class Spikes {
  readonly mesh: THREE.Mesh;
  /** Where it lies: x, y, z and the way it is driven. Empty when there is none. */
  at: number[] = [];
  /** Metres in front of the strip, a moment ago. */
  private before?: number;

  constructor() {
    strip ??= drawStrip();
    this.mesh = new THREE.Mesh(strip, trim);
    this.mesh.visible = false;
  }
  lay(at: number[]) {
    if (at.length && at.join() === this.at.join()) return;
    this.at = at;
    this.before = undefined;
    this.mesh.visible = !!at.length;
    if (!at.length) return;
    const [x, y, z, yaw] = at;
    this.mesh.position.set(x, y + 0.02, z);
    this.mesh.rotation.y = yaw;
  }
  /** Whether the car has just driven over it. Asked in every frame. */
  crossed(car: MovingBody): boolean {
    if (!this.at.length) return false;
    const [x, y, z, yaw] = this.at,
      dx = car.x - x,
      dz = car.z - z,
      ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw),
      side = dx * Math.cos(yaw) - dz * Math.sin(yaw),
      { before } = this;
    this.before = ahead;
    if (before === undefined || before < 0 === ahead < 0 || Math.abs(ahead - before) > 12) return false;
    // Whoever jumps over it has earned that.
    return Math.abs(side) < STRIP + car.r * 0.7 && Math.abs(car.y - y) < 0.7;
  }
}

/** What waits on the road ahead of somebody whom the police want very much: cars that stand across it, or spikes. There is always a way past. */
export class RoadBlock {
  readonly cars = [new PoliceCar(), new PoliceCar()];
  readonly spikes = new Spikes();
  private spot?: Spot;
  private age = 0;

  constructor() {
    for (const c of this.cars) c.visible = false;
  }
  get there() {
    return !!this.spot;
  }
  clear() {
    this.spot = undefined;
    for (const c of this.cars) c.visible = false;
    this.spikes.lay([]);
  }
  /** Nobody is chased any more: it is gone when nobody can see it so well. */
  pack() {
    this.age = Math.max(this.age, OLD);
  }
  /** Puts something in the way of the player. False when there is no good place for it now. */
  set(what: 'cars' | 'spikes', p: PlayerBody): boolean {
    const spot = this.spot ? undefined : roadAhead(p);
    if (!spot) return false;
    this.spot = spot;
    this.age = 0;
    const { dx, dz, y, edge } = spot,
      yaw = Math.atan2(dx, dz);
    if (what === 'spikes') {
      // On the side where the player should be driving.
      const { x, z } = beside(spot, -edge.lane);
      this.spikes.lay([x, y, z, yaw]);
      return true;
    }
    const closed = Math.random() < 0.5 ? 1 : -1,
      // Two where there is room for them and for the gap, and one on a narrow road.
      many = edge.half * 2 - GAP > ACROSS * 3 ? 2 : 1;
    for (const [i, c] of this.cars.entries()) {
      if (i >= many) break;
      const at = beside(spot, closed * (edge.half - ACROSS - i * (ACROSS * 2 + BETWEEN)));
      c.place(at.x, at.z, yaw + (Math.PI / 2) * closed, y);
      c.arrive();
      c.visible = true;
    }
    return true;
  }
  update(dt: number, time: number, p: PlayerBody, around: Around) {
    const { spot } = this;
    if (!spot) return;
    this.age += dt;
    for (const [i, c] of this.cars.entries()) {
      if (!c.visible) continue;
      c.distance = Math.hypot(c.x - p.x, c.z - p.z);
      // Nobody is at the wheel. Whoever rams it sends it sliding.
      c.drive(c, 0, dt, around, time);
      c.flash(time + i);
    }
    const past = (p.x - spot.x) * spot.dx + (p.z - spot.z) * spot.dz,
      far = Math.hypot(p.x - spot.x, p.z - spot.z);
    if (past > PASSED || far > FAR || (this.age > OLD && far > PASSED)) this.clear();
  }
}
