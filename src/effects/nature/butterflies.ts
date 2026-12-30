import * as THREE from 'three';
import { clamp, damp, makeRng, wrapAngle } from '../../core/math';
import { Batch } from '../../graphics/batch';
import type { Meadows, Mover } from './places';
import { Winged } from './wings';

const COUNT = 18;
/** They live so near to the player, in metres, and find a new place when the player is further away. */
const NEAR = 9,
  FAR = 34,
  GONE = 48;
/** A car that comes so near frightens them. */
const FRIGHT = 6;
const COLORS = [0xffd23c, 0xf47b20, 0x5ab4ff, 0xffffff, 0xe0559a, 0xb7e04a];

/** Two wings with a dark edge, and a thin body. About as wide as a hand, or nobody would see them from a car. */
function shape(): THREE.BufferGeometry {
  const b = new Batch(),
    wing = (points: [number, number][], grow: number, y: number, color: number) => {
      for (const s of [-1, 1]) {
        const flat = new THREE.ShapeGeometry(
          new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x * grow * s, z * grow))),
        );
        b.add(flat, color, 0, y, 0, Math.PI / 2);
      }
    };
  const fore: [number, number][] = [
      [0.01, 0.02],
      [0.1, 0.17],
      [0.2, 0.18],
      [0.21, 0.1],
      [0.12, 0],
      [0.01, -0.01],
    ],
    hind: [number, number][] = [
      [0.01, 0],
      [0.12, -0.01],
      [0.15, -0.08],
      [0.09, -0.16],
      [0.01, -0.06],
    ];
  for (const w of [fore, hind]) {
    wing(w, 1, 0, 0x2a2320);
    wing(w, 0.78, 0.004, 0xffffff);
    wing(w, 0.78, -0.004, 0xffffff);
  }
  b.add(new THREE.CylinderGeometry(0.008, 0.01, 0.17, 6), 0x2a2320, 0, 0.006, 0, Math.PI / 2);
  return b.geometry()!;
}

interface Butterfly {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Height over the ground that it likes at the moment. */
  high: number;
  /** The ground right below, and seconds until it is looked up again. */
  floor: number;
  ask: number;
  goal: { x: number; z: number };
  /** Seconds until the next idea, and of fright that are left. */
  pause: number;
  fright: number;
  alive: boolean;
  /** 0 to 1: they come and go softly. */
  size: number;
  own: number;
}
/** Butterflies over meadows, by day. */
export class Butterflies {
  readonly winged = new Winged(shape(), COUNT, 0.008, 'butterfly');
  private readonly rng = makeRng(83);
  private readonly list: Butterfly[] = Array.from({ length: COUNT }, (_, i) => ({
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    high: 1,
    floor: 0,
    ask: 0,
    goal: { x: 0, z: 0 },
    pause: 0,
    fright: 0,
    alive: false,
    size: 0,
    own: i * 1.7,
  }));

  constructor(private readonly meadows: Meadows) {
    const c = new THREE.Color();
    for (let i = 0; i < COUNT; i++) this.winged.color(i, c.set(COLORS[i % COLORS.length]));
  }
  get count() {
    return this.list.filter((b) => b.alive).length;
  }
  private settle(b: Butterfly, car: Mover) {
    // Rather in front of a driving car: behind it nobody would see them.
    const speed = Math.hypot(car.vx, car.vz),
      a = speed > 4 ? Math.atan2(car.vx, car.vz) + (this.rng() - 0.5) * 2.2 : this.rng() * 6.28,
      r = NEAR + this.rng() * (FAR - NEAR),
      x = car.x + Math.sin(a) * r,
      z = car.z + Math.cos(a) * r,
      floor = this.meadows.grass(x, z);
    if (floor === undefined) return;
    Object.assign(b, {
      x,
      z,
      floor,
      y: floor + 0.4 + this.rng(),
      alive: true,
      size: 0,
      ask: 0,
      pause: 0,
      fright: 0,
      goal: { x, z },
    });
  }
  update(dt: number, time: number, car: Mover, wake: number) {
    // One try in a frame is enough: they come one after the other.
    const lost = wake > 0.5 && this.list.find((b) => !b.alive);
    if (lost) this.settle(lost, car);
    for (const [i, b] of this.list.entries()) {
      const dx = b.x - car.x,
        dz = b.z - car.z,
        gap = Math.hypot(dx, dz);
      const stay = gap < GONE && wake > 0.5;
      b.size = clamp(b.size + (stay ? dt : -dt) * 1.5, 0, 1);
      if (!stay && !b.size) b.alive = false;
      if (!b.alive) {
        this.winged.hide(i);
        continue;
      }
      if (gap < FRIGHT + Math.hypot(car.vx, car.vz) * 0.25 && car.y < b.y + 4) b.fright = 1.4;
      b.fright -= dt;
      b.pause -= dt;
      if (b.pause < 0) {
        b.pause = 0.7 + this.rng() * 2.4;
        b.high = 0.35 + this.rng() * 1.5;
        const x = b.x + (this.rng() - 0.5) * 9,
          z = b.z + (this.rng() - 0.5) * 9;
        if (this.meadows.grass(x, z) !== undefined) b.goal = { x, z };
      }
      const scared = b.fright > 0,
        to = scared ? Math.atan2(dx, dz) : Math.atan2(b.goal.x - b.x, b.goal.z - b.z),
        // They never fly straight.
        sway = Math.sin(time * 3.1 + b.own * 5) * 1.1 + Math.sin(time * 5.3 + b.own) * 0.5,
        speed = scared ? 7 : 1.3;
      b.yaw = wrapAngle(b.yaw + clamp(wrapAngle(to + sway * (scared ? 0.4 : 1) - b.yaw), -6 * dt, 6 * dt));
      b.ask -= dt;
      if (b.ask < 0) {
        // A bit ahead, so that it rises in front of a hill. Over water or at a wall it turns around.
        b.ask = scared ? 0.08 : 0.25;
        const look = speed * 0.35,
          floor = this.meadows.grass(b.x + Math.sin(b.yaw) * look, b.z + Math.cos(b.yaw) * look);
        if (floor === undefined) {
          b.yaw = wrapAngle(b.yaw + Math.PI);
          b.fright = 0;
          b.goal = { x: b.x + Math.sin(b.yaw) * 4, z: b.z + Math.cos(b.yaw) * 4 };
        } else b.floor = Math.max(floor, this.meadows.height(b.x, b.z));
      }
      b.x += Math.sin(b.yaw) * speed * dt;
      b.z += Math.cos(b.yaw) * speed * dt;
      const wave = Math.sin(time * 6 + b.own * 3) * 0.12;
      b.y = Math.max(b.floor + 0.15, damp(b.y, b.floor + (scared ? 4 : b.high) + wave, scared ? 3 : 1.6, dt));
      this.winged.show(i, b, 0.35 + Math.sin(time * (scared ? 38 : 21) + b.own * 9) * 0.95, 1.25 * b.size);
    }
  }
}
