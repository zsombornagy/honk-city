import type { CarInput } from '../../core/controls';
import { clamp, wrapAngle } from '../../core/math';
import { CarMesh } from '../../vehicles/carMesh';
import { CarPhysics, steerLock } from '../../vehicles/carPhysics';
import { type CarId, type CarSpec, carSpec } from '../../vehicles/catalog';
import type { Colliders } from '../../world/colliders';
import type { Driver } from '../../world/driver';
import type { LooseThings } from '../../world/looseThings';
import { type Contact, circlesOf, type MovingBody, outlineOf } from '../../world/motion';
import type { Point, WorldGround } from '../../world/plan';

/** The player, as far as police and thieves care. */
export interface PlayerBody extends MovingBody {
  yaw: number;
  mass: number;
}
/** What a car of the game has to know about the world. */
export interface Around {
  obstacles: Colliders;
  ground: WorldGround;
  /** They clear their way as the player does, or a forest would be safe from them. */
  loose?: Pick<LooseThings, 'knock'>;
  /** Calm people on the same road. */
  traffic?: readonly Driver[];
}
/** `into` is how fast the two cars hit each other. */
export interface ChaseContact extends Contact {
  into: number;
  car: RoadCar;
}

/** Metres of water in which the police turn around: a little deeper than anybody gets whom they chase, see `SHARED_DEPTH`. */
export const TOO_DEEP = 1.55;
/** Seconds in which nobody steers after a hard bump. */
const DIZZY = 0.9;
const HELPLESS: CarInput = {
  steer: 0,
  gas: 0,
  brake: 0,
  clutch: 0,
  handbrake: false,
  shiftUp: false,
  shiftDown: false,
};
/** The physics never moves on by more than this, in seconds: as fine as that of the player. */
const STEP = 1 / 120;
/** The car is pushed out of a wall by no more than this for each metre a second. */
const BOUNCE = 1.2;
/** Seconds against something until the driver backs out, how long that takes, and how long it then drives past the thing: first on one side, then on the other. */
const JAMMED = 0.8,
  BACKS_OUT = 1.6,
  PAST_IT = 2.6;
/** So much of the grip is used in a bend. The rest is for mistakes. */
const CAREFUL = 0.8;
/** Metres to the side at which somebody passes another car, and how wide a car in the way is. */
const PASSES = 3.4,
  IN_THE_WAY = 2.4;

/**
 * A car that is driven by the game and goes where it is told. It has the same physics as the car of the player: it needs room for a bend, brakes
 * before it, slides when it is too fast, and leans. What is here is only the driver: two feet and a steering wheel.
 */
export class RoadCar {
  readonly mesh: CarMesh;
  readonly spec: CarSpec;
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  /** Along the car. Whoever changes it from outside brakes or pushes the car. */
  speed = 0;
  /** Seconds in which nobody steers after a bump. */
  dizzy = 0;
  /** A bump at more than so many m/s sends it sliding. */
  protected steady = 1.5;
  /** For the traffic: it pushes, and feels that itself. */
  readonly pushes = true;
  private physics?: CarPhysics;
  private ground?: WorldGround;
  /** The speed at the end of the last step, to see whether somebody has changed it. */
  private known = 0;
  /** How a bump sends it away. It counts from the next step on. */
  private blow?: { px: number; pz: number; spin: number };
  /** The last place on land. */
  private dry?: Point;
  /** Seconds without getting anywhere, and seconds in which it still backs out. */
  private jammed = 0;
  private backs = -PAST_IT;
  /** On which side it tries to get past, 1 is left. */
  private way: 1 | -1 = 1;

  constructor(id: CarId, color: number, tuned: Partial<CarSpec> = {}) {
    this.spec = { ...carSpec(id), ...tuned };
    this.mesh = new CarMesh(this.spec, color);
  }
  get visible() {
    return this.mesh.root.visible;
  }
  set visible(on: boolean) {
    this.mesh.root.visible = on;
    // Whatever fell off goes with it.
    if (!on) this.mesh.repair();
  }
  /** As the player does in the stadium. */
  jump() {
    return this.physics?.jump() ?? false;
  }
  /** Something holds it back while it flies: that may change where it is and how fast. */
  hold(back: (c: { x: number; z: number; yaw: number; vx: number; vz: number }) => void) {
    const { physics } = this;
    if (!physics) return;
    back(physics);
    Object.assign(this, { x: physics.x, z: physics.z, speed: physics.speed, known: physics.speed });
  }
  /** How fast it goes up, in m/s, when it jumps. */
  rising = 0;
  /** Somebody else drives it now, and this is how it moves. Whoever takes over again begins anew, and not in the middle of an old jump. */
  led(rising: number) {
    this.rising = rising;
    this.physics = undefined;
  }
  /** Radians a second. */
  get turning() {
    return this.physics?.yawRate ?? 0;
  }
  private get velocity() {
    const { physics } = this;
    if (physics && this.speed === this.known) return { vx: physics.vx, vz: physics.vz };
    return { vx: Math.sin(this.yaw) * this.speed, vz: Math.cos(this.yaw) * this.speed };
  }

  place(x: number, z: number, yaw: number, y = 0) {
    Object.assign(this, {
      x,
      y,
      z,
      yaw,
      speed: 0,
      dizzy: 0,
      known: 0,
      jammed: 0,
      backs: -PAST_IT,
      blow: undefined,
      dry: undefined,
      rising: 0,
    });
    this.physics = undefined;
    this.mesh.repair();
  }

  drive(to: Point, want: number, dt: number, around: Around, time: number) {
    // Speeds below are metres divided by seconds. Without any time there are none, and nothing has moved.
    if (dt <= 0) return;
    const car = this.wakePhysics(around.ground),
      input = this.dizzy > 0 ? HELPLESS : this.decide(to, want, dt, around);
    this.dizzy = Math.max(0, this.dizzy - dt);
    const steps = Math.ceil(dt / STEP - 1e-6);
    for (let i = 0; i < steps; i++) {
      const from = { x: car.x, z: car.z };
      car.step(input, dt / steps);
      this.meet(car, around);
      this.stayOnLand(car, from, around.ground);
      car.bumped = car.landed = 0;
    }
    const { x, y, z, yaw } = car;
    Object.assign(this, { x, y, z, yaw, speed: car.speed, known: car.speed, rising: car.airborne ? car.vy : 0 });
    const { root, body } = this.mesh;
    root.position.set(x, y + 0.08, z);
    root.rotation.set(car.pitch, yaw, car.lean, 'YXZ');
    // More than it really does, so that one sees it from afar
    body.rotation.z = car.roll * 1.6;
    this.mesh.update(
      {
        speed: this.speed,
        wheels: car.wheels,
        steer: car.steer,
        braking: input.brake > 0.1 && this.speed > 0.5,
        yawRate: car.yawRate,
      },
      dt,
      time,
    );
  }
  /** Where the car is now may have been changed from outside: a push, two cars in one place, somebody else's bumper. */
  private wakePhysics(ground: WorldGround): CarPhysics {
    if (!this.physics || this.ground !== ground) {
      this.ground = ground;
      this.physics = new CarPhysics(this.spec, ground);
      this.known = Number.NaN;
    }
    const { physics: car, blow, x, y, z, yaw } = this;
    Object.assign(car, { x, z, yaw });
    if (Math.abs(car.y - y) > 0.01) car.y = y;
    if (blow) {
      Object.assign(car, { vx: blow.px, vz: blow.pz, yawRate: blow.spin });
      this.blow = undefined;
    } else if (this.speed !== this.known) {
      // Only along the car: a slide goes on.
      const fx = Math.sin(yaw),
        fz = Math.cos(yaw),
        change = this.speed - (Number.isNaN(this.known) ? 0 : car.speed);
      car.vx += fx * change;
      car.vz += fz * change;
    }
    return car;
  }

  // ---- The driver -------------------------------------------------------------------------------

  private decide(to: Point, want: number, dt: number, { traffic = [] }: Around): CarInput {
    const { physics } = this,
      car = physics!,
      v = car.speed,
      aim = this.passBy(this.backs > -PAST_IT ? this.beside(to) : to, traffic, v),
      far = Math.hypot(aim.x - this.x, aim.z - this.z),
      turn = far > 0.5 ? wrapAngle(Math.atan2(aim.x - this.x, aim.z - this.z) - this.yaw) : 0,
      { grip, length } = this.spec;
    this.backOut(want, v, dt);
    // A circle through the place it wants to get to, and how fast it may be on it
    const bend = Math.min(Math.abs(turn), 1.4),
      radius = far / (2 * Math.sin(bend) || 1e-3),
      most = Math.max(4.5, Math.sqrt(CAREFUL * grip * radius)),
      goal = Math.min(want, Math.abs(turn) > 1.2 ? Math.min(most, 6) : most),
      // The physics turns the wheels less at speed: so far they can go now.
      lock = steerLock(v),
      rate = clamp(turn * 3.4, -2.6, 2.6),
      angle = Math.atan((rate * length * 0.62) / Math.max(2.5, Math.abs(v))),
      steer = clamp(-angle / lock, -1, 1);
    if (this.backs > 0) return { ...HELPLESS, brake: 1, steer: this.way };
    // The brake of an automatic car drives it backwards when it stands, so for that there is the handbrake.
    const fast = v - goal;
    return {
      ...HELPLESS,
      steer,
      gas: goal > 0.3 ? clamp(-fast * 0.6, 0, 1) : 0,
      brake: v > 1 ? clamp((fast - 0.4) * 0.35, 0, 1) : 0,
      handbrake: goal < 0.3 && v < 1.2,
    };
  }
  /** Against a wall the wheels turn, and nothing happens. Then backwards for a moment, with the wheel the other way. */
  private backOut(want: number, v: number, dt: number) {
    this.backs = Math.max(-PAST_IT, this.backs - dt);
    this.jammed = want > 3 && Math.abs(v) < 0.8 && this.backs <= 0 ? this.jammed + dt : 0;
    if (this.jammed < JAMMED) return;
    this.jammed = 0;
    this.backs = BACKS_OUT;
    this.way = this.way > 0 ? -1 : 1;
  }
  /** Not straight to where it wants to go: there it has just stood against something. */
  private beside(to: Point): Point {
    const yaw = Math.atan2(to.x - this.x, to.z - this.z) + this.way * 1.1;
    return { x: this.x + Math.sin(yaw) * 10, z: this.z + Math.cos(yaw) * 10 };
  }
  /** Around the car that is in the way, on the side where there is more room. */
  private passBy(to: Point, traffic: readonly Driver[], v: number): Point {
    const fx = Math.sin(this.yaw),
      fz = Math.cos(this.yaw);
    // Nobody is in the way who is further away than the place itself: that may be the bumper of the player.
    let first = Math.min(Math.max(8, v * 1.1), Math.hypot(to.x - this.x, to.z - this.z) + 2),
      aim = to;
    for (const o of traffic) {
      const dx = o.x - this.x,
        dz = o.z - this.z,
        ahead = dx * fx + dz * fz,
        left = dx * fz - dz * fx;
      if (ahead < 1 || ahead > first || Math.abs(left) > IN_THE_WAY || Math.abs(o.y - this.y) > 3) continue;
      first = ahead;
      const aside = left + (left > 0.2 ? -PASSES : PASSES);
      aim = { x: this.x + fx * ahead + fz * aside, z: this.z + fz * ahead - fx * aside };
    }
    return aim;
  }

  // ---- What is in the way -----------------------------------------------------------------------

  /** Walls, things that fly away, and the cars of the traffic: those are pushed, and it costs speed. */
  private meet(car: CarPhysics, { obstacles, loose, traffic = [] }: Around) {
    const { spec } = this,
      knock = loose && ((thing: object) => loose.knock(thing, car)),
      hit = obstacles.hit(car.x, car.z, spec.width * 0.6, car.y + 0.5, knock);
    if (hit) {
      car.x += hit.nx * hit.depth;
      car.z += hit.nz * hit.depth;
      const into = -(car.vx * hit.nx + car.vz * hit.nz);
      if (into > 0) {
        car.vx += hit.nx * into * BOUNCE;
        car.vz += hit.nz * into * BOUNCE;
      }
    }
    for (const o of traffic) {
      if (Math.abs(o.x - car.x) > 8 || Math.abs(o.z - car.z) > 8) continue;
      const contact = o.touch(outlineOf(spec, car));
      if (!contact) continue;
      const { nx, nz, depth, vx, vz, push } = contact,
        into = -((car.vx - vx) * nx + (car.vz - vz) * nz),
        share = spec.mass / (spec.mass + 1.1);
      car.x += nx * depth;
      car.z += nz * depth;
      if (into <= 0.3) continue;
      car.vx += nx * into * BOUNCE * (1 - share);
      car.vz += nz * into * BOUNCE * (1 - share);
      push(vx - nx * into * BOUNCE * share, vz - nz * into * BOUNCE * share);
    }
  }
  /** No wheels in the water: along the shore, if that is possible. */
  private stayOnLand(car: CarPhysics, from: Point, ground: WorldGround) {
    // They do not follow somebody into the deep: for that the police have a boat.
    const wet = (x: number, z: number) =>
      ground.surface(x, z, car.y) === 'water' || (ground.depth?.(x, z, car.y) ?? 0) > TOO_DEEP;
    if (!wet(car.x, car.z)) {
      this.dry = { x: car.x, z: car.z };
      return;
    }
    if (wet(from.x, from.z)) {
      // Somebody has pushed it in. Whoever was in the water from the beginning may drive out.
      if (!this.dry) return;
      Object.assign(car, this.dry, { vx: 0, vz: 0 });
      return;
    }
    if (!wet(car.x, from.z)) {
      car.z = from.z;
      car.vz = 0;
    } else if (!wet(from.x, car.z)) {
      car.x = from.x;
      car.vx = 0;
    } else {
      car.x = from.x;
      car.z = from.z;
      car.vx = car.vz = 0;
    }
  }

  /** How it slides after a bump. */
  get slide(): number[] {
    const { px = 0, pz = 0, spin = 0 } = this.blow ?? {};
    return [px, pz, spin];
  }
  /** Somebody at another computer has hit it. */
  pushAside([px = 0, pz = 0, spin = 0]: number[]) {
    this.blow = { px, pz, spin };
    this.dizzy = DIZZY;
  }
  /** Nobody drives through the cars of other players. They are not pushed: that is up to their own computers. */
  giveWay(others: readonly MovingBody[]) {
    for (const body of others) {
      if (Math.abs(body.y - this.y) > 2) continue;
      for (const { x, z, r } of circlesOf(body)) {
        const ox = this.x - x,
          oz = this.z - z,
          d = Math.hypot(ox, oz) || 0.01,
          depth = r + this.spec.width * 0.6 - d;
        if (depth <= 0) continue;
        this.x += (ox / d) * depth;
        this.z += (oz / d) * depth;
        // As much slower as it drives straight at them
        const into = Math.max(0, -(Math.sin(this.yaw) * ox + Math.cos(this.yaw) * oz) / d);
        this.speed *= 1 - into * 0.5;
      }
    }
  }

  /** Two of these cars in one place: each one moves half of the way. Returns how hard they have hit, and the way from `o` to this one. Whoever drives at the other one loses the speed. */
  part(o: RoadCar): { nx: number; nz: number; into: number } | undefined {
    if (Math.abs(o.x - this.x) > 9 || Math.abs(o.z - this.z) > 9 || Math.abs(o.y - this.y) > 2) return undefined;
    const ends = (c: RoadCar) =>
      [-1, 1].map((s) => ({
        x: c.x + Math.sin(c.yaw) * s * c.spec.length * 0.27,
        z: c.z + Math.cos(c.yaw) * s * c.spec.length * 0.27,
      }));
    let deep = 0,
      nx = 0,
      nz = 0;
    for (const a of ends(this))
      for (const b of ends(o)) {
        const dx = a.x - b.x,
          dz = a.z - b.z,
          d = Math.hypot(dx, dz) || 0.01,
          depth = (this.spec.width + o.spec.width) * 0.55 - d;
        if (depth > deep) [deep, nx, nz] = [depth, dx / d, dz / d];
      }
    if (!deep) return undefined;
    this.x += (nx * deep) / 2;
    this.z += (nz * deep) / 2;
    o.x -= (nx * deep) / 2;
    o.z -= (nz * deep) / 2;
    // What they lose is how fast they come together, and it is shared by those who drive at the other one.
    const { vx, vz } = this.velocity,
      other = o.velocity,
      into = -((vx - other.vx) * nx + (vz - other.vz) * nz);
    if (into <= 0) return undefined;
    const guilty = (
      [
        [this, -1],
        [o, 1],
      ] as const
    ).filter(([c, side]) => (Math.sin(c.yaw) * nx + Math.cos(c.yaw) * nz) * side > 0.4 && c.speed > 0);
    for (const [c] of guilty) c.speed = Math.max(0, c.speed - into / guilty.length);
    return { nx, nz, into };
  }
  /** Pushes both cars apart when they touch: each one half of the way. This one moves here, `depth` is left for the other one. */
  touch(car: PlayerBody): ChaseContact | undefined {
    if (car.y - this.y > 1.5 || this.y - car.y > 3) return undefined;
    let best: ChaseContact | undefined,
      end = 1;
    for (const { x, z } of circlesOf(car))
      for (const s of [-1, 1]) {
        const ox = x - (this.x + Math.sin(this.yaw) * s * this.spec.length * 0.25),
          oz = z - (this.z + Math.cos(this.yaw) * s * this.spec.length * 0.25);
        const d = Math.hypot(ox, oz) || 0.01,
          depth = car.r + this.spec.width * 0.6 - d;
        if (depth > 0 && (!best || depth > best.depth)) {
          best = { nx: ox / d, nz: oz / d, depth, into: 0, car: this };
          end = s;
        }
      }
    if (!best) return undefined;
    best.depth /= 2;
    this.x -= best.nx * best.depth;
    this.z -= best.nz * best.depth;
    const { vx, vz } = this.velocity;
    best.into = -((car.vx - vx) * best.nx + (car.vz - vz) * best.nz);
    if (best.into > this.steady) {
      const share = car.mass / (car.mass + 1.2);
      const px = vx - best.nx * best.into * 1.4 * share,
        pz = vz - best.nz * best.into * 1.4 * share;
      this.pushAside([px, pz, clamp((best.nx * pz - best.nz * px) * 0.25 * end, -4, 4)]);
    } else if (best.into > 0 && this.dizzy <= 0) {
      // Bumper to bumper: it gives way, and stays where it is.
      const ahead = Math.sin(this.yaw) * best.nx + Math.cos(this.yaw) * best.nz;
      this.speed = Math.max(0, this.speed - best.into * ahead);
    }
    return best;
  }
}
