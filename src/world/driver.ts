import { clamp, wrapAngle } from '../core/math';
import { CarMesh } from '../vehicles/carMesh';
import { type CarId, carSpec } from '../vehicles/catalog';
import { type Contact, circlesOf, type MovingBody, outlineOf } from './motion';
import type { Point } from './plan';

/** What people drive here. */
export const ON_THE_ROAD: CarId[] = [
  'bean',
  'pickup',
  'wagon',
  'icecream',
  'estate',
  'taxi',
  'goat',
  'camper',
  'baron',
  'boxy',
];
const COLORS = [0xf2f2f2, 0x4a7fb5, 0x59a96a, 0xe0a030, 0x9a6fb0, 0x707884, 0x3fb8b0];
/** Dented cars are whole again when they are this far away. */
const MENDED = 110;
/** Cars on a bridge have nothing to do with those below it. */
const LEVEL = 3;
/** Further away than this from where it should be, a car is simply put there, in metres. */
const JUMP = 10;
/** Two ways cross where cars could meet within so many seconds. The one who is there first goes first. */
const MEET = 2.4;
/** Seconds until the computer that drives the traffic has surely heard of a bump. */
const DEAF = 0.35;
const short = (v: number, digits = 2) => Math.round(v * 10 ** digits) / 10 ** digits;

/** `vx`, `vz` is how fast the other car was; `push` sends it sliding away. */
export interface TrafficContact extends Contact {
  vx: number;
  vz: number;
  push(vx: number, vz: number): void;
  /** The other car, which gets dents as well. */
  mesh: CarMesh;
  yaw: number;
}

export interface Traveller extends Point {
  vx?: number;
  vz?: number;
}
/** Who else is on the road, when several computers play together. */
export interface Company {
  /** The cars of the others. Traffic brakes for them, but only their own computers know when they bump into it. */
  others: readonly MovingBody[];
  /** Where everybody else is, also in a train or in a plane, and how fast. There has to be some traffic around them. */
  around: readonly Traveller[];
  /** False when the traffic is driven by another computer. Then it goes on here only until the next news. */
  leads: boolean;
}
/** Somebody who does not brake for traffic. `pushes`: a car with a weight of its own, which feels it as well when it hits somebody. */
export interface Reckless extends Point {
  y?: number;
  pushes?: boolean;
}
export const ALONE: Company = { others: [], around: [], leads: true };

/** A car that is driven by somebody calm, in the city or in the country. */
export class Driver {
  readonly mesh: CarMesh;
  x = 0;
  /** Height of the road. */
  y = 0;
  z = 0;
  yaw = 0;
  /** Nose up is negative, as everywhere. */
  pitch = 0;
  speed = 5;
  waiting = 0;
  /** A new one every time the car appears somewhere: the same car at another place is somebody else for whoever meets it. */
  visit: object = {};
  /** Seconds of sliding away after a bump, and how it slides. */
  dizzy = 0;
  private px = 0;
  private pz = 0;
  private spin = 0;
  /** The player has just sent it sliding. Whoever drives the traffic for others has to hear of it, see `takePush`. */
  private pushed = false;
  /** Seconds in which news about this car is not believed: whoever sends it did not know yet that it was hit here. */
  private deaf = 0;
  /** How far it is from where it should be, when another computer drives it. */
  private wrong = { x: 0, z: 0, yaw: 0 };

  constructor(number: number) {
    this.mesh = new CarMesh(carSpec(ON_THE_ROAD[number % ON_THE_ROAD.length]), COLORS[number % COLORS.length]);
  }

  // ---- Driven by another computer ---------------------------------------------------------------

  /** All that somebody else needs to go on from here, as a row of numbers. */
  pack(): number[] {
    const row = [short(this.x), short(this.y), short(this.z), short(this.yaw, 3), short(this.speed)];
    return this.dizzy > 0
      ? [...row, short(this.dizzy), short(this.px), short(this.pz), short(this.spin)]
      : [...row, 0, 0, 0, 0];
  }
  /** Goes on from such a row. Returns false when it knows better. */
  follow([x, y, z, yaw, speed, dizzy, px, pz, spin]: number[]): boolean {
    if (this.deaf > 0) return false;
    Object.assign(this, { speed, dizzy, px, pz, spin });
    const wrong = { x: x - this.x, z: z - this.z, yaw: wrapAngle(yaw - this.yaw) };
    if (Math.hypot(wrong.x, wrong.z) > JUMP) {
      Object.assign(this, { x, y, z, yaw });
      this.wrong = { x: 0, z: 0, yaw: 0 };
    } else this.wrong = wrong;
    return true;
  }
  /** A little closer to where it should be, so that nobody sees it jump. */
  settle(dt: number) {
    this.deaf -= dt;
    const { wrong } = this,
      part = 1 - Math.exp(-6 * dt);
    if (!wrong.x && !wrong.z && !wrong.yaw) return;
    this.x += wrong.x * part;
    this.z += wrong.z * part;
    this.yaw = wrapAngle(this.yaw + wrong.yaw * part);
    for (const k of ['x', 'z', 'yaw'] as const) wrong[k] = Math.abs(wrong[k]) < 1e-3 ? 0 : wrong[k] * (1 - part);
  }
  /** How the player has just sent it sliding, once. */
  takePush(): number[] | undefined {
    if (!this.pushed) return undefined;
    this.pushed = false;
    return [this.px, this.pz, this.spin];
  }
  /** Somebody else has hit it. */
  pushAside([px = 0, pz = 0, spin = 0]: number[]) {
    Object.assign(this, { px, pz, spin, dizzy: 1.6 });
  }

  slide(dt: number) {
    this.dizzy -= dt;
    this.x += this.px * dt;
    this.z += this.pz * dt;
    const f = Math.exp(-2.2 * dt);
    this.px *= f;
    this.pz *= f;
    this.spin *= f;
    this.yaw = wrapAngle(this.yaw + this.spin * dt);
    this.speed = 0;
  }
  /** Turns the wheels towards a point; returns how far it still has to turn. */
  steer(to: Point, dt: number): number {
    const turn = wrapAngle(Math.atan2(to.x - this.x, to.z - this.z) - this.yaw);
    this.yaw = wrapAngle(this.yaw + clamp(turn * 3, -1.6, 1.6) * dt * clamp(this.speed / 4, 0, 1));
    return turn;
  }
  /** The speed that keeps `room` metres to somebody ahead. */
  behind(o: Point & { y?: number }, room: number): number {
    const ax = o.x - this.x,
      az = o.z - this.z,
      fx = Math.sin(this.yaw),
      fz = Math.cos(this.yaw),
      ahead = ax * fx + az * fz;
    return ahead > 0 &&
      ahead < room + this.speed &&
      Math.abs(ax * fz - az * fx) < 2.3 &&
      Math.abs((o.y ?? this.y) - this.y) < LEVEL
      ? Math.max(0, (ahead - room) * 0.9)
      : Infinity;
  }
  /** The same for the player, whose car may be so long that only its nose is in the way. */
  behindAll(car: MovingBody, room: number): number {
    return Math.min(...circlesOf(car).map((o) => this.behind(o, room)));
  }
  /**
   * The speed at which somebody whose way crosses the own one goes first: a crossing in the city, or a road that joins. Not for two on the same bent road:
   * their lines cross as well, but their lanes do not. Both see the same, and exactly
   * one of them waits, so nobody stands there for ever.
   */
  givesWay(o: Driver): number {
    const cross = Math.sin(o.yaw) * Math.cos(this.yaw) - Math.cos(o.yaw) * Math.sin(this.yaw);
    if (Math.abs(cross) < 0.45 || Math.abs(o.y - this.y) > LEVEL || o.dizzy > 0) return Infinity;
    const dx = o.x - this.x,
      dz = o.z - this.z;
    if (Math.abs(dx) > 34 || Math.abs(dz) > 34) return Infinity;
    // Metres to the point where the two lines cross, for each of them
    const mine = (dz * Math.sin(o.yaw) - dx * Math.cos(o.yaw)) / cross,
      theirs = (dz * Math.sin(this.yaw) - dx * Math.cos(this.yaw)) / cross,
      own = this.mesh.spec.length / 2 + 2,
      far = o.mesh.spec.length / 2 + 1.5;
    // One of them is past it already.
    if (mine < own - 1 || theirs < -far) return Infinity;
    const v = Math.max(this.speed, 2),
      w = Math.max(o.speed, 2),
      when = mine / v,
      other = theirs / w;
    if (when > other + MEET || other > when + MEET) return Infinity;
    // Whoever is there earlier. When it is close, the one who comes from the right.
    const goesFirst = Math.abs(when - other) > 0.35 ? other < when : cross > 0;
    return goesFirst ? Math.max(0, (mine - own - 2.5) * 0.9) : Infinity;
  }
  /** Two cars of the traffic that are in one place after a bump part again, each one half of the way. */
  part(o: Driver) {
    if (Math.abs(o.x - this.x) > 8 || Math.abs(o.z - this.z) > 8) return;
    const hit = this.touch(outlineOf(o.mesh.spec, { ...o.place, vx: 0, vz: 0 }));
    if (!hit) return;
    const { nx, nz, depth } = hit;
    o.x += (nx * depth) / 2;
    o.z += (nz * depth) / 2;
    this.x -= (nx * depth) / 2;
    this.z -= (nz * depth) / 2;
    // Whoever drives at the other one stops.
    for (const [d, s] of [
      [this, 1],
      [o, -1],
    ] as const)
      if ((Math.sin(d.yaw) * nx + Math.cos(d.yaw) * nz) * s > 0.4) d.speed = Math.min(d.speed, 1);
  }
  private get place() {
    const { x, y, z, yaw } = this;
    return { x, y, z, yaw };
  }
  /** Police and thieves do not brake: whoever is in their way is bumped aside. */
  bumpedBy(o: Reckless): boolean {
    // It pushes by itself, see `RoadCar.meet`.
    if (o.pushes) return false;
    const ox = this.x - o.x,
      oz = this.z - o.z,
      gap = Math.hypot(ox, oz) || 0.1;
    if (gap >= 3.4 || this.dizzy >= 1 || Math.abs((o.y ?? this.y) - this.y) > LEVEL) return false;
    this.px = (ox / gap) * 7;
    this.pz = (oz / gap) * 7;
    this.spin = ox > 0 ? 2 : -2;
    this.dizzy = 1.6;
    return true;
  }
  /** Where the player touches this car, if that is deeper than what was found `before`. */
  touch(car: MovingBody, before?: TrafficContact): TrafficContact | undefined {
    const { spec } = this.mesh;
    let contact = before;
    const reach = car.long ? 10 : 7;
    if (Math.hypot(car.x - this.x, car.z - this.z) >= reach || car.y - this.y >= 1.5 || this.y - car.y > LEVEL)
      return contact;
    // The other car as two circles, front and back.
    for (const { x, z } of circlesOf(car))
      for (const s of [-1, 1]) {
        const ox = x - (this.x + Math.sin(this.yaw) * s * spec.length * 0.25),
          oz = z - (this.z + Math.cos(this.yaw) * s * spec.length * 0.25);
        const o = Math.hypot(ox, oz) || 0.01,
          depth = car.r + spec.width * 0.6 - o;
        if (depth > 0 && (!contact || depth > contact.depth)) {
          contact = {
            nx: ox / o,
            nz: oz / o,
            mesh: this.mesh,
            yaw: this.yaw,
            depth,
            vx: this.dizzy > 0 ? this.px : Math.sin(this.yaw) * this.speed,
            vz: this.dizzy > 0 ? this.pz : Math.cos(this.yaw) * this.speed,
            push: (px, pz) => {
              this.px = px;
              this.pz = pz;
              this.spin = clamp((ox * pz - oz * px) * 0.12 * s, -4, 4);
              this.dizzy = 1.6;
              this.pushed = true;
              this.deaf = DEAF;
              this.wrong = { x: 0, z: 0, yaw: 0 };
            },
          };
        }
      }
    return contact;
  }
  /** `dist` is how far the player is. */
  show(dt: number, time: number, dist: number, sight: number) {
    const { root } = this.mesh;
    root.visible = dist < sight;
    root.position.set(this.x, this.y + 0.08, this.z);
    root.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.mesh.update({ speed: this.speed, steer: 0, braking: this.speed < 0.5 }, dt, time);
    // Nobody is looking: the garage was quick.
    if (this.mesh.wreck && dist > MENDED) this.mesh.repair();
  }
}
