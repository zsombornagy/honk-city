import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import type { Point } from '../../world/plan';
import { makeEscape } from './escape';
import { trim } from './materials';
import { type Around, type PlayerBody, RoadCar } from './roadCar';

/** Races through town and prefers streets that lead away from the player. */
export class Thief {
  readonly car = new RoadCar('bean', 0x23252b);
  private readonly escape = makeEscape();

  constructor() {
    const b = new Batch();
    // A bag of socks on the roof
    b.add(new THREE.SphereGeometry(0.46, 16, 12).scale(1.1, 0.8, 1), 0xc9a86a, 0, 1.86, -0.5).add(
      new THREE.ConeGeometry(0.17, 0.3, 10),
      0xc9a86a,
      0,
      2.3,
      -0.5,
      Math.PI,
    );
    for (const [x, z, c] of [
      [0.3, -0.2, 0xf2553d],
      [-0.35, -0.35, 0x37b36b],
      [0.1, -0.95, 0x2f8fd0],
    ])
      b.add(new THREE.CapsuleGeometry(0.07, 0.26, 4, 8), c, x, 2.02, z, 0.7, x * 3).add(
        new THREE.CapsuleGeometry(0.07, 0.12, 4, 8),
        c,
        x,
        1.9,
        z + 0.13,
        Math.PI / 2,
      );
    this.car.mesh.decorate(b.geometry()!, trim);
  }
  start(p: Point) {
    const { x, y, z, yaw } = this.escape.begin(p);
    this.car.place(x, z, yaw, y);
  }
  update(dt: number, time: number, p: PlayerBody, around: Around): void {
    const c = this.car,
      far = Math.hypot(p.x - c.x, p.z - c.z);
    // Far away the thief thinks nobody follows and slows down, so there is always a chance.
    c.drive(this.escape.aim(c, p), far > 90 ? 6 : far > 45 ? 9.5 : 12, dt, around, time);
  }
}
