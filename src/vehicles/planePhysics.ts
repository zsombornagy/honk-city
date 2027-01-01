import type { CarInput } from '../core/controls';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import { type Ground, isWet } from './carPhysics';
import { PLANES, type PlaneSpec } from './planes';

/** Nobody flies higher than this. */
const CEILING = 650;
/** Metres up for each metre: more than this is no place to land. */
const TOO_STEEP = 0.2;
/** How far it leans with the wheel all the way around. Not onto its side: from there nobody finds the horizon again. */
const BANK = 1.2;
/** Seconds for a roll with the button. */
const ROLL_SECONDS = 1;
/** What a dive gives and a climb takes, in m/s². A little more than in the world outside: one has to feel it in the two seconds of a dive. */
const GRAVITY = 13;
/** Slower than this share of its slowest level speed the nose falls by itself. */
const STALL = 0.75;
/** Coming down faster than this, in m/s, is no landing but a bump. */
const HARD = 11;
/** Not steeper than this right after the start, in radians. */
const STEEPEST_START = 0.42;
/** The lever stands here after the start. */
const USUAL_POWER = 0.65;
/** Steps of the lever with two paddles. */
const LEVER_STEP = 0.2;

/** The world as a plane needs it. */
export interface Air extends Ground {
  /** The top of whatever is below somebody at the height `y`: a hill, a bridge, or water. */
  below(x: number, z: number, y: number): { y: number; water: boolean };
}
/** The world ends here; behind it the wind turns everybody around. */
export interface Edges {
  west: number;
  east: number;
  north: number;
  south: number;
}
export interface Vector {
  x: number;
  y: number;
  z: number;
}
const dot = (a: Vector, b: Vector) => a.x * b.x + a.y * b.y + a.z * b.z;
const sum = (a: Vector, p: number, b: Vector, q: number): Vector => ({
  x: a.x * p + b.x * q,
  y: a.y * p + b.y * q,
  z: a.z * p + b.z * q,
});
const cross = (a: Vector, b: Vector): Vector => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const unit = (v: Vector): Vector => {
  const long = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / long, y: v.y / long, z: v.z / long };
};
const turned = ({ x, y, z }: Vector, a: number): Vector => ({
  x: x * Math.cos(a) + z * Math.sin(a),
  y,
  z: z * Math.cos(a) - x * Math.sin(a),
});

/**
 * A plane that goes where its nose points. The nose can point anywhere, also straight up and backwards over the head, so it is no angle but two
 * arrows: `ahead` and `top`. Diving makes it fast and climbing costs speed.
 *
 * It does not break. Whoever flies into something bounces off and flies on: starting again at the airport each time would be no fun.
 */
export class PlanePhysics {
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  /** Along its nose, m/s. Backwards on the ground is negative. */
  speed = 0;
  /** Nose up is negative, as in the cars. Never more than a quarter turn: behind that the plane flies the other way, on its back. */
  pitch = 0;
  /** Right wing down is positive. */
  roll = 0;
  ahead: Vector = { x: 0, y: 0, z: 1 };
  top: Vector = { x: 0, y: 1, z: 0 };
  flying = false;
  /** On the water, on its floats. */
  afloat = false;
  /** Where the lever for the power stands, 0 to 1. */
  lever = USUAL_POWER;
  /** 0 idles, 1 is everything the engine has. */
  throttle = 0;
  /** Set for one step when it lands: how fast it came down. */
  landed = 0;
  /** The same, until somebody has seen it: a frame may have many steps. */
  touched = 0;
  /** How hard it bumped into the ground or the water, until somebody has seen it. */
  bumped = 0;
  /** Set when it leaves the ground, until somebody has seen it. */
  tookOff = false;
  /** How fast it was before it had to wait. */
  private before?: number;
  /** The wind turns it around at the moment. */
  turned = false;
  /** How much the nose is being pulled up: the hand on the stick is never as quick as a switch. */
  private pull = 0;
  /** It has just taken off, and the pedal is still down that made it roll. That was no wish for a loop. */
  private fresh = false;
  /** It has just come down, and the nose is still pulled up a little for that. That was no wish to take off again. */
  private settling = false;
  /** Radians of a roll that are still to do. */
  private rolling = 0;
  private wasHeld = false;

  constructor(
    private readonly ground: Air,
    private readonly edges: Edges,
    public spec: PlaneSpec = PLANES[0],
  ) {}

  place(x: number, z: number, yaw: number, y?: number) {
    Object.assign(this, { x, z, y: this.ground.height(x, z, y), speed: 0, throttle: 0, lever: USUAL_POWER });
    this.flying = this.turned = this.tookOff = this.afloat = this.fresh = this.settling = false;
    this.before = undefined;
    this.rolling = this.landed = this.touched = this.bumped = this.pull = 0;
    this.point(yaw);
  }
  /** Level, and looking this way. */
  point(yaw: number, pitch = 0) {
    this.ahead = { x: Math.sin(yaw) * Math.cos(pitch), y: -Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) };
    this.top = { x: Math.sin(yaw) * Math.sin(pitch), y: Math.cos(pitch), z: Math.cos(yaw) * Math.sin(pitch) };
    this.measure();
  }
  /** It hangs in the air and waits for the start of a game. Its speed is 0 then, or others would see it tremble: they guess from the speed where it is by now. */
  get waits() {
    return this.before !== undefined;
  }
  set waits(on: boolean) {
    if (on === this.waits) return;
    if (on) {
      this.before = this.speed;
      this.speed = 0;
    } else {
      this.speed = this.before!;
      this.before = undefined;
    }
  }
  /** Stands still on the ground, so that one can get out. */
  get parked() {
    return !this.flying && Math.abs(this.speed) < 1.5;
  }
  get velocity(): Vector {
    return sum(this.ahead, this.speed, this.ahead, 0);
  }
  get vy() {
    return this.ahead.y * this.speed;
  }

  step(input: CarInput, dt: number) {
    this.landed = 0;
    if (this.waits) return;
    this.setLever(input);
    if (this.flying) this.fly(input, dt);
    else this.taxi(input, dt);
  }
  /** The gear stick is the lever: every gear is a place for it. Two paddles move it step by step. */
  private setLever({ stick, shiftUp, shiftDown }: CarInput) {
    if (stick) this.lever = stick < 0 ? 0 : clamp((stick - 1) / 5, 0, 1);
    this.lever = clamp(this.lever + (Number(shiftUp) - Number(shiftDown)) * LEVER_STEP, 0, 1);
  }
  /** The triggers of a controller push the lever for as long as they are held. */
  private power({ boost = 0 }: CarInput) {
    return boost > 0 ? lerp(this.lever, 1, boost) : lerp(this.lever, 0, -boost);
  }

  /** Angles for everybody who wants to know them. */
  private measure() {
    const { ahead, top } = this,
      left = cross(top, ahead);
    this.pitch = -Math.asin(clamp(ahead.y, -1, 1));
    // Straight up or down there is no such thing as north: then the last one still counts.
    if (Math.hypot(ahead.x, ahead.z) > 0.03) {
      this.yaw = Math.atan2(ahead.x, ahead.z);
      this.roll = Math.atan2(left.y, top.y);
    }
  }
  private move(dt: number) {
    const { ahead, speed } = this;
    this.x += ahead.x * speed * dt;
    this.y += ahead.y * speed * dt;
    this.z += ahead.z * speed * dt;
  }

  private taxi(input: CarInput, dt: number) {
    const { ground, spec } = this;
    this.throttle = damp(this.throttle, input.gas, 3, dt);
    const push = input.gas * spec.push,
      // Slowly backwards, or it would stand in front of a wall for ever.
      stop = this.speed > 0.2 ? input.brake * (this.afloat ? 5 : 13) : 0,
      back = input.brake > 0.1 && this.speed <= 0.2 ? 4 * input.brake : 0;
    this.speed += (push - back) * dt;
    const drag = stop + (this.afloat ? 2 : 0.7);
    this.speed = clamp(this.speed - clamp(this.speed, -drag * dt, drag * dt), -4, spec.fast);
    const rate = clamp(this.speed / 7, -1, 1) * lerp(0.85, 0.3, clamp(Math.abs(this.speed) / 30, 0, 1)),
      yaw = wrapAngle(this.yaw - input.steer * rate * dt);
    this.rolling = this.pull = 0;
    this.x += Math.sin(yaw) * this.speed * dt;
    this.z += Math.cos(yaw) * this.speed * dt;
    const { y: under, water } = ground.below(this.x, this.z, this.y + 1),
      wet = water || isWet(ground.surface(this.x, this.z, this.y)),
      floor = wet ? under : ground.height(this.x, this.z, this.y + 1),
      lift = input.lift ?? input.gas;
    this.afloat = wet && spec.floats;
    // Let go, slow by now, or pulled so hard that it can only mean: up again
    if (lift < 0.15 || lift > 0.5 || this.speed < spec.takeOff * 0.7) this.settling = false;
    const quick = this.speed > spec.takeOff && lift > 0.15 && !this.settling;
    // Whoever forgets to pull leaves the ground a little later, and not at the end of the runway. But nobody who has just landed.
    const late = this.speed > spec.takeOff * 1.35 && input.gas > 0.15 && !this.settling;
    if (floor < this.y - 1.5 || (wet && !spec.floats) || quick || late) {
      this.flying = this.tookOff = this.fresh = true;
      this.afloat = false;
      this.speed = Math.max(this.speed, spec.takeOff);
      this.point(yaw, wet && !spec.floats ? -0.35 : -0.08);
      return;
    }
    this.y = damp(this.y, floor, 30, dt);
    const slope = this.afloat ? 0 : Math.atan(this.slope(yaw));
    this.point(yaw, damp(this.pitch, -slope, 8, dt));
  }
  /** Metres up for each metre ahead. */
  private slope(yaw = this.yaw, reach = 3) {
    const dx = Math.sin(yaw) * reach,
      dz = Math.cos(yaw) * reach,
      { x, y, z, ground } = this;
    return (ground.height(x + dx, z + dz, y + 1) - ground.height(x - dx, z - dz, y + 1)) / (reach * 2);
  }

  /** The nose comes up by this angle, towards wherever the top is at the moment. */
  private lift(angle: number) {
    const { ahead, top } = this;
    this.ahead = sum(ahead, Math.cos(angle), top, Math.sin(angle));
    this.top = sum(top, Math.cos(angle), ahead, -Math.sin(angle));
  }
  /** The right wing goes down by this angle. */
  private lean(angle: number) {
    const left = cross(this.top, this.ahead);
    this.top = sum(this.top, Math.cos(angle), left, -Math.sin(angle));
  }
  private fly(input: CarInput, dt: number) {
    const { spec } = this,
      home = this.wayHome(),
      steer = home ?? input.steer,
      lift = home === undefined ? clamp(input.lift ?? input.gas - input.brake, -1, 1) : 0;
    if (lift < 0.3) this.fresh = false;
    this.pull = damp(this.pull, this.fresh ? clamp((STEEPEST_START + this.pitch) * 3, 0, lift) : lift, 7, dt);

    // The speed: the engine, and what a dive gives
    const want = lerp(spec.slow, spec.fast, this.power(input)),
      engine = clamp((want - this.speed) * 0.5, -spec.push * 0.6, spec.push * 0.7);
    this.throttle = damp(this.throttle, 0.25 + this.power(input) * 0.75, 3, dt);
    this.speed = clamp(this.speed + (engine - GRAVITY * this.ahead.y) * dt, spec.slow * 0.4, spec.dive);

    // The nose. Without air over the wings it does not do much.
    const grip = clamp(this.speed / spec.slow, 0.3, 1);
    this.lift(this.pull * spec.pitch * (this.pull < 0 ? 0.75 : 1) * grip * dt);
    const stall = spec.slow * STALL - this.speed;
    if (stall > 0) this.drop(stall * 0.12 * dt);
    if (this.y > CEILING) this.drop(Math.max(0, this.ahead.y + 0.05) * 2 * dt);
    if (home !== undefined) this.drop(this.ahead.y * 2 * dt);

    this.leanWith(steer, input.handbrake, dt);
    this.ahead = unit(this.ahead);
    this.top = unit(sum(this.top, 1, this.ahead, -dot(this.top, this.ahead)));
    this.measure();
    this.move(dt);
    this.meetTheGround(lift);
  }
  /** The nose goes towards the ground, or up to the horizon when the angle is negative, whichever side is up. */
  private drop(angle: number) {
    const flat = Math.hypot(this.ahead.x, this.ahead.z),
      left = cross(this.top, this.ahead),
      // Straight up there is no side to which it falls. Then over its back, or it would hang on its tail for ever.
      axis =
        flat < 0.02 ? unit({ x: left.x, y: 0, z: left.z }) : { x: this.ahead.z / flat, y: 0, z: -this.ahead.x / flat },
      about = (v: Vector): Vector =>
        sum(sum(v, Math.cos(angle), cross(axis, v), Math.sin(angle)), 1, axis, dot(axis, v) * (1 - Math.cos(angle)));
    this.ahead = about(this.ahead);
    this.top = about(this.top);
  }
  private leanWith(steer: number, button: boolean, dt: number) {
    const { spec, ahead } = this,
      left = cross(this.top, ahead),
      bank = Math.atan2(left.y, this.top.y),
      /** 1 on the level, 0 straight up or down, where nothing says which way is upright. */
      level = Math.sqrt(Math.max(0, 1 - ahead.y * ahead.y));
    if (button && !this.wasHeld && !this.rolling) this.rolling = Math.PI * 2 * (steer < 0 ? -1 : 1);
    this.wasHeld = button;
    if (this.rolling) {
      const part = Math.min(Math.abs(this.rolling), (Math.PI * 2 * dt) / ROLL_SECONDS) * Math.sign(this.rolling);
      this.rolling = Math.abs(this.rolling) - Math.abs(part) < 1e-6 ? 0 : this.rolling - part;
      this.lean(part);
    } else {
      // In a loop it stays on its back until it comes around. Otherwise it would turn upright at the top, and no loop was ever finished.
      const loops = this.pull > 0.35 && Math.abs(steer) < 0.25 && (this.top.y < 0.25 || Math.abs(ahead.y) > 0.6);
      if (!loops) {
        const rate = clamp(wrapAngle(clamp(steer, -1, 1) * BANK - bank) * 4, -spec.roll, spec.roll);
        this.lean((rate * level + steer * spec.roll * (1 - level)) * dt);
      }
    }
    // It goes around to the side to which it leans, also without pulling: that is what a steering wheel is for.
    const around = -spec.turn * Math.sin(bank) * level * (this.rolling ? 0 : 1) * dt;
    this.ahead = turned(this.ahead, around);
    this.top = turned(this.top, around);
  }

  private meetTheGround(lift: number) {
    const { ground, spec } = this,
      { y: floor, water } = ground.below(this.x, this.z, this.y + 1);
    if (this.y > floor) return;
    const down = -this.vy,
      steep = water ? 0 : Math.abs(this.slope(this.yaw, 5)),
      lands = down < HARD && this.top.y > 0.75 && steep < TOO_STEEP && (!water || spec.floats) && !this.rolling;
    if (lands && lift < 0.5) {
      this.y = floor;
      this.landed = this.touched = Math.max(0.1, down);
      this.flying = false;
      this.settling = true;
      this.afloat = water;
      this.point(this.yaw);
      return;
    }
    // Off it again like a stone that hops over a lake
    const reach = 6,
      high = (dx: number, dz: number) => (water ? floor : ground.below(this.x + dx, this.z + dz, this.y + 4).y),
      normal = unit({
        x: high(-reach, 0) - high(reach, 0),
        y: reach * 2,
        z: high(0, -reach) - high(0, reach),
      }),
      into = -dot(this.ahead, normal);
    this.y = floor + 0.3;
    if (into > 0) this.turnAway(normal, into);
    else if (this.ahead.y < 0.1) this.turnAway({ x: 0, y: 1, z: 0 }, Math.max(0, -this.ahead.y) + 0.05);
  }
  /** Something is in the way, and `normal` points out of it. `into` is how directly the nose points at it. */
  private turnAway(normal: Vector, into: number) {
    const hard = into * this.speed;
    this.ahead = unit(sum(this.ahead, 1, normal, into * 1.25 + 0.12));
    // Upright again, or one would bump along on one's head.
    const up = { x: 0, y: 1, z: 0 };
    this.top = unit(sum(up, 1, this.ahead, -dot(up, this.ahead)));
    this.rolling = 0;
    this.speed = Math.max(this.speed * (1 - 0.35 * into), this.spec.slow * 0.8);
    this.bumped = Math.max(this.bumped, hard, 1);
    this.measure();
  }

  /** Behind the edge of the world: the way to steer back. */
  private wayHome(): number | undefined {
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
    if (this.ahead.y < 0.1) this.turnAway({ x: 0, y: 1, z: 0 }, Math.max(0, -this.ahead.y));
    return true;
  }
  /** Against a house. It bounces off like a ball; returns how hard. */
  bounce(nx: number, nz: number, depth: number): number {
    this.x += nx * depth;
    this.z += nz * depth;
    const into = -(this.ahead.x * nx + this.ahead.z * nz),
      hard = into * this.speed;
    if (hard <= 0) return 0;
    if (this.flying) this.turnAway({ x: nx, y: 0.15, z: nz }, into);
    else this.speed *= -0.25;
    return hard;
  }
}
