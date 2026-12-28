import type { CarInput } from '../core/controls';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import type { CarSpec } from './catalog';
import { Gearbox } from './gearbox';

/** What the car needs to know about the world. */
export interface Ground {
  height(x: number, z: number): number;
  surface(x: number, z: number): 'road' | 'grass' | 'water';
}

const GRAVITY = 14;

/**
 * An arcade car: the engine pushes along the car, the tyres remove sideways speed up to a limit, and
 * whatever is left is a slide. Ramps are heights in the ground; a car leaves them when the ground
 * falls away faster than gravity would pull.
 */
export class CarPhysics {
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  yaw = 0;
  yawRate = 0;
  steer = 0;
  pitch = 0;
  roll = 0;
  airborne = false;
  /** Sideways speed of the tyres, for smoke and noise. */
  slip = 0;
  /** Strength of the last landing, read and cleared by the game. */
  landed = 0;
  airTime = 0;
  /** Set when the car ran into the side of a ramp. */
  bumped = 0;
  readonly gearbox = new Gearbox();

  constructor(
    public spec: CarSpec,
    private ground: Ground,
  ) {}

  get speed() {
    return this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw);
  }

  place(x: number, z: number, yaw: number) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.y = this.ground.height(x, z);
    this.vx = this.vy = this.vz = this.yawRate = this.slip = this.pitch = this.roll = 0;
    this.airborne = false;
    this.airTime = 0;
    this.gearbox.gear = this.gearbox.mode === 'auto' ? 1 : this.gearbox.gear;
  }

  step(input: CarInput, dt: number) {
    const spec = this.spec;
    this.steer = damp(this.steer, input.steer, 18, dt);
    let fx = Math.sin(this.yaw),
      fz = Math.cos(this.yaw);
    let forward = this.vx * fx + this.vz * fz;
    // Right of the car, seen from above.
    let side = -this.vx * fz + this.vz * fx;
    const drive = this.gearbox.step(spec, forward, input, dt);

    if (!this.airborne) {
      const grass = this.ground.surface(this.x, this.z) === 'grass';
      const grip = spec.grip * (grass && !spec.offroad ? 0.72 : 1);

      forward += drive.accel * dt;
      const drag = 0.25 + (grass && !spec.offroad ? 1.6 : 0) + 0.0015 * forward * forward;
      const stop =
        drive.brake * 13 +
        (input.handbrake ? 5 : 0) +
        (drive.accel === 0 || forward * drive.accel < 0 ? 0.5 : 0) +
        drag;
      forward -= clamp(forward, -stop * dt, stop * dt);

      const sideGrip = (input.handbrake ? 0.3 : 1.25) * grip;
      side -= clamp(side * Math.min(1, 14 * dt), -sideGrip * dt, sideGrip * dt);
      this.slip = Math.abs(side) + (drive.brake > 0.8 && Math.abs(forward) > 8 ? 2 : 0);

      const maxAngle = lerp(0.62, 0.1, clamp(Math.abs(forward) / 42, 0, 1));
      const turn = (-forward * Math.tan(this.steer * maxAngle)) / (spec.length * 0.62);
      const limit = ((input.handbrake ? 1.7 : 1) * grip) / Math.max(3, Math.abs(forward));
      this.yawRate = damp(this.yawRate, clamp(turn, -limit, limit), 11, dt);

      this.vx = forward * fx - side * fz;
      this.vz = forward * fz + side * fx;
    } else {
      this.slip = 0;
      this.yawRate = damp(this.yawRate, 0, 0.8, dt);
    }

    this.yaw = wrapAngle(this.yaw + this.yawRate * dt);
    this.move(dt);

    fx = Math.sin(this.yaw);
    fz = Math.cos(this.yaw);
    if (!this.airborne) {
      const half = spec.length * 0.4;
      const rise =
        this.ground.height(this.x + fx * half, this.z + fz * half) -
        this.ground.height(this.x - fx * half, this.z - fz * half);
      const slope = Math.abs(rise) < 1.6 ? Math.atan2(rise, half * 2) : 0;
      this.pitch = damp(
        this.pitch,
        -slope - clamp(drive.accel * 0.006 - drive.brake * Math.sign(forward) * 0.045, -0.05, 0.06),
        12,
        dt,
      );
      this.roll = damp(this.roll, clamp(-this.yawRate * forward * 0.009, -0.12, 0.12), 8, dt);
    } else {
      this.pitch = damp(this.pitch, 0.12, 0.9, dt);
    }
  }

  private move(dt: number) {
    const nx = this.x + this.vx * dt,
      nz = this.z + this.vz * dt;
    const v = Math.hypot(this.vx, this.vz);
    const before = this.ground.height(this.x, this.z);
    if (v > 0.1) {
      const reach = this.spec.length * 0.45;
      if (this.ground.height(nx + (this.vx / v) * reach, nz + (this.vz / v) * reach) - this.y > 1.1) {
        this.bumped = v;
        this.vx *= -0.35;
        this.vz *= -0.35;
        return;
      }
    }
    this.x = nx;
    this.z = nz;
    const ground = this.ground.height(nx, nz);

    if (this.airborne) {
      this.airTime += dt;
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= ground) {
        this.landed = Math.max(0.01, -this.vy);
        this.y = ground;
        this.vy = 0;
        this.airborne = false;
      }
      return;
    }
    const climb = (ground - before) / dt;
    if (ground < this.y - 0.25 || (this.vy > 1 && climb < this.vy - 3)) {
      this.airborne = true;
      this.airTime = 0;
      this.y += this.vy * dt;
      return;
    }
    // Only slopes throw the car up. Kerbs are steps in the ground: much steeper than any ramp.
    this.vy = climb > 0.5 * v ? 0 : Math.max(0, climb);
    this.y = Math.abs(ground - this.y) < 0.3 ? damp(this.y, ground, 40, dt) : ground;
  }
}
