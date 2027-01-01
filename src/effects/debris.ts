import * as THREE from 'three';
import { clamp } from '../core/math';
import type { WorldGround } from '../world/plan';

/** Reused in every frame, so that no memory is wasted. */
const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(),
  C = new THREE.Color();

/** The room in which the driver sits: its middle, how the car is turned, and half of its size. */
export interface Cabin {
  x: number;
  y: number;
  z: number;
  yaw: number;
  wide: number;
  high: number;
  long: number;
}
export function isInside(p: { x: number; y: number; z: number }, { x, y, z, yaw, wide, high, long }: Cabin): boolean {
  const dx = p.x - x,
    dz = p.z - z,
    s = Math.sin(yaw),
    c = Math.cos(yaw);
  return Math.abs(p.y - y) < high && Math.abs(dx * c - dz * s) < wide && Math.abs(dx * s + dz * c) < long;
}

/** Bits of paint, glass and metal that fly off in a crash. */
export class Debris {
  readonly mesh: THREE.InstancedMesh;
  private list = Array.from({ length: 90 }, () => ({
    x: 0,
    y: -50,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    t: 9,
    size: 1,
  }));
  private next = 0;
  /** Where nothing may fly: the cabin of the player's car. From the seat one would see splinters pass through the roof. */
  cabin?: Cabin;
  constructor(private readonly ground: WorldGround) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.26, 0.05, 0.17),
      new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 }),
      this.list.length,
    );
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.list.forEach((_, i) => this.mesh.setColorAt(i, C.set(0xffffff)));
  }
  burst(x: number, y: number, z: number, vx: number, vz: number, count: number, paint: number) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * 6.28,
        r = 1 + Math.random() * 4;
      Object.assign(this.list[this.next], {
        x,
        y,
        z,
        vx: vx * 0.4 + Math.cos(a) * r,
        vy: 2 + Math.random() * 5,
        vz: vz * 0.4 + Math.sin(a) * r,
        spin: 5 + Math.random() * 14,
        t: 0,
        size: 0.5 + Math.random(),
      });
      this.mesh.setColorAt(this.next, C.set(k % 3 ? paint : k % 2 ? 0xdfe9f2 : 0x2a2c31));
      this.next = (this.next + 1) % this.list.length;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }
  /** A glowing splinter where metal scratches along the road. */
  spark(x: number, y: number, z: number, vx: number, vz: number) {
    Object.assign(this.list[this.next], {
      x,
      y,
      z,
      vx: vx * 0.5 + (Math.random() - 0.5) * 4,
      vy: 1 + Math.random() * 3,
      vz: vz * 0.5 + (Math.random() - 0.5) * 4,
      spin: 20,
      // Short, so it starts late in the life of a splinter.
      t: 4.4,
      size: 0.55,
    });
    this.mesh.setColorAt(this.next, C.set(Math.random() < 0.5 ? 0xffd24a : 0xff8a20).multiplyScalar(4));
    this.mesh.instanceColor!.needsUpdate = true;
    this.next = (this.next + 1) % this.list.length;
  }
  update(dt: number) {
    this.list.forEach((p, i) => {
      p.t += dt;
      if (p.t < 5) {
        p.vy -= 16 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (this.cabin && isInside(p, this.cabin)) p.t = 9;
        // The city is flat: its splinters need no search for the ground.
        const floor = this.ground.hilly(p.x, p.z) ? this.ground.height(p.x, p.z, p.y + 1) + 0.1 : 0.1;
        if (p.y < floor) {
          p.y = floor;
          p.vy = Math.abs(p.vy) > 1 ? Math.abs(p.vy) * 0.35 : 0;
          p.vx *= 0.6;
          p.vz *= 0.6;
          if (!p.vy) p.spin = 0;
        }
      }
      const s = p.size * clamp(5 - p.t, 0, 1);
      this.mesh.setMatrixAt(
        i,
        M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.t * p.spin, i, p.t * p.spin * 0.7)), S.setScalar(s)),
      );
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
