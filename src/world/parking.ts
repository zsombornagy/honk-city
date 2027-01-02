import type { CarSpec } from '../vehicles/catalog';
import { LANE, type Point, ROAD_HALF } from './plan';
import { type Step, streetTop, type Timed } from './walks';

/** How far to the right of its lane a parked car stands, in metres: close to the kerb, and others just come past. */
export const ASIDE = ROAD_HALF - LANE - 1.15;
/** Seconds that a car stands there, and when its driver has got out and is in again. */
export const STAYS = 36;
const OUT = 1.5,
  BACK = STAYS - 1.5;
/** From then on the car only waits until they are at the door. */
export const RETURNS = BACK - 0.4;
/** How fast they walk, in m/s, and so far along the pavement they have something to do, in metres. */
const PACE = 1.5,
  ALONG = 9;
/** Metres of air between them and the car, and from there to the middle of the pavement. */
const AIR = 0.6,
  INSIDE = 1.9;
/** Somebody who was frightened away comes back to the door first. So near it has to be, in metres. */
const AT_DOOR = 2;

/** A car that can stand at the kerb: `parks` is for how many seconds already. */
export interface Parks extends Point {
  y: number;
  yaw: number;
  parks?: number;
  readonly mesh: { readonly spec: CarSpec };
}

/**
 * Somebody who gets out of a parked car, has something to do a few houses further on, and comes back. Where they are follows from how long the car has stood there.
 * So it is the same for everybody who plays together, as with the zebras.
 */
export class Errand implements Timed {
  readonly length: number;
  /** From the door behind the car to the pavement and along it: metres to the right of the middle of the car, and ahead. */
  private readonly path: [number, number][];
  /** They are not where the clock says: the car waits. */
  late = false;

  constructor(readonly car: Parks) {
    const { width, length } = car.mesh.spec,
      side = width / 2 + AIR,
      behind = -length / 2 - AIR,
      pavement = ROAD_HALF - LANE - ASIDE + INSIDE;
    this.path = [
      [-side, 0.2],
      [-side, behind],
      [pavement, behind],
      [pavement, ALONG],
    ];
    let way = 0;
    for (let i = 1; i < this.path.length; i++)
      way += Math.hypot(this.path[i][0] - this.path[i - 1][0], this.path[i][1] - this.path[i - 1][1]);
    this.length = way * 2;
  }
  /** Nobody sits in the car. */
  get out() {
    const { parks } = this.car;
    return parks !== undefined && parks > OUT && parks < BACK;
  }
  get hidden() {
    return !this.out;
  }
  looks() {
    return false;
  }
  metres() {
    const t = this.car.parks ?? 0,
      there = this.length / 2;
    return t < STAYS / 2 ? Math.min(there, (t - OUT) * PACE) : Math.max(there, this.length - (BACK - t) * PACE);
  }
  /** Called for whoever is out, with the place where they really are. */
  seen({ x, z }: Point) {
    const door = this.at(0);
    this.late = (this.car.parks ?? 0) >= RETURNS && Math.hypot(x - door.x, z - door.z) > AT_DOOR;
  }
  at(s: number): Step {
    const half = this.length / 2,
      back = s > half,
      { x, y, z, yaw } = this.car,
      [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    let left = back ? this.length - s : Math.max(0, s),
      i = 1;
    const far = (n: number) => Math.hypot(this.path[n][0] - this.path[n - 1][0], this.path[n][1] - this.path[n - 1][1]);
    while (i < this.path.length - 1 && left > far(i)) left -= far(i++);
    const [a, b] = [this.path[i - 1], this.path[i]],
      k = Math.min(1, left / far(i)),
      // To the right is (-fz, fx).
      place = ([right, ahead]: [number, number]) => ({ x: -fz * right + fx * ahead, z: fx * right + fz * ahead }),
      [p, q] = [place(a), place(b)],
      way = back ? -1 : 1;
    return {
      x: x + p.x + (q.x - p.x) * k,
      y: y + streetTop(LANE + ASIDE + a[0] + (b[0] - a[0]) * k),
      z: z + p.z + (q.z - p.z) * k,
      yaw: Math.atan2((q.x - p.x) * way, (q.z - p.z) * way),
    };
  }
}
