import * as THREE from 'three';
import { clamp, lerp } from '../../core/math';
import { Batch } from '../../graphics/batch';

/** Shines a little: a brown bird in front of a black sky is no surprise, because nobody sees it. */
const feathers = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: 0x5a4c3c });

/** Seconds for the whole flight, and when the letter falls. */
const FLIGHT = 6.5,
  DROPS = 0.5,
  /** A letter that nobody fetches is gone after so many seconds. */
  WAITS = 90,
  REACH = 3;

function wing(side: 1 | -1) {
  const b = new Batch();
  // Hinged at the shoulder
  b.soft(0xc9a377, 0.75, 0.07, 0.5, side * 0.38, 0, 0, 0.03);
  for (let i = 0; i < 4; i++)
    b.soft(i % 2 ? 0x94704c : 0xc7a67c, 0.2, 0.04, 0.62, side * (0.2 + i * 0.2), -0.03, -0.12, 0.02);
  return b.mesh(feathers)!;
}
/** Flies towards +z. */
function body() {
  const b = new Batch();
  b.add(new THREE.SphereGeometry(0.32, 18, 14).scale(0.9, 0.85, 1.35), 0xc9a377, 0, 0, 0);
  b.add(new THREE.SphereGeometry(0.27, 14, 10).scale(0.85, 0.8, 1.2), 0xf6ead2, 0, -0.08, 0.06);
  b.ball(0xc9a377, 0.27, 0, 0.14, 0.42, 16);
  for (const s of [-1, 1]) {
    b.ball(0xf6ead2, 0.14, s * 0.11, 0.16, 0.58, 12).ball(0xffc928, 0.085, s * 0.11, 0.17, 0.67, 10);
    b.ball(0x17171b, 0.045, s * 0.11, 0.17, 0.74, 8);
    b.add(new THREE.ConeGeometry(0.06, 0.18, 6), 0x94704c, s * 0.16, 0.42, 0.4, 0, 0, -s * 0.35);
  }
  b.add(new THREE.ConeGeometry(0.05, 0.14, 6), 0xe0a030, 0, 0.08, 0.74, 2.2);
  b.soft(0x94704c, 0.42, 0.05, 0.42, 0, -0.02, -0.6, 0.02);
  return b.mesh(feathers)!;
}
function envelope() {
  const b = new Batch();
  b.soft(0xf6ecd2, 1.15, 0.05, 0.8, 0, 0, 0, 0.02);
  for (const s of [-1, 1]) b.box(0xd9c79c, 0.72, 0.012, 0.025, s * 0.29, 0.046, 0.17, s * 0.62);
  b.cylinder(0xb8322a, 0.13, 0.13, 0.05, 0, 0.04, 0.02, 14);
  const m = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, emissive: 0x6a5a34 }))!;
  m.scale.setScalar(1.25);
  return m;
}

/** Comes at night, brings something to whoever is on the road, and is gone. */
export class Owl {
  readonly group = new THREE.Group();
  private readonly bird = new THREE.Group();
  private readonly wings = [wing(-1), wing(1)];
  private readonly letter = envelope();
  private time = FLIGHT;
  private yaw = 0;
  private side = 1;
  private readonly fall = { on: false, vx: 0, vy: 0, vz: 0, waits: 0 };
  onHoot: () => void = () => {};
  onLetter: () => void = () => {};

  constructor(private readonly height: (x: number, z: number, y: number) => number) {
    this.wings[0].position.set(-0.2, 0.08, 0.05);
    this.wings[1].position.set(0.2, 0.08, 0.05);
    this.bird.add(body(), ...this.wings);
    this.bird.scale.setScalar(1.7);
    this.group.add(this.bird, this.letter);
    this.bird.visible = this.letter.visible = false;
  }
  /** It is in the air, or its letter still waits. */
  get busy() {
    return this.time < FLIGHT || this.letter.visible;
  }
  get mail() {
    return this.letter.visible && !this.fall.on ? this.letter.position : undefined;
  }
  come(yaw: number) {
    if (this.busy) return;
    this.time = 0;
    this.yaw = yaw;
    this.side = Math.random() < 0.5 ? 1 : -1;
    this.onHoot();
  }
  /** Morning, or somewhere else: nobody is waiting for it any more. */
  leave() {
    this.time = FLIGHT;
    this.bird.visible = this.letter.visible = this.fall.on = false;
  }

  update(dt: number, car: { x: number; y: number; z: number; vx: number; vz: number }) {
    if (this.time < FLIGHT) this.fly(dt, car);
    if (!this.letter.visible) return;
    const { position: p } = this.letter,
      { fall } = this;
    if (fall.on) {
      // Like a leaf: slower than a stone, and swinging
      fall.vy = Math.max(-3.4, fall.vy - 9 * dt);
      p.x += (fall.vx + Math.sin(this.time * 7) * 1.2) * dt;
      p.y += fall.vy * dt;
      p.z += fall.vz * dt;
      fall.vx *= Math.exp(-0.5 * dt);
      fall.vz *= Math.exp(-0.5 * dt);
      this.letter.rotation.set(Math.sin(this.time * 7) * 0.5, this.letter.rotation.y + dt, 0);
      const ground = this.height(p.x, p.z, p.y) + 0.75;
      if (p.y < ground) {
        p.y = ground;
        fall.on = false;
      }
    } else {
      fall.waits -= dt;
      this.letter.rotation.set(0.5, this.letter.rotation.y + dt * 1.4, 0);
      if (fall.waits < 0) this.letter.visible = false;
    }
    if (Math.hypot(p.x - car.x, p.z - car.z) < REACH && Math.abs(p.y - car.y) < 3.5) {
      this.letter.visible = fall.on = false;
      this.onLetter();
    }
  }
  private fly(dt: number, car: { x: number; y: number; z: number; vx: number; vz: number }) {
    const before = this.time / FLIGHT;
    this.time += dt;
    const t = this.time / FLIGHT,
      fx = Math.sin(this.yaw),
      fz = Math.cos(this.yaw);
    // From behind over the roof, a little to one side, and up and away
    const ahead = lerp(-30, 62, t),
      aside = this.side * (1.5 + Math.abs(t - DROPS) * 16),
      up = 5 + (t - DROPS) ** 2 * 60;
    const x = car.x + fx * ahead + fz * aside,
      z = car.z + fz * ahead - fx * aside,
      y = Math.max(car.y, this.height(x, z, car.y + 3)) + up;
    this.bird.visible = t < 1;
    this.bird.rotation.set(clamp((DROPS - t) * 0.7, -0.35, 0.35), this.yaw - this.side * (t - DROPS) * -0.5, 0, 'YXZ');
    this.bird.position.set(x, y, z);
    // A few strokes, then it glides without a sound.
    const beat = Math.sin(this.time * 11) * (Math.sin(this.time * 1.9) > -0.3 ? 0.75 : 0.12) + 0.1;
    this.wings[0].rotation.z = -beat;
    this.wings[1].rotation.z = beat;
    if (before < DROPS && t >= DROPS) {
      this.letter.position.set(x, y - 0.5, z);
      this.letter.visible = true;
      Object.assign(this.fall, { on: true, vx: car.vx * 1.25, vz: car.vz * 1.25, vy: 0, waits: WAITS });
    }
  }
}
