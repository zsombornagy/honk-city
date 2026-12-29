import * as THREE from 'three';
import { damp, lerp } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { signMesh } from '../buildings/sign';
import { type Contact, circlesOf, type MovingBody, nearestTo } from '../motion';
import { HIDEOUTS, land } from '../plan';
import { knobs, TOY_COLORS, toy } from './bricks';
import { catMesh } from './cats';

const { x: MX, z: MZ } = HIDEOUTS.train;
/** The track is an oval. */
const WIDE = 35,
  DEEP = 24,
  /** Rails lie this high over the ground. */
  RAIL = 0.3,
  LONG = 3.6,
  /** From the middle of one wagon to that of the next. */
  GAP = 4.1,
  WAGONS = 4,
  CRUISE = 6.5,
  STOP_SECONDS = 5;

interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  s: number;
}
/** The way around, as points with their distance from the start. */
const TRACK: Spot[] = [];
for (let i = 0; i <= 240; i++) {
  const a = (i / 240) * Math.PI * 2,
    x = MX + Math.sin(a) * WIDE,
    z = MZ - Math.cos(a) * DEEP,
    last = TRACK.at(-1);
  TRACK.push({
    x,
    z,
    y: land.drawn(x, z) + RAIL,
    yaw: Math.atan2(Math.cos(a) * WIDE, Math.sin(a) * DEEP),
    s: last ? last.s + Math.hypot(x - last.x, z - last.z) : 0,
  });
}
const ROUND = TRACK.at(-1)!.s;
/** Side by side with the platform, at the end that looks to the town. */
const STATION = ROUND * 0.75 + 6;
function along(s: number): Spot {
  const t = ((s % ROUND) + ROUND) % ROUND;
  let i = Math.floor((t / ROUND) * 240);
  while (TRACK[i].s > t) i--;
  while (TRACK[i + 1].s < t) i++;
  const a = TRACK[i],
    b = TRACK[i + 1],
    k = (t - a.s) / (b.s - a.s),
    turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
  return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), yaw: a.yaw + turn * k, s: t };
}

function wheels(b: Batch) {
  for (const s of [-1, 1])
    for (const z of [-1.1, 0, 1.1])
      b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.16, 14), 0x23242a, s * 0.72, 0.34, z, 0, 0, Math.PI / 2).add(
        new THREE.CylinderGeometry(0.16, 0.16, 0.18, 10),
        0xc9ccd2,
        s * 0.72,
        0.34,
        z,
        0,
        0,
        Math.PI / 2,
      );
  b.box(0x2f3138, 1.5, 0.26, LONG, 0, 0.42, 0).box(0x2f3138, 0.2, 0.14, 0.5, 0, 0.45, -LONG / 2 - 0.15);
}
const PITCH = 0.42;
/** A brick on the train, with its lower side at `y`. */
const brick = (b: Batch, color: number, nx: number, nz: number, h: number, x: number, y: number, z: number) =>
  knobs(b.soft(color, nx * PITCH - 0.01, h, nz * PITCH - 0.01, x, y, z, 0.03), color, nx, nz, x, y + h, z, PITCH);

function engine() {
  const b = new Batch();
  wheels(b);
  brick(b, 0xe8402f, 4, 8, 0.3, 0, 0.68, 0);
  // Boiler, chimney and dome
  b.add(new THREE.CylinderGeometry(0.56, 0.56, 1.9, 20), 0x2f6fd6, 0, 1.5, 0.62, Math.PI / 2);
  b.add(new THREE.CylinderGeometry(0.6, 0.6, 0.12, 20), 0xffc928, 0, 1.5, 1.56, Math.PI / 2);
  for (const z of [0.1, 1]) b.add(new THREE.CylinderGeometry(0.58, 0.58, 0.1, 20), 0xffc928, 0, 1.5, z, Math.PI / 2);
  b.cylinder(0x23242a, 0.15, 0.2, 0.55, 0, 2, 1.15).cylinder(0x23242a, 0.27, 0.17, 0.2, 0, 2.5, 1.15);
  b.ball(0xffc928, 0.24, 0, 2.08, 0.4, 12);
  // Cab with open sides
  for (const s of [-1, 1]) for (const z of [-1.55, -0.5]) b.soft(0xe8402f, 0.16, 1.35, 0.16, s * 0.72, 0.98, z);
  for (const s of [-1, 1]) b.soft(0xe8402f, 0.12, 0.5, 1.1, s * 0.74, 0.98, -1.02);
  b.soft(0xe8402f, 1.5, 0.5, 0.12, 0, 0.98, -1.58);
  brick(b, 0xffc928, 4, 4, 0.24, 0, 2.33, -1.02);
  // Cow catcher, only that here it is for cars
  for (let i = -3; i <= 3; i++) b.box(0xffc928, 0.09, 0.36, 0.3, i * 0.2, 0.14, 1.9 - Math.abs(i) * 0.05);
  return b;
}
function wagon(n: number) {
  const b = new Batch(),
    color = TOY_COLORS[[3, 2, 1][n]];
  wheels(b);
  brick(b, color, 4, 8, 0.3, 0, 0.68, 0);
  if (n === 0) {
    // Bricks for whoever wants to build something
    brick(b, 0xffc928, 2, 4, 0.42, -0.4, 0.98, -0.6);
    brick(b, 0xe8402f, 2, 2, 0.42, 0.4, 0.98, -0.9);
    brick(b, 0x2f6fd6, 2, 4, 0.42, 0.36, 0.98, 0.7);
    brick(b, 0xf4f4f0, 4, 2, 0.42, 0, 1.4, 0.2);
    brick(b, 0xf47b20, 2, 2, 0.42, 0.2, 1.82, 0.2);
  } else if (n === 1) {
    for (const s of [-1, 1])
      b.soft(color, 0.12, 0.55, LONG - 0.3, s * 0.78, 0.98, 0).soft(color, 1.6, 0.55, 0.12, 0, 0.98, s * 1.6);
    // Oranges. Or balls.
    for (let i = 0; i < 22; i++)
      b.ball(
        i % 5 ? 0xf47b20 : 0xe8402f,
        0.26,
        ((i % 3) - 1) * 0.44,
        1.2 + (i % 4) * 0.12,
        -1.2 + Math.floor(i / 3) * 0.36,
        10,
      );
  } else {
    // The last one has a roof for passengers
    for (const s of [-1, 1]) for (const z of [-1.3, 0, 1.3]) b.soft(0xf4f4f0, 0.14, 1.2, 0.14, s * 0.7, 0.98, z);
    for (const z of [-0.7, 0.7]) b.soft(0x9a6a42, 1.2, 0.3, 0.4, 0, 0.98, z);
    brick(b, 0xe8402f, 4, 8, 0.24, 0, 2.18, 0);
  }
  return b;
}

function track() {
  const b = new Batch();
  for (let s = 0; s < ROUND; s += 1.05) {
    const p = along(s);
    b.origin(p.x, p.y - RAIL, p.z, p.yaw).soft(0x6d7480, 2.2, 0.16, 0.42, 0, 0.04, 0);
  }
  for (let i = 0; i < 240; i++) {
    const a = TRACK[i],
      c = TRACK[i + 1],
      long = c.s - a.s;
    b.origin(
      (a.x + c.x) / 2,
      (a.y + c.y) / 2 - 0.12,
      (a.z + c.z) / 2,
      (a.yaw + c.yaw) / 2 + (c.yaw < a.yaw - 3 ? Math.PI : 0),
    );
    for (const s of [-1, 1]) b.box(0xb9bec8, 0.12, 0.12, long + 0.06, s * 0.72, 0, 0);
  }
  return b.mesh(toy)!;
}
/** On the inner side of the oval, so that nobody has to cross the rails with a car. */
const PLATFORM = { x: MX - WIDE + 3.1, z: MZ, w: 2.6, l: 11 };
function station() {
  const group = new THREE.Group(),
    b = new Batch(),
    { x, z, w, l } = PLATFORM,
    y = land.drawn(x, z);
  b.origin(x, y, z);
  b.soft(0xb9bec8, w, 0.8, l, 0, -0.1, 0).soft(0xffc928, 0.2, 0.06, l, -w / 2 + 0.12, 0.7, 0);
  for (const e of [-1, 1]) {
    b.soft(0x2f6fd6, 0.3, 2.5, 0.3, 0.6, 0.7, e * 2.9);
    b.soft(0x3aa655, 0.7, 0.4, 1.7, 0.6, 0.7, e * 4.4);
  }
  knobs(b.soft(0xe8402f, 2.4, 0.3, 7.2, 0.2, 3.2, 0), 0xe8402f, 4, 12, 0.2, 3.5, 0);
  group.add(b.mesh(toy)!);
  const sign = signMesh('CLACK JUNCTION', 4.6, 0.8, '#2f6fd6');
  sign.position.set(x - 1.02, y + 3, z);
  sign.rotation.y = -Math.PI / 2;
  const back = signMesh('CLACK JUNCTION', 4.6, 0.8, '#2f6fd6');
  back.position.set(x + 1.42, y + 3, z);
  back.rotation.y = Math.PI / 2;
  group.add(sign, back);
  return group;
}

/** A toy train that is as big as a car. Somebody small drives it. */
export class ToyTrain {
  readonly group = new THREE.Group();
  private readonly cars: THREE.Mesh[];
  private s = STATION - 60;
  private speed = CRUISE;
  private waits = 0;
  private stopped = false;
  private whistles = 0;
  private puff = 0;
  onWhistle: (x: number, z: number) => void = () => {};
  onPuff: (x: number, y: number, z: number) => void = () => {};

  constructor() {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd98a, emissiveIntensity: 1.6 }),
    );
    lamp.position.set(0, 1.5, 1.66);
    this.cars = [engine(), wagon(0), wagon(1), wagon(2)].map((b) => b.mesh(toy)!);
    const driver = catMesh(1, 'sits');
    driver.position.set(0, 1.08, -1);
    driver.scale.setScalar(1.5);
    const guest = catMesh(3, 'sits');
    guest.position.set(0.1, 1.28, 0.7);
    guest.scale.setScalar(1.3);
    this.cars[0].add(lamp, driver);
    this.cars[3].add(guest);
    this.group.add(track(), station(), ...this.cars);
    this.place();
  }
  /** Where the engine is, how fast, and whether it waits. For the tests. */
  get state() {
    return { ...along(this.s), speed: this.speed };
  }

  /** It answers a horn. */
  honk(x: number, z: number) {
    const e = along(this.s);
    if (Math.hypot(e.x - x, e.z - z) < 75) this.whistles = 0.7;
  }
  /** Returns where the player touches the train. */
  update(dt: number, car: MovingBody): (Contact & { vx: number; vz: number }) | undefined {
    if (this.whistles > 0) {
      this.whistles -= dt;
      if (this.whistles <= 0) this.whistle();
    }
    const left = (((STATION - this.s) % ROUND) + ROUND) % ROUND;
    let want = CRUISE;
    if (this.waits > 0) {
      this.waits -= dt;
      want = 0;
      if (this.waits <= 0) this.whistle();
    } else if (left > ROUND / 2) this.stopped = false;
    else if (!this.stopped) {
      // Slows down so that the doors are at the platform.
      want = Math.min(CRUISE, 0.35 + left * 0.6);
      if (left < 0.4) {
        this.stopped = true;
        this.waits = STOP_SECONDS;
      }
    }
    // Trains cannot go around a car.
    const circles = circlesOf(car);
    for (let ahead = 1.5; ahead < 10; ahead += 1.2) {
      const p = along(this.s + ahead);
      if (circles.some((c) => Math.hypot(p.x - c.x, p.z - c.z) < c.r + 1.3) && Math.abs(car.y - p.y) < 3) {
        want = Math.min(want, Math.max(0, (ahead - 4) * 0.8));
        if (this.speed > 0.4 && this.whistles <= 0) this.whistles = 1.5;
        break;
      }
    }
    this.speed = want === 0 && this.speed < 0.15 ? 0 : damp(this.speed, want, want < this.speed ? 3.2 : 0.9, dt);
    this.s = (this.s + this.speed * dt) % ROUND;
    this.puff -= dt * (0.4 + this.speed / 4);
    if (this.puff < 0) {
      this.puff = 0.45;
      const p = this.cars[0].position,
        { yaw } = along(this.s);
      this.onPuff(p.x + Math.sin(yaw) * 1.15, p.y + 2.8, p.z + Math.cos(yaw) * 1.15);
    }
    this.place();
    return this.touch(circles);
  }
  private whistle() {
    this.whistles = 0;
    const { x, z } = along(this.s);
    this.onWhistle(x, z);
  }
  private place() {
    for (const [i, mesh] of this.cars.entries()) {
      const p = along(this.s - i * GAP),
        front = along(this.s - i * GAP + 1.2),
        back = along(this.s - i * GAP - 1.2);
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.set(-Math.atan2(front.y - back.y, 2.4), p.yaw, 0, 'YXZ');
    }
  }
  private touch(circles: MovingBody[]) {
    let best: (Contact & { vx: number; vz: number }) | undefined;
    for (let i = 0; i < WAGONS; i++)
      for (const end of [-1.1, 0, 1.1]) {
        const p = along(this.s - i * GAP + end),
          car = nearestTo(circles, p.x, p.z),
          dx = car.x - p.x,
          dz = car.z - p.z,
          d = Math.hypot(dx, dz) || 0.01,
          depth = car.r + 0.95 - d;
        if (depth <= 0 || car.y - p.y > 2 || (best && depth <= best.depth)) continue;
        best = { nx: dx / d, nz: dz / d, depth, vx: Math.sin(p.yaw) * this.speed, vz: Math.cos(p.yaw) * this.speed };
      }
    return best;
  }
}
/** The platform is solid. */
export const platform = PLATFORM;
