import { clamp, wrapAngle } from '../core/math';
import { CarMesh } from '../vehicles/carMesh';
import { type CarId, carSpec } from '../vehicles/catalog';
import { type Contact, circlesOf, type MovingBody } from './motion';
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

/** `vx`, `vz` is how fast the other car was; `push` sends it sliding away. */
export interface TrafficContact extends Contact {
  vx: number;
  vz: number;
  push(vx: number, vz: number): void;
  /** The other car, which gets dents as well. */
  mesh: CarMesh;
  yaw: number;
}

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
  /** Seconds of sliding away after a bump, and how it slides. */
  dizzy = 0;
  private px = 0;
  private pz = 0;
  private spin = 0;

  constructor(number: number) {
    this.mesh = new CarMesh(carSpec(ON_THE_ROAD[number % ON_THE_ROAD.length]), COLORS[number % COLORS.length]);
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
  /** Police and thieves do not brake: whoever is in their way is bumped aside. */
  bumpedBy(o: Point & { y?: number }): boolean {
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
