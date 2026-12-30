import * as THREE from 'three';
import { clamp, damp, lerp, makeRng, wrapAngle } from '../../core/math';
import { Batch } from '../../graphics/batch';
import type { Meadows, Mover } from './places';
import { FOLDED, Winged } from './wings';

/** Birds that sit on the ground until a car comes, and birds that cross the sky in flocks. */
const SITTING = 13,
  FLOCKS = 3,
  IN_FLOCK = 9,
  COUNT = SITTING + FLOCKS * IN_FLOCK;
/** The next ones sit down so many metres ahead of the player, and are forgotten far behind. */
const AHEAD = [42, 80] as const,
  FORGET = 120;
/** So near they let a car come. A fast one frightens them earlier. */
const BRAVE = 11;
/** Flocks fly so far around the player. */
const CIRCLE = 190;
/** Seconds until they look for another place, when one was not good. Each try asks for the ground many times. */
const TRY_AGAIN = 0.5;

export const PLUMAGE = { gull: 0xf4f6f8, pigeon: 0x8f98a8, sparrow: 0x7d5b3c, crow: 0x25262b } as const;
export type Plumage = keyof typeof PLUMAGE;

/** White, so that each one can be painted: a body like a drop, a tail, and wings that end in a point. */
function shape(): THREE.BufferGeometry {
  const b = new Batch();
  b.add(new THREE.SphereGeometry(0.1, 10, 8).scale(0.85, 0.85, 1.9), 0xffffff, 0, 0, 0);
  b.add(new THREE.SphereGeometry(0.065, 8, 6), 0xffffff, 0, 0.05, 0.2);
  b.add(new THREE.ConeGeometry(0.022, 0.09, 6), 0xd99a2e, 0, 0.045, 0.29, Math.PI / 2);
  b.poly(0xe8e8e8, [
    [0.03, 0.01, -0.12],
    [-0.03, 0.01, -0.12],
    [-0.085, 0.01, -0.36],
    [0.085, 0.01, -0.36],
  ]);
  for (const s of [-1, 1]) {
    const wing: [number, number, number][] = [
      [s * 0.05, 0.03, 0.12],
      [s * 0.3, 0.03, 0.15],
      [s * 0.62, 0.03, -0.06],
      [s * 0.3, 0.03, -0.08],
      [s * 0.05, 0.03, -0.12],
    ];
    b.poly(0xdadada, wing);
    b.poly(0x4a4a4a, [
      [s * 0.44, 0.034, 0.07],
      [s * 0.62, 0.034, -0.06],
      [s * 0.44, 0.034, -0.07],
    ]);
  }
  return b.geometry()!;
}

interface Bird {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  /** Seconds until it flies up after the first of them, or since it did. */
  wait: number;
  own: number;
}
interface Flock {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Radians a second, and how long this goes on. */
  turn: number;
  pause: number;
  kind?: Plumage;
}

export class Birds {
  readonly winged = new Winged(shape(), COUNT, 0.055, 'bird');
  private readonly rng = makeRng(29);
  private readonly sitting: Bird[] = Array.from({ length: SITTING }, (_, i) => ({
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    wait: 0,
    own: i * 2.3,
  }));
  /** `none` sits anywhere, `sits` waits for the car, `flies` is over after some seconds. */
  state: 'none' | 'sits' | 'flies' = 'none';
  private middle = { x: 0, z: 0 };
  private clock = 0;
  private readonly flocks: Flock[] = [];
  private painted?: Plumage;
  private rest = 0;
  /** 0 to 1: birds come and go softly, in the evening and at a tunnel. */
  private there = 0;

  constructor(private readonly land: Meadows) {}

  /** Where those on the ground sit. */
  get place() {
    return this.middle;
  }
  private paint(kind: Plumage, from: number, count: number) {
    const c = new THREE.Color();
    for (let i = from; i < from + count; i++)
      this.winged.color(i, c.set(PLUMAGE[kind]).multiplyScalar(0.85 + this.rng() * 0.3));
  }

  // ---- On the ground ----------------------------------------------------------------------------

  private sitDown(dt: number, car: Mover) {
    this.rest -= dt;
    if (this.rest > 0) return;
    this.rest = TRY_AGAIN;
    const speed = Math.hypot(car.vx, car.vz);
    // Whoever stands has time to watch, and birds do not sit down right before a car.
    if (speed < 3) return;
    const ahead = lerp(...AHEAD, this.rng()),
      a = Math.atan2(car.vx, car.vz) + (this.rng() - 0.5) * 0.35,
      x = car.x + Math.sin(a) * ahead,
      z = car.z + Math.cos(a) * ahead,
      middle = this.land.dry(x, z);
    // Not far below a plane or a bridge, where nobody sees them
    if (middle === undefined || Math.abs(middle - car.y) > 14) return;
    const spots = this.sitting.map(() => {
      const px = x + (this.rng() + this.rng() - 1) * 6,
        pz = z + (this.rng() + this.rng() - 1) * 6;
      return { x: px, z: pz, y: this.land.dry(px, pz) };
    });
    // Not on a wall, in the water, or half on a hill
    const heights = spots.map((s) => s.y);
    if (heights.some((y) => y === undefined || Math.abs(y - middle) > 2.5)) return;
    this.middle = { x, z };
    this.state = 'sits';
    this.sitting.forEach((b, i) => {
      Object.assign(b, spots[i], { yaw: this.rng() * 6.28, vx: 0, vy: 0, vz: 0, wait: 0 });
    });
  }
  private takeOff(car: Mover) {
    this.state = 'flies';
    this.clock = 0;
    for (const b of this.sitting) {
      const away = Math.atan2(b.x - car.x, b.z - car.z) + (this.rng() - 0.5) * 1.3,
        speed = 7 + this.rng() * 5;
      b.vx = Math.sin(away) * speed;
      b.vz = Math.cos(away) * speed;
      b.vy = 5 + this.rng() * 3.5;
      b.wait = this.rng() * 0.3;
    }
  }
  private updateSitting(dt: number, time: number, car: Mover, awake: boolean) {
    const far = Math.hypot(this.middle.x - car.x, this.middle.z - car.z);
    if (this.state === 'none') {
      if (awake) this.sitDown(dt, car);
    } else if (this.state === 'sits') {
      const speed = Math.hypot(car.vx, car.vz);
      if (far > FORGET || !this.there) this.state = 'none';
      else if (far < BRAVE + speed * 0.45 && speed > 0.5) this.takeOff(car);
    } else {
      this.clock += dt;
      if (this.clock > 9) this.state = 'none';
    }
    for (const [i, b] of this.sitting.entries()) {
      if (this.state === 'none') {
        this.winged.hide(i);
        continue;
      }
      if (this.state === 'sits') {
        // They peck, look around, and now and then hop to another place.
        const mood = Math.sin(time * 0.9 + b.own * 7),
          peck = mood > 0.2 ? Math.max(0, Math.sin(time * 9 + b.own * 3)) * 0.7 : 0;
        if (Math.sin(time * 0.37 + b.own * 11) > 0.985) b.yaw += dt * 5;
        this.winged.show(i, { ...b, y: b.y + 0.13 }, FOLDED, 1.15 * this.there, peck);
        continue;
      }
      b.wait -= dt;
      if (b.wait <= 0) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.vy = damp(b.vy, 1.6, 0.6, dt);
        b.vx *= 1 + dt * 0.12;
        b.vz *= 1 + dt * 0.12;
        b.yaw = wrapAngle(b.yaw + wrapAngle(Math.atan2(b.vx, b.vz) - b.yaw) * Math.min(1, dt * 9));
      }
      // Too small to see at the end, and then nobody misses them.
      const size = 1.15 * this.there * clamp((9 - this.clock) / 1.5, 0, 1);
      this.winged.show(i, { ...b, y: b.y + 0.14 }, Math.sin(time * 34 + b.own * 5) * 0.95, size, -0.25);
    }
  }

  // ---- In the sky -------------------------------------------------------------------------------

  private updateFlocks(dt: number, time: number, car: Mover, kind: Plumage) {
    while (this.flocks.length < FLOCKS) {
      const a = this.rng() * 6.28;
      this.flocks.push({
        x: car.x + Math.sin(a) * CIRCLE * 0.7,
        y: car.y + 45,
        z: car.z + Math.cos(a) * CIRCLE * 0.7,
        yaw: this.rng() * 6.28,
        turn: 0,
        pause: 0,
      });
    }
    this.flocks.forEach((f, k) => {
      const dx = car.x - f.x,
        dz = car.z - f.z,
        gap = Math.hypot(dx, dz);
      // Left behind by a fast car or a jump: they come in again from ahead, too far away to see how.
      if (gap > CIRCLE * 2.2) {
        const a = Math.atan2(car.vx, car.vz) + (this.rng() - 0.5) * 1.6;
        Object.assign(f, {
          x: car.x + Math.sin(a) * CIRCLE * 1.7,
          z: car.z + Math.cos(a) * CIRCLE * 1.7,
          yaw: a + 2.2,
        });
        f.kind = undefined;
      }
      // Birds do not change their feathers while somebody looks: only when they come in from far away, or wake up.
      if (f.kind !== kind && (!f.kind || !this.there)) {
        f.kind = kind;
        this.paint(kind, SITTING + k * IN_FLOCK, IN_FLOCK);
      }
      f.pause -= dt;
      if (f.pause < 0) {
        f.pause = 3 + this.rng() * 6;
        const home = wrapAngle(Math.atan2(dx, dz) - f.yaw);
        f.turn = gap > CIRCLE ? clamp(home, -1, 1) * 0.3 : (this.rng() - 0.5) * 0.35;
      }
      f.yaw = wrapAngle(f.yaw + f.turn * dt);
      f.x += Math.sin(f.yaw) * 10.5 * dt;
      f.z += Math.cos(f.yaw) * 10.5 * dt;
      f.y = damp(f.y, this.land.height(f.x, f.z) + 26 + k * 13 + Math.sin(time * 0.2 + k * 2) * 6, 0.4, dt);
      for (let n = 0; n < IN_FLOCK; n++) {
        const i = SITTING + k * IN_FLOCK + n;
        if (!this.there) {
          this.winged.hide(i);
          continue;
        }
        // Like an arrow, but none of them keeps its place exactly.
        const row = Math.ceil(n / 2),
          side = (n % 2 ? 1 : -1) * row * 2.1 + Math.sin(time * 0.7 + n * 3) * 0.7,
          back = row * 2.3 + Math.sin(time * 0.5 + n * 5) * 0.8,
          s = Math.sin(f.yaw),
          c = Math.cos(f.yaw),
          at = {
            x: f.x + c * side - s * back,
            y: f.y + Math.sin(time * 0.9 + n * 2) * 0.5,
            z: f.z - s * side - c * back,
            yaw: f.yaw,
          },
          // Some beats, then a while with still wings
          rest = Math.sin(time * 0.8 + n * 1.3 + k) > 0.35;
        this.winged.show(i, at, rest ? 0.16 : Math.sin(time * 11 + n * 2.1) * 0.62, 1.9 * this.there, 0, -f.turn * 1.2);
      }
    });
  }

  /** `awake` is by day, `kind` is who lives here. */
  update(dt: number, time: number, car: Mover, awake: boolean, kind: Plumage) {
    this.there = clamp(this.there + (awake ? dt : -dt) * 0.8, 0, 1);
    if (this.state === 'none' && kind !== this.painted) {
      this.painted = kind;
      this.paint(kind, 0, SITTING);
    }
    this.updateSitting(dt, time, car, awake);
    this.updateFlocks(dt, time, car, kind);
  }
}
