import type { CarInput } from '../core/controls';
import { clamp, damp, wrapAngle } from '../core/math';
import type { Pose } from './ride';

/** The rails, as a train sees them: a line that ends where it begins. */
export interface Line {
  readonly length: number;
  /** The place so many metres along the line, and the direction there. */
  at(s: number): { x: number; y: number; z: number; dx: number; dy: number; dz: number };
}

/** The fastest forwards and backwards, m/s. */
export const TOP_SPEED = 27,
  BACKWARDS = 6;
/** All in m/s². Real trains need much longer for everything, and nobody would wait for that. */
const PULL = 2,
  BRAKE = 4.2,
  HAND_BRAKE = 5.5,
  ROLLING = 0.12;
/** The part of the weight that a slope adds or takes away. Less than in real life, or the train would crawl. */
const SLOPE = 3;
/** From the middle of a car of the train to the wheels under its ends: part of its half length. */
const BOGIE = 0.62;

/** A train on rails: it goes on or it stops, and all the rest is done by the line. */
export class TrainPhysics implements Pose {
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  pitch = 0;
  roll = 0;
  speed = 0;
  /** Metres along the line, from 0 to its length: the middle of the engine. */
  s = 0;
  /** What the engine gives, 0..1. */
  throttle = 0;
  /** The part of its strength that the engine has left with this load. */
  strength = 1;
  /** Standing with the brake released: the next press of the brake means "backwards please". */
  private released = false;

  constructor(
    readonly line: Line,
    /** Half of the length of the engine. */
    private readonly half: number,
  ) {
    this.place(0);
  }

  place(s: number) {
    this.s = s;
    this.speed = this.throttle = 0;
    this.released = false;
    this.settle();
  }
  /** Metres between here and where it should be, when another computer drives it. */
  private wrong = 0;
  /** Somebody else drives it: this is where it is now, how fast it goes, and what the engine gives. */
  follow(s: number, speed: number, throttle: number) {
    const { length } = this.line,
      off = ((((s - this.s) % length) + length * 1.5) % length) - length / 2;
    if (Math.abs(off) > 25) this.place(((s % length) + length) % length);
    this.wrong = Math.abs(off) > 25 ? 0 : off;
    this.speed = clamp(speed, -BACKWARDS, TOP_SPEED);
    this.throttle = clamp(throttle, 0, 1);
  }
  /** Rolls on like that until the next news. */
  glide(dt: number) {
    const { length } = this.line,
      part = this.wrong * (1 - Math.exp(-6 * dt));
    this.wrong -= part;
    this.s = (((this.s + this.speed * dt + part) % length) + length) % length;
    this.settle();
  }
  step({ gas, brake, handbrake }: CarInput, dt: number) {
    const { length } = this.line;
    if (brake < 0.05) this.released = this.speed === 0;
    // Somebody who holds the brake to stop at a platform does not want to roll back again.
    const back = this.speed < 0 || (this.speed === 0 && this.released && brake > 0.05),
      forward = back ? brake : gas,
      stop = back ? gas : brake,
      way = back ? -1 : 1,
      top = back ? BACKWARDS : TOP_SPEED;
    this.throttle = damp(this.throttle, handbrake ? 0 : forward, 3, dt);
    const pull = handbrake
        ? 0
        : forward * PULL * this.strength * Math.min(1, 1.6 * Math.max(0, 1 - (this.speed * way) / top)),
      hold = Math.max(stop * BRAKE, handbrake ? HAND_BRAKE : 0) + ROLLING,
      hill = -this.line.at(this.s).dy * SLOPE,
      before = this.speed;
    // A brake only holds: it never pushes to the other side.
    let speed = before + (way * pull + hill) * dt;
    speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - hold * dt);
    // It stands still until somebody wants something: no slope is steep enough to roll away.
    if (forward < 0.05 && Math.abs(speed) < 0.15) speed = 0;
    // Through standing still, and not past it
    if (before * speed < 0) speed = 0;
    this.speed = clamp(speed, -BACKWARDS, TOP_SPEED);
    this.s = (((this.s + this.speed * dt) % length) + length) % length;
    this.settle();
  }
  /** Where a car of the train is, so many metres in front of the engine or behind it, and so long. */
  carAt(ahead: number, half: number): Pose {
    const { line, s } = this,
      a = line.at(s + ahead + half * BOGIE),
      b = line.at(s + ahead - half * BOGIE),
      dx = a.x - b.x,
      dz = a.z - b.z;
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      z: (a.z + b.z) / 2,
      yaw: wrapAngle(Math.atan2(dx, dz)),
      pitch: -Math.atan2(a.y - b.y, Math.hypot(dx, dz)),
      roll: 0,
      speed: this.speed,
    };
  }
  private settle() {
    const { x, y, z, yaw, pitch } = this.carAt(0, this.half);
    Object.assign(this, { x, y, z, yaw, pitch });
  }
}
