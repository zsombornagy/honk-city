import type { CarInput } from '../core/controls';
import { clamp, wrapAngle } from '../core/math';
import { CarMesh } from '../vehicles/carMesh';
import { CarPhysics, type Ground, steerLock } from '../vehicles/carPhysics';
import { type CarId, type CarSpec, carSpec } from '../vehicles/catalog';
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

/** How hard calm people brake, in m/s². */
const SOFT = 4;
/** The fastest speed from which somebody still stops in so many metres, and softly. */
export const slowFor = (metres: number, hard = SOFT) => Math.sqrt(1.5 ** 2 + 2 * hard * Math.max(0, metres)) - 1.5;
/** The physics never moves on by more than this, in seconds. Calm cars need no finer steps than the picture. */
const STEP = 1 / 50;
/** Nobody steers and nobody brakes, and the tyres hardly hold. */
const SLIDES: CarInput = {
  steer: 0,
  gas: 0,
  brake: 0,
  clutch: 0,
  handbrake: true,
  shiftUp: false,
  shiftDown: false,
};
/** Asphalt everywhere, and flat as in Honk City. */
const FLAT: Ground = { height: () => 0, surface: () => 'road' };

/** What kind of driver somebody is. */
export interface Mood {
  name: 'calm' | 'hurried' | 'careful';
  /** How fast, 1 is as fast as one should. */
  pace: number;
  /** Metres to somebody who stands in front. */
  room: number;
  /** Seconds in which they wait before they honk. */
  honks: number;
}
const MOODS: Mood[] = [
  { name: 'calm', pace: 1, room: 6.5, honks: 3 },
  { name: 'hurried', pace: 1.2, room: 5.6, honks: 1 },
  { name: 'calm', pace: 0.96, room: 6.8, honks: 3.5 },
  { name: 'careful', pace: 0.78, room: 8.5, honks: Infinity },
  { name: 'calm', pace: 1.05, room: 6.2, honks: 2.5 },
];

/** `vx`, `vz` is how fast the other car was; `push` sends it sliding away. */
export interface TrafficContact extends Contact {
  vx: number;
  vz: number;
  push(vx: number, vz: number): void;
  /** The other car, which gets dents as well. */
  mesh: CarMesh;
  yaw: number;
}

/** Somebody in front, as far as one knows: where, and how fast. */
interface Ahead extends Point {
  y?: number;
  vx?: number;
  vz?: number;
  yaw?: number;
  speed?: number;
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

  /** The same physics as the car of the player: it has weight, needs room for a bend, and leans in it. */
  private readonly physics: CarPhysics;
  /** As the car is, only that nobody here crawls up a hill. */
  private readonly engine: CarSpec;
  /** The speed at the end of the last step, to see whether somebody has changed it. */
  private known = Number.NaN;
  /** The same for a car on every computer, because it comes from its number. */
  readonly mood: Mood;
  /** Where it is going to turn, and says so: 1 to the left, -1 to the right. */
  indicates: -1 | 0 | 1 = 0;
  /** How far the brake pedal is pressed. */
  private brakes = 0;

  constructor(number: number, ground = FLAT) {
    const spec = carSpec(ON_THE_ROAD[number % ON_THE_ROAD.length]);
    this.mesh = new CarMesh(spec, COLORS[number % COLORS.length]);
    // Ten kinds of cars and five moods: with a step between, each kind is now and then driven by somebody else.
    this.mood = MOODS[(number + Math.floor(number / 5)) % MOODS.length];
    this.engine = { ...spec, power: Math.max(spec.power, 9) };
    this.physics = new CarPhysics(this.engine, ground);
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

  /** Nobody steers after a bump: the tyres slide until they hold again. */
  slide(dt: number) {
    this.dizzy -= dt;
    const car = this.wakePhysics(),
      { px, pz, spin } = this;
    Object.assign(car, { vx: px, vz: pz });
    this.spin = spin * Math.exp(-2.2 * dt);
    this.step(SLIDES, dt, () => {
      car.yawRate = this.spin;
    });
    this.px = car.vx;
    this.pz = car.vz;
  }
  /** Towards a point at so many m/s, with two pedals and a steering wheel. Returns how far it still has to turn. */
  drive(to: Point, want: number, dt: number): number {
    const car = this.wakePhysics(),
      v = car.speed,
      turn = wrapAngle(Math.atan2(to.x - this.x, to.z - this.z) - this.yaw),
      // The physics turns the wheels less at speed: so far they can go now.
      angle = Math.atan((clamp(turn * 3, -1.6, 1.6) * this.engine.length * 0.62) / Math.max(2.5, Math.abs(v))),
      fast = v - want,
      // Also against rolling backwards, after a hit from the front
      stands = v < -0.5 || (want < 0.3 && v < 1);
    this.brakes = !stands && v > 1 && fast > 0.5 ? clamp((fast - 0.3) * 0.28, 0, 1) : 0;
    this.step(
      {
        ...SLIDES,
        steer: clamp(-angle / steerLock(v), -1, 1),
        gas: want > 0.3 ? clamp(0.06 - fast * 0.45, 0, 0.65) : 0,
        brake: this.brakes,
        // The brake of an automatic car drives it backwards when it stands.
        handbrake: stands,
      },
      dt,
    );
    return turn;
  }
  /** The physics of the player's car. Where it is now may have been changed from outside: a push, the news of another computer, another car in the same place. */
  private wakePhysics(): CarPhysics {
    const { physics: car, x, y, z, yaw } = this;
    if (Math.hypot(car.x - x, car.z - z) > JUMP || Math.abs(car.y - y) > LEVEL) car.place(x, z, yaw, y);
    Object.assign(car, { x, z, yaw });
    if (this.speed !== this.known) {
      const change = this.speed - car.speed;
      car.vx += Math.sin(yaw) * change;
      car.vz += Math.cos(yaw) * change;
    }
    return car;
  }
  private step(input: CarInput, dt: number, before = () => {}) {
    const { physics: car } = this,
      steps = Math.max(1, Math.ceil(dt / STEP - 1e-6));
    for (let i = 0; i < steps; i++) {
      before();
      car.step(input, dt / steps);
    }
    car.bumped = car.landed = 0;
    const { x, y, z, yaw, speed } = car;
    Object.assign(this, { x, y, z, yaw, speed, known: speed });
  }
  /**
   * The speed that keeps `room` metres to somebody ahead. Whoever drives in front is followed with a gap that grows with the speed, and for somebody who stands one brakes in
   * time and softly.
   */
  behind(o: Ahead, room: number): number {
    const ax = o.x - this.x,
      az = o.z - this.z,
      fx = Math.sin(this.yaw),
      fz = Math.cos(this.yaw),
      ahead = ax * fx + az * fz;
    if (ahead <= 0 || Math.abs(ax * fz - az * fx) >= 2.3 || Math.abs((o.y ?? this.y) - this.y) >= LEVEL)
      return Infinity;
    const along =
        o.vx !== undefined && o.vz !== undefined
          ? o.vx * fx + o.vz * fz
          : (o.speed ?? 0) * Math.cos((o.yaw ?? this.yaw) - this.yaw),
      // Somebody who comes the other way is in the other lane, and only in this one when they are near. In a bend it looks as if all of them were.
      comes = along < -1,
      lead = Math.max(0, along),
      free = ahead - room - lead * 0.5,
      sees = comes ? this.speed : 3 + Math.max(0, this.speed ** 2 - lead ** 2) / (2 * SOFT);
    return free < sees ? Math.max(0, Math.hypot(lead, slowFor(free)) + Math.min(0, free)) : Infinity;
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
    return goesFirst ? slowFor(mine - own - 2.5) : Infinity;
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
    const { root, body } = this.mesh;
    root.visible = dist < sight;
    const { pitch, lean, roll, steer, yawRate, wheels } = this.physics;
    root.position.set(this.x, this.y + 0.08, this.z);
    root.rotation.set(pitch, this.yaw, lean, 'YXZ');
    // More than it really does, so that one sees it from afar
    body.rotation.z = roll * 1.6;
    this.mesh.update(
      {
        speed: this.speed,
        wheels,
        steer,
        yawRate,
        braking: this.brakes > 0.04 || Math.abs(this.speed) < 0.5,
        indicates: this.indicates,
      },
      dt,
      time,
    );
    // Nobody is looking: the garage was quick.
    if (this.mesh.wreck && dist > MENDED) this.mesh.repair();
  }
}
