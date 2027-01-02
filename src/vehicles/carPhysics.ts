import type { CarInput } from '../core/controls';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import { CAR_CATALOG, type CarSpec } from './catalog';
import { Gearbox } from './gearbox';

/** What the car needs to know about the world. */
export interface Ground {
  /** `y` is where the wheel is now, for places with two levels. */
  height(x: number, z: number, y?: number): number;
  surface(x: number, z: number, y?: number): SurfaceUnderWheel;
  /** How deep the water is. Without it every ford is as deep as a river. */
  depth?(x: number, z: number, y?: number): number;
  /** Slopes pull at the car here. Without it the world is flat, apart from ramps. */
  hilly?(x: number, z: number): boolean;
  /** Water and ice on the road here, each from 0 to 1. Without it the weather is fine. */
  slippery?(x: number, z: number, y?: number): Slippery | undefined;
}
export interface Slippery {
  wet: number;
  ice: number;
}
type SurfaceUnderWheel = 'road' | 'dirt' | 'grass' | 'sand' | 'snow' | 'water' | 'ford';
/** What a plane cannot stand on. */
export const isWet = (kind: string) => kind === 'water' || kind === 'ford';
/** How much of its grip a normal car keeps, and what holds it back in m/s². Cars for rough ground do not care. */
const UNDER_WHEEL: Record<SurfaceUnderWheel, { grip: number; drag: number }> = {
  road: { grip: 1, drag: 0 },
  water: { grip: 1, drag: 0 },
  dirt: { grip: 0.8, drag: 0.25 },
  grass: { grip: 0.72, drag: 1.6 },
  sand: { grip: 0.64, drag: 1.9 },
  snow: { grip: 0.46, drag: 0.7 },
  ford: { grip: 0.6, drag: 1.4 },
};
/** What is left of the grip on a wet road, on wet grass, and on ice. Brakes lose a little less, or nobody would ever come to stand in front of a red light. */
const WET = { road: 0.76, soft: 0.88 },
  ICE = 0.42,
  BRAKES_KEEP = 0.25;
function holdIn({ wet, ice }: Slippery, soft: boolean, tune?: { wetGrip: number; iceGrip: number }): number {
  const rain = soft ? WET.soft : Math.min(1, WET.road * (tune?.wetGrip ?? 1));
  // Meadows do not freeze over, and snow is slippery enough.
  return lerp(1, rain, wet) * (soft ? 1 : lerp(1, Math.min(1, ICE * (tune?.iceGrip ?? 1)), ice));
}
/** How much more slowly somebody drives who has looked at the road. For all cars that no player drives. */
export const careful = (at: Slippery | undefined) => (at ? 1 - Math.max(0.15 * at.wet, 0.38 * at.ice) : 1);
/** A river holds back all cars, also those for rough ground, and more the faster they are: so much for the square of the speed. */
const WADES = 0.035;
/** And so much more when it is up to the roof: then a car only crawls. With the square of the speed, so that everybody always gets away. */
const DEEP = 1,
  /** The water of a river, in metres. */
  RIVER_DEEP = 0.55;
/** The highest place of the roof, in metres above the road. */
function roofOf({ id }: CarSpec): number {
  const { cabin, seat, body } = CAR_CATALOG[id];
  return Math.max(cabin?.high.y ?? 0, seat?.roof ?? 0, ...body.top.map(([, y]) => y));
}
/** In so deep water it is over the roof, in metres. High cars, those for rough ground, and stilts get further. */
export const drownsAt = (spec: CarSpec) =>
  Math.min(3.1, Math.max(1.6, roofOf(spec) + 0.15) + (spec.offroad ? 0.2 : 0) + Math.max(0, spec.lift ?? 0) * 2.5);
/** What the air takes, for the square of the speed. */
const AIR = 0.0015;
/** From this speed on, in m/s, the same turn of the wheel does less and less. At 300 km/h it would throw the car across all lanes otherwise. */
const CALM = 42;
/** How far the front wheels turn at most at this speed, in radians. Whoever steers a car in the game has to ask here. */
const steerLock = (speed: number) =>
  lerp(0.62, 0.1, clamp(Math.abs(speed) / CALM, 0, 1)) * Math.min(1, (CALM / Math.max(1, Math.abs(speed))) ** 2);
/** How far to turn the steering wheel, so that a car of this length turns by `rate` radians a second. For everybody who drives by the numbers. */
export const steerFor = (rate: number, length: number, speed: number) =>
  clamp(-Math.atan((rate * length * 0.62) / Math.max(2.5, Math.abs(speed))) / steerLock(speed), -1, 1);
/** Part of its weight that pulls a car downhill, in m/s². Less than in reality: hills are for fun. */
const DOWNHILL = 8;
/** How much faster than the ground a car has to rise until it leaves it, in m/s. */
const LEAVE = 1.75,
  /** Soft springs and big wheels stay on rough ground for longer. */
  LEAVE_ROUGH = 3.2;
/** Seconds after a landing in which the springs are still busy: the car sticks to the ground so many times better, or it would hop from hill to hill. */
const SETTLES = 0.6,
  STICKS = 2.5;
/** Whatever hill somebody lands on, so much of the speed is left at least. And the way down gives no more than so much. */
const KEEPS = 0.6,
  GAINS = 1.1;
/**
 * With the gas pressed, a hill holds nobody back by more than this part of the power of the engine. So every car gets up every
 * hill, also the small ones: being stuck halfway is no fun.
 */
const HELP_UPHILL = 0.25;
/**
 * Metres up for each metre ahead. Over the first number the wheels find no hold, and the car stays where it is: 68 degrees, for
 * all cars. The last one is no slope but a wall, such as the side of a tunnel.
 */
const TOO_STEEP = 2.5,
  WALL = 3.2;
/** Nobody gets so many metres higher in one step of the physics. */
const SUDDEN = 1.2;
/** Deeper than this, in metres, the car is in the ground. Uphill it is always a little late. */
const SUNK = 0.3;

const GRAVITY = 14;
/** That is 2.7 metres high, and a little more than a second. */
const JUMPS = 8.7;
/** Soft ground takes no more than this part of the power of a tuned car. */
const HOLDS_BACK = 0.36;
/** Here a spoiler presses as much as its number says, in m/s. And faster than that no wheel spins any more. */
const FAST = 40,
  SPINS = 14;

/**
 * An arcade car: the engine pushes along the car, the tyres remove sideways speed up to a limit, and
 * whatever is left is a slide. Ramps are heights in the ground; a car leaves them when the ground
 * falls away faster than gravity would pull.
 */
export class CarPhysics {
  /** How much of their grip the tyres have left: 1 is all of it. Flat ones have less. */
  hold = 1;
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
  /** How the ground leans sideways, in radians. */
  lean = 0;
  airborne = false;
  /** How fast the wheels turn, as metres a second at the tyre. In the air that has nothing to do with how fast the car is. */
  wheels = 0;
  /** Sideways speed of the tyres, for smoke and noise. */
  slip = 0;
  /** 1 while the wheels spin because the engine is too strong for the tyres. That is smoke, and no slide. */
  spins = 0;
  /** In water, and how deep it is, in metres. */
  wading = false;
  depth = 0;
  /** Strength of the last landing, read and cleared by the game. */
  landed = 0;
  airTime = 0;
  /** Seconds until the springs are quiet again after a landing. */
  private settling = 0;
  /** Set when the car ran into the side of a ramp. */
  bumped = 0;
  readonly gearbox = new Gearbox();
  /** Where the last step has ended, on the ground or over it. */
  private good = { x: 0, y: 0, z: 0 };

  constructor(
    public spec: CarSpec,
    private ground: Ground,
  ) {}

  get speed() {
    return this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw);
  }

  /** Water and ice on the road under the car. */
  get road(): Slippery | undefined {
    return this.ground.slippery?.(this.x, this.z, this.y);
  }
  /** What the weather leaves of the grip here: 1 is all of it. */
  get holds(): number {
    const { road } = this;
    if (!road) return 1;
    const kind = this.ground.surface(this.x, this.z, this.y);
    return holdIn(road, kind !== 'road' && kind !== 'dirt', this.spec.tune);
  }
  /** How much of the car is under water: 0 in a river, and 1 when it is over the roof. */
  get sunk() {
    return clamp((this.depth - RIVER_DEEP) / (drownsAt(this.spec) - RIVER_DEEP), 0, 1);
  }
  /** `y` is only needed below another road or in a tunnel. */
  place(x: number, z: number, yaw: number, y?: number) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.y = this.ground.height(x, z, y);
    this.vx = this.vy = this.vz = this.yawRate = this.slip = this.pitch = this.roll = this.lean = 0;
    this.airborne = false;
    this.airTime = this.wheels = this.settling = this.depth = 0;
    this.wading = false;
    this.good = { x, y: this.y, z };
    this.gearbox.gear = this.gearbox.mode === 'auto' ? 1 : this.gearbox.gear;
  }

  /** Off the ground with all four wheels, as high as a ball flies. Not in the air: there is nothing to push against. */
  jump(): boolean {
    if (this.airborne) return false;
    this.vy = JUMPS;
    this.airborne = true;
    this.airTime = 0;
    return true;
  }
  step(input: CarInput, dt: number) {
    const spec = this.spec;
    this.outOfTheGround();
    this.steer = damp(this.steer, input.steer, 18, dt);
    let fx = Math.sin(this.yaw),
      fz = Math.cos(this.yaw);
    let forward = this.vx * fx + this.vz * fz;
    // Right of the car, seen from above.
    let side = -this.vx * fz + this.vz * fx;
    const drive = this.gearbox.step(spec, forward, input, dt, this.airborne ? this.wheels : forward);
    const hills = this.ground.hilly?.(this.x, this.z) ?? false;

    if (!this.airborne) {
      const kind = this.ground.surface(this.x, this.z, this.y),
        under = UNDER_WHEEL[spec.offroad && kind !== 'ford' ? 'road' : kind];
      this.wading = kind === 'ford';
      this.depth = this.wading ? (this.ground.depth?.(this.x, this.z, this.y) ?? RIVER_DEEP) : 0;
      const { tune } = spec,
        soft = kind !== 'road',
        slippery = this.wading ? undefined : this.ground.slippery?.(this.x, this.z, this.y),
        weather = slippery ? holdIn(slippery, soft && kind !== 'dirt', tune) : 1,
        // A wing presses the car onto the road, the more the faster it is.
        grip =
          spec.grip *
          this.hold *
          weather *
          under.grip *
          (tune ? (soft ? tune.softGrip : 1) * (1 + tune.downforce * Math.min(2, (forward / FAST) ** 2)) : 1);
      if (hills) {
        const pull = this.pullOfTheSlope(input, forward);
        forward += pull.forward * dt;
        side += pull.side * dt;
      }

      // Wheels that spin: the rest of the power only makes smoke.
      const fades = tune ? 1 - tune.fade * Math.min(1, Math.abs(forward) / spec.gears[spec.gears.length - 1]) ** 2 : 1,
        wish = drive.accel > 0 ? drive.accel * fades : drive.accel,
        push = tune && Math.abs(forward) < SPINS ? clamp(wish, -tune.traction, tune.traction) : wish;
      forward += push * dt;
      // Tyres for the road get stuck also on cars that are made for rough ground.
      const stuck = soft && tune ? Math.max(0, tune.softDrag - 1) * 0.9 : 0,
        holds = stuck + under.drag * (tune?.softDrag ?? 1),
        // Whatever somebody has built, it gets away again.
        drag =
          0.25 +
          (tune ? Math.min(holds, spec.power * HOLDS_BACK) : holds) +
          (this.wading ? WADES + DEEP * this.sunk ** 1.5 : AIR * (spec.air ?? 1)) * forward * forward;
      const stop =
        drive.brake * 13 * (tune?.brakes ?? 1) * lerp(weather, 1, BRAKES_KEEP) +
        (input.handbrake ? 5 : 0) +
        (drive.accel === 0 || forward * drive.accel < 0 ? 0.5 : 0) +
        drag;
      forward -= clamp(forward, -stop * dt, stop * dt);

      const sideGrip = (input.handbrake ? 0.3 : 1.25) * grip;
      side -= clamp(side * Math.min(1, 14 * dt), -sideGrip * dt, sideGrip * dt);
      this.slip = Math.abs(side) + (drive.brake > 0.8 && Math.abs(forward) > 8 ? 2 : 0);
      this.spins = push === wish ? 0 : 1;

      const maxAngle = steerLock(forward);
      const turn = (-forward * Math.tan(this.steer * maxAngle)) / (spec.length * 0.62);
      const limit = ((input.handbrake ? 1.7 : 1) * grip) / Math.max(3, Math.abs(forward));
      this.yawRate = damp(this.yawRate, clamp(turn, -limit, limit), 11, dt);

      this.vx = forward * fx - side * fz;
      this.vz = forward * fz + side * fx;
    } else {
      this.wading = false;
      this.slip = 0;
      this.yawRate = damp(this.yawRate, 0, 0.8, dt);
    }
    if (this.airborne) this.spinFreely(drive.brake, input, dt);
    else this.wheels = damp(this.wheels, forward, 25, dt);

    this.yaw = wrapAngle(this.yaw + this.yawRate * dt);
    if (hills) this.moveOverHills(dt);
    else this.move(dt);

    fx = Math.sin(this.yaw);
    fz = Math.cos(this.yaw);
    if (!this.airborne) {
      // Not the whole limousine: over such a length a ramp would look like an edge.
      const half = (spec.length - (spec.stretch ?? 0)) * 0.4;
      const rise =
        this.ground.height(this.x + fx * half, this.z + fz * half, this.y) -
        this.ground.height(this.x - fx * half, this.z - fz * half, this.y);
      // More than that is no slope but an edge, over which one end of the car looks.
      const slope = Math.abs(rise) < (hills ? half * 2 * WALL : 1.6) ? Math.atan2(rise, half * 2) : 0;
      this.pitch = damp(
        this.pitch,
        -slope - clamp(drive.accel * 0.006 - drive.brake * Math.sign(forward) * 0.045, -0.05, 0.06),
        12,
        dt,
      );
      this.roll = damp(this.roll, clamp(-this.yawRate * forward * 0.009, -0.12, 0.12), 8, dt);
      this.lean = damp(this.lean, hills ? Math.atan(this.slopeTo(fz, -fx, spec.width * 0.5)) : 0, 12, dt);
    } else {
      // The nose follows the flight, a little late.
      const flight = Math.atan2(this.vy, Math.max(6, Math.hypot(this.vx, this.vz)));
      this.pitch = damp(this.pitch, clamp(-flight * 0.8, -0.5, 0.6), 1.8, dt);
    }
  }

  /** No road holds the wheels: the engine makes them race, up to the red line of the gear, and the brake stops them at once. */
  private spinFreely(brake: number, { handbrake, clutch }: CarInput, dt: number) {
    const { gear, mode } = this.gearbox,
      // With the clutch pressed the engine howls alone.
      throttle = this.gearbox.throttle * (mode === 'clutch' ? 1 - clutch : 1),
      { spec } = this,
      top = gear < 0 ? -spec.reverse : gear > 0 ? spec.gears[gear - 1] * 1.05 : 0;
    if (brake > 0.05 || handbrake) this.wheels = damp(this.wheels, 0, handbrake ? 8 : brake * 8, dt);
    else if (throttle > 0.05 && gear) {
      const more = top * throttle - this.wheels;
      if (more * gear > 0) this.wheels += Math.sign(more) * Math.min(Math.abs(more), throttle * spec.power * 3 * dt);
    } else this.wheels = damp(this.wheels, 0, 0.15, dt);
  }

  /**
   * Other cars, stones and walls push the car aside between two steps, and they know nothing of hills. Pushed into a slope it would be under the
   * ground, and there every way out looks like a wall: nobody ever came out again. So it is lifted onto the slope, or, when that
   * would be a jump up a wall, put back to where it was.
   */
  outOfTheGround() {
    const { good } = this,
      ground = this.ground.height(this.x, this.z, this.y),
      deep = ground - this.y;
    if (deep > SUNK) {
      const pushed = Math.hypot(this.x - good.x, this.z - good.z);
      if (deep <= SUDDEN + pushed * WALL) this.y = ground;
      else Object.assign(this, good);
    }
    this.good = { x: this.x, y: this.y, z: this.z };
  }

  /** How steep the ground is in a direction: metres up for each metre. */
  private slopeTo(dx: number, dz: number, reach: number) {
    const { x, z, y, ground } = this,
      rise = ground.height(x + dx * reach, z + dz * reach, y) - ground.height(x - dx * reach, z - dz * reach, y);
    return clamp(rise / (reach * 2), -1.2, 1.2);
  }
  private pullOfTheSlope(input: CarInput, speed: number) {
    const fx = Math.sin(this.yaw),
      fz = Math.cos(this.yaw),
      half = this.spec.length * 0.4,
      pull = (slope: number) => (-DOWNHILL * slope) / Math.hypot(1, slope);
    // An automatic car does not roll away while nobody touches a pedal.
    const held = this.gearbox.mode === 'auto' && Math.abs(speed) < 0.5 && input.gas < 0.05 && input.brake < 0.05;
    const along = pull(this.slopeTo(fx, fz, half)),
      most = this.spec.power * HELP_UPHILL,
      // Only against the pedal: whoever lets go rolls down as before.
      { gear, throttle } = this.gearbox,
      forward = throttle > 0.05 && along * gear < 0 ? clamp(along, -most, most) : along;
    return { forward: held ? 0 : forward, side: held ? 0 : pull(this.slopeTo(-fz, fx, 1)) };
  }

  /**
   * Over land with hills: the car follows the ground up and down, and leaves it where the ground falls away faster than
   * the car falls.
   */
  private moveOverHills(dt: number) {
    const nx = this.x + this.vx * dt,
      nz = this.z + this.vz * dt,
      v = Math.hypot(this.vx, this.vz),
      before = this.ground.height(this.x, this.z, this.y);
    if (v > 0.1) {
      const reach = this.spec.length * 0.45,
        ahead = this.ground.height(nx + (this.vx / v) * reach, nz + (this.vz / v) * reach, this.y);
      const steep = (ahead - this.y) / reach;
      if (steep > WALL) {
        this.bumped = v;
        this.vx *= -0.35;
        this.vz *= -0.35;
        return;
      }
      if (steep > TOO_STEEP && !this.airborne) {
        // It runs out of speed, and the slope pulls it down again. Nobody is thrown back by a hill.
        const left = Math.exp(-9 * dt);
        this.vx *= left;
        this.vz *= left;
        // It climbs no further, or it would hop.
        this.vy = 0;
        return;
      }
    }
    const ground = this.ground.height(nx, nz, this.y);
    // A step in the rock that is too low for a wall. Without this the car would be lifted on top of it at once.
    if (ground - this.y > SUDDEN) {
      this.bumped = v;
      this.vx *= -0.35;
      this.vz *= -0.35;
      return;
    }
    this.x = nx;
    this.z = nz;
    const climb = clamp((ground - before) / dt, -v, v);
    if (this.airborne) {
      this.airTime += dt;
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y > ground) return;
      // Coming down along a slope is soft.
      this.landed = Math.max(0.01, (climb - this.vy) / Math.hypot(1, climb / Math.max(v, 1)));
      this.y = ground;
      // What goes straight into the slope is gone, and only what goes along it is left. Uphill that is less, downhill a little more.
      const slope = climb / Math.max(v, 1),
        along = (v + this.vy * slope) / (1 + slope * slope),
        kept = v > 1 ? clamp(along / v, KEEPS, GAINS) : 1;
      this.vx *= kept;
      this.vz *= kept;
      this.vy = climb * kept;
      this.settling = SETTLES;
      this.airborne = false;
      return;
    }
    this.settling = Math.max(0, this.settling - dt);
    const leave = (this.spec.offroad ? LEAVE_ROUGH : LEAVE) * (this.settling > 0 ? STICKS : 1);
    if (this.vy - climb > leave || ground < this.y - 0.7) {
      this.airborne = true;
      this.airTime = 0;
      this.y += this.vy * dt;
      return;
    }
    this.vy = damp(this.vy, climb, 9, dt);
    this.y = damp(this.y + climb * dt, ground, 30, dt);
  }

  private move(dt: number) {
    const nx = this.x + this.vx * dt,
      nz = this.z + this.vz * dt;
    const v = Math.hypot(this.vx, this.vz);
    const before = this.ground.height(this.x, this.z);
    if (v > 0.1) {
      // A limousine looks no further ahead than the car it was: on a ramp the ground is higher there, and that is no wall.
      const reach = (this.spec.length - (this.spec.stretch ?? 0)) * 0.45;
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
