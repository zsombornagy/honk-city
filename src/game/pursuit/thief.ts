import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import type { Colliders } from '../../world/colliders';
import { BLOCKS, type Crossing, inCity, LANE, nearestCrossing, type Point, roadAt } from '../../world/plan';
import { trim } from './materials';
import { type PlayerBody, RoadCar } from './roadCar';

/** Races through town and prefers streets that lead away from the player. */
export class Thief {
  readonly car = new RoadCar('bean', 0x23252b);
  private from: Crossing = [0, 0];
  private to: Crossing = [0, 0];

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
  /** Starts at a crossing about two blocks from the player. */
  start(p: Point) {
    const [px, pz] = nearestCrossing(p),
      options: Crossing[] = [];
    for (let i = 0; i <= BLOCKS; i++)
      for (let j = 0; j <= BLOCKS; j++) if (Math.abs(i - px) + Math.abs(j - pz) === 2) options.push([i, j]);
    this.from = options[Math.floor(Math.random() * options.length)];
    this.to = this.next(p, this.from, [-1, -1]);
    const yaw = Math.atan2(this.to[0] - this.from[0], this.to[1] - this.from[1]);
    this.car.place(roadAt(this.from[0]) - Math.cos(yaw) * LANE, roadAt(this.from[1]) + Math.sin(yaw) * LANE, yaw);
  }
  private next(p: Point, at: Crossing, back: Crossing): Crossing {
    const list = (
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const
    )
      .map(([a, b]) => [at[0] + a, at[1] + b] as Crossing)
      .filter((n) => inCity(n) && !(n[0] === back[0] && n[1] === back[1]));
    const score = ([a, b]: Crossing) => Math.hypot(roadAt(a) - p.x, roadAt(b) - p.z) + Math.random() * 50;
    return list.map((n) => ({ n, s: score(n) })).reduce((a, b) => (b.s > a.s ? b : a)).n;
  }
  update(dt: number, time: number, p: PlayerBody, obstacles: Colliders): void {
    const c = this.car,
      dx = this.to[0] - this.from[0],
      dz = this.to[1] - this.from[1];
    const end = { x: roadAt(this.to[0]) - dz * LANE, z: roadAt(this.to[1]) + dx * LANE };
    if ((end.x - c.x) * dx + (end.z - c.z) * dz < 9) {
      const last = this.from;
      this.from = this.to;
      this.to = this.next(p, this.from, last);
      this.update(0, time, p, obstacles);
      return;
    }
    const left = (end.x - c.x) * dx + (end.z - c.z) * dz,
      far = Math.hypot(p.x - c.x, p.z - c.z);
    // Far away the thief thinks nobody follows and slows down, so there is always a chance.
    c.drive(
      { x: end.x - dx * (left - 9), z: end.z - dz * (left - 9) },
      far > 90 ? 6 : far > 45 ? 9.5 : 12,
      dt,
      obstacles,
      time,
    );
  }
}
