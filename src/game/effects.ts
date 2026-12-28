import * as THREE from 'three';
import { clamp } from '../core/math';
import type { Building } from '../world/layout';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();

/** Bits of paint, glass and metal that fly off in a crash. */
export class Debris {
  readonly mesh: THREE.InstancedMesh;
  private list = Array.from({ length: 60 }, () => ({ x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, t: 9, size: 1 }));
  private next = 0;
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.05, 0.17), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 }), this.list.length);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.list.forEach((_, i) => this.mesh.setColorAt(i, C.set(0xffffff)));
  }
  burst(x: number, y: number, z: number, vx: number, vz: number, count: number, paint: number) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * 6.28, r = 1 + Math.random() * 4;
      Object.assign(this.list[this.next], { x, y, z, vx: vx * 0.4 + Math.cos(a) * r, vy: 2 + Math.random() * 5, vz: vz * 0.4 + Math.sin(a) * r, spin: 5 + Math.random() * 14, t: 0, size: 0.5 + Math.random() });
      this.mesh.setColorAt(this.next, C.set(k % 3 ? paint : k % 2 ? 0xdfe9f2 : 0x2a2c31));
      this.next = (this.next + 1) % this.list.length;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number) {
    this.list.forEach((p, i) => {
      p.t += dt;
      if (p.t < 5) {
        p.vy -= 16 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.1) { p.y = 0.1; p.vy = Math.abs(p.vy) > 1 ? Math.abs(p.vy) * 0.35 : 0; p.vx *= 0.6; p.vz *= 0.6; if (!p.vy) p.spin = 0; }
      }
      const s = p.size * clamp(5 - p.t, 0, 1);
      this.mesh.setMatrixAt(i, M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.t * p.spin, i, p.t * p.spin * 0.7)), S.setScalar(s)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** A house on fire: flames that lick out of the front, and dark smoke above. `power` 1 burns, 0 is out. */
export class Fire {
  readonly group = new THREE.Group();
  power = 0;
  private flames: THREE.InstancedMesh;
  private smoke: THREE.InstancedMesh;
  private at = new THREE.Vector3();
  private side = new THREE.Vector3();
  private height = 5;
  constructor() {
    const blob = new THREE.IcosahedronGeometry(0.5, 1);
    this.flames = new THREE.InstancedMesh(blob, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }), 60);
    this.smoke = new THREE.InstancedMesh(blob, new THREE.MeshStandardMaterial({ color: 0x3a3a40, transparent: true, opacity: 0.4, depthWrite: false, roughness: 1 }), 26);
    for (const m of [this.flames, this.smoke]) { m.frustumCulled = false; this.group.add(m); }
    for (let i = 0; i < 60; i++) this.flames.setColorAt(i, C.set(0xffffff));
    this.group.visible = false;
  }
  light(b: Building) {
    const dx = Math.sign(Math.round(b.stop.x - b.x)), dz = Math.sign(Math.round(b.stop.z - b.z));
    const east = b.facing % 2 === 1;
    this.at.set(b.x + (east ? dx * (b.d / 2 + 0.3) : 0), 0.8, b.z + (east ? 0 : dz * (b.d / 2 + 0.3)));
    this.side.set(east ? 0 : 1, 0, east ? 1 : 0).multiplyScalar(Math.min(b.w, 11) * 0.4);
    this.height = Math.min(b.h, 8);
    this.power = 1;
    this.group.visible = true;
  }
  get center() { return P.set(this.at.x, this.at.y + this.height * 0.45, this.at.z).clone(); }
  update(time: number) {
    if (!this.group.visible) return;
    const { at, side, height, power } = this;
    for (let i = 0; i < 60; i++) {
      const seat = i % 5, t = (time * (0.7 + (i % 7) * 0.08) + i * 0.381) % 1, k = seat / 2 - 1, s = (1 - t) * (1.6 + (i % 4) * 0.5) * power * Math.min(1, t * 8);
      const sway = Math.sin(time * 5 + i) * 0.25 * t, y = at.y + (seat % 2 ? height * 0.5 : height * 0.12) + t * 3;
      this.flames.setMatrixAt(i, M.makeScale(s, s * 1.7, s).setPosition(at.x + side.x * (k + sway * 0.3), y, at.z + side.z * (k + sway * 0.3)));
      this.flames.setColorAt(i, C.setHSL(0.13 - t * 0.12, 1, 0.62 - t * 0.12));
    }
    for (let i = 0; i < 26; i++) {
      const t = (time * 0.22 + i / 26) % 1, s = (1.4 + t * 5) * (0.35 + power * 0.65) * Math.min(1, (1 - t) * 3);
      this.smoke.setMatrixAt(i, M.makeScale(s, s, s).setPosition(at.x + side.x * Math.sin(i * 2.1) * 0.8 + t * 5, at.y + height * 0.7 + t * 17, at.z + side.z * Math.sin(i * 2.1) * 0.8 + t * 2));
    }
    this.flames.instanceMatrix.needsUpdate = this.smoke.instanceMatrix.needsUpdate = true;
    this.flames.instanceColor!.needsUpdate = true;
  }
}

/** Water in an arc from the car to the fire. */
export class Hose {
  readonly mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshStandardMaterial({ color: 0xa8e4ff, roughness: 0.1, emissive: 0x4aa8d8, emissiveIntensity: 0.35 }), 150);
  constructor() { this.mesh.frustumCulled = false; this.mesh.visible = false; }
  spray(from: THREE.Vector3, to: THREE.Vector3, time: number) {
    this.mesh.visible = true;
    for (let i = 0; i < 150; i++) {
      const t = (time * 1.7 + i / 150) % 1, s = 0.6 + t * 1.3, w = t * 0.9;
      P.lerpVectors(from, to, t);
      this.mesh.setMatrixAt(i, M.makeScale(s, s, s).setPosition(P.x + Math.sin(i * 7.3) * w, P.y + Math.sin(t * Math.PI) * 2.6 + Math.cos(i * 5.1) * w * 0.6, P.z + Math.cos(i * 3.7) * w));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
