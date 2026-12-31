import type { CarInput } from '../core/controls';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import { type Ground, isWet } from './carPhysics';

/** Speeds in m/s: it leaves the ground, flies without any pedal, with the gas, and with the brake. */
const TAKE_OFF = 27,
  CRUISE = 44,
  FAST = 60,
  SLOW = 32;
/** Metres a second up with the gas and down with the brake. */
const CLIMB = 13,
  SINK = 12;
/** Nobody flies higher than this. */
const CEILING = 420;
/** It pulls up by itself when the ground so many seconds ahead comes closer than so many metres. */
const LOOK_AHEAD = 1.3,
  CLEAR = 7;
/** Metres up for each metre: more than this is no place to land. */
const TOO_STEEP = 0.16;
/** Furthest lean in a turn, and how fast it turns then, in radians a second. */
const BANK = 0.95,
  TURN = 0.72;
/** Seconds for a roll. */
const ROLL_SECONDS = 1.1;

/** The world as a plane needs it. */
export interface Air extends Ground {
  /** The top of whatever is below somebody at the height `y`: a hill, a bridge, or water, which is no place to land. */
  below(x: number, z: number, y: number): { y: number; water: boolean };
}
/** The world ends here; behind it the wind turns everybody around. */
export interface Edges {
  west: number;
  east: number;
  north: number;
  south: number;
}

/**
 * A plane for somebody with a steering wheel and two pedals: gas is up, brake is down, and without a pedal it flies straight on.
 * It cannot stall, it does not break, and it pulls up in front of a mountain by itself.
 */
export class PlanePhysics {
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  /** Along its nose, m/s. Backwards on the ground is negative. */
  speed = 0;
  vy = 0;
  /** Nose up is negative, as in the cars. */
  pitch = 0;
  /** Right wing down is positive. */
  roll = 0;
  flying = false;
  /** 0 idles, 1 is everything the engine has. */
  throttle = 0;
  /** Set for one step when the wheels touch the ground: how fast it came down. */
  landed = 0;
  /** The same, until somebody has seen it: a frame may have many steps. */
  touched = 0;
  /** Set when it leaves the ground, until somebody has seen it. */
  tookOff = false;
  /** The wind turns it around at the moment. */
  turned = false;
  private bank = 0;
  /** Radians of a roll that are still to do. */
  private rolling = 0;
  private wasHeld = false;

  constructor(
    private readonly ground: Air,
    private readonly edges: Edges,
  ) {}

  place(x: number, z: number, yaw: number, y?: number) {
    Object.assign(this, { x, z, yaw, y: this.ground.height(x, z, y), speed: 0, vy: 0, pitch: 0, roll: 0, throttle: 0 });
    this.flying = this.turned = this.tookOff = false;
    this.bank = this.rolling = this.landed = this.touched = 0;
  }
  /** Stands still on the ground, so that one can get out. */
  get parked() {
    return !this.flying && Math.abs(this.speed) < 1.5;
  }

  step(input: CarInput, dt: number) {
    this.landed = 0;
    if (this.flying) this.fly(input, dt);
    else this.taxi(input, dt);
    this.roll = this.bank + this.rolling;
  }

  private forward(dt: number) {
    this.x += Math.sin(this.yaw) * this.speed * dt;
    this.z += Math.cos(this.yaw) * this.speed * dt;
  }
  private taxi(input: CarInput, dt: number) {
    const { ground } = this;
    this.throttle = damp(this.throttle, input.gas, 3, dt);
    const push = input.gas * 5.5,
      // Slowly backwards, or it would stand in front of a wall for ever.
      stop = this.speed > 0.2 ? input.brake * 13 : 0,
      back = input.brake > 0.1 && this.speed <= 0.2 ? 4 * input.brake : 0;
    this.speed += (push - back) * dt;
    this.speed -= clamp(this.speed, -(stop + 0.7) * dt, (stop + 0.7) * dt);
    this.speed = clamp(this.speed, -4, FAST);
    const rate = clamp(this.speed / 7, -1, 1) * lerp(0.85, 0.3, clamp(Math.abs(this.speed) / 30, 0, 1));
    this.yaw = wrapAngle(this.yaw - input.steer * rate * dt);
    this.bank = damp(this.bank, 0, 6, dt);
    this.rolling = 0;
    this.forward(dt);
    const floor = ground.height(this.x, this.z, this.y + 1),
      wet = isWet(ground.surface(this.x, this.z, this.y));
    if (floor < this.y - 1.5 || wet || (this.speed > TAKE_OFF && input.gas > 0.15)) {
      // Over an edge, or fast enough. Over water it hops up again: nobody has to swim.
      this.flying = this.tookOff = true;
      this.vy = wet ? 5 : 1.5;
      this.speed = Math.max(this.speed, SLOW);
      return;
    }
    this.y = damp(this.y, floor, 30, dt);
    this.pitch = damp(this.pitch, -Math.atan(this.slope()), 8, dt);
  }
  /** Metres up for each metre ahead. */
  private slope(reach = 3) {
    const dx = Math.sin(this.yaw) * reach,
      dz = Math.cos(this.yaw) * reach,
      { x, y, z, ground } = this;
    return (ground.height(x + dx, z + dz, y + 1) - ground.height(x - dx, z - dz, y + 1)) / (reach * 2);
  }

  private fly(input: CarInput, dt: number) {
    const { ground } = this,
      steer = this.steerHome() ?? input.steer;
    this.throttle = damp(this.throttle, 0.55 + input.gas * 0.45 - input.brake * 0.35, 3, dt);
    this.speed = damp(this.speed, CRUISE + input.gas * (FAST - CRUISE) - input.brake * (CRUISE - SLOW), 0.7, dt);
    this.bank = damp(this.bank, clamp(steer, -1, 1) * BANK, 3.2, dt);
    this.yaw = wrapAngle(this.yaw - (this.bank / BANK) * TURN * dt);
    if (input.handbrake && !this.wasHeld && !this.rolling) this.rolling = Math.PI * 2 * (steer < 0 ? -1 : 1);
    this.wasHeld = input.handbrake;
    if (this.rolling) {
      const left = Math.abs(this.rolling) - (Math.PI * 2 * dt) / ROLL_SECONDS;
      this.rolling = left > 0 ? Math.sign(this.rolling) * left : 0;
    }

    const { y: under, water } = ground.below(this.x, this.z, this.y),
      high = this.y - under,
      far = this.speed * LOOK_AHEAD,
      reach = (m: number) => ground.below(this.x + Math.sin(this.yaw) * m, this.z + Math.cos(this.yaw) * m, this.y).y,
      ahead = Math.max(reach(far), reach(far / 2)),
      flat = Math.abs(ahead - under) / far < TOO_STEEP;
    let want = input.gas * CLIMB - input.brake * SINK;
    if (this.y > CEILING) want = Math.min(want, 0);
    // Softer the lower it is: everybody lands well.
    const lands = input.brake > 0.1 && flat && !water && !this.rolling;
    if (want < 0) want = Math.max(want, -(1.4 + Math.max(0, high) * 0.4));
    if (!lands) want = Math.max(want, (Math.max(ahead, under) + CLEAR - this.y) / LOOK_AHEAD);
    this.vy = damp(this.vy, want, want > this.vy ? 3 : 1.6, dt);
    this.forward(dt);
    this.y += this.vy * dt;
    const { y: floor } = ground.below(this.x, this.z, this.y);
    if (this.y <= floor) {
      this.y = floor;
      if (lands) {
        this.landed = this.touched = Math.max(0.1, -this.vy);
        this.flying = false;
        this.vy = 0;
      } else this.vy = Math.max(this.vy, 2);
    }
    this.pitch = damp(this.pitch, -Math.atan2(this.vy, this.speed) * 1.15, 5, dt);
  }
  /** Behind the edge of the world: the way to steer back. */
  private steerHome(): number | undefined {
    const { west, east, north, south } = this.edges,
      out = this.x < west || this.x > east || this.z < north || this.z > south;
    // Until it really looks back at the island, or it would fly along the edge.
    if (out) this.turned = true;
    if (!this.turned) return undefined;
    const home = Math.atan2((west + east) / 2 - this.x, (north + south) / 2 - this.z),
      off = wrapAngle(home - this.yaw);
    if (!out && Math.abs(off) < 0.5) this.turned = false;
    return clamp(-off * 2, -1, 1);
  }

  /** Came down on something with its top at this height: up again. False for whoever runs into its side. */
  hop(top: number): boolean {
    if (!this.flying || this.y < top - 1) return false;
    this.y = top;
    this.vy = Math.max(this.vy, 2.5);
    return true;
  }
  /** Against a house. It bounces off like a ball; returns how hard. */
  bounce(nx: number, nz: number, depth: number): number {
    this.x += nx * depth;
    this.z += nz * depth;
    const vx = Math.sin(this.yaw) * this.speed,
      vz = Math.cos(this.yaw) * this.speed,
      into = -(vx * nx + vz * nz);
    if (into <= 0) return 0;
    if (this.flying) {
      this.yaw = Math.atan2(vx + nx * into * 2, vz + nz * into * 2);
      this.vy = Math.max(this.vy, 7);
    } else this.speed *= -0.25;
    return into;
  }
}
