import * as THREE from 'three';
import type { Building } from '../world/plan';

/** Reused in every frame, so that no memory is wasted. */
const M = new THREE.Matrix4(),
  P = new THREE.Vector3(),
  C = new THREE.Color();

/** A house on fire: flames that lick out of the front, and dark smoke above. `power` 1 burns, 0 is out. */
export class HouseFire {
  readonly group = new THREE.Group();
  power = 0;
  private flames: THREE.InstancedMesh;
  private smoke: THREE.InstancedMesh;
  private at = new THREE.Vector3();
  private side = new THREE.Vector3();
  private height = 5;
  constructor() {
    const blob = new THREE.IcosahedronGeometry(0.5, 1);
    this.flames = new THREE.InstancedMesh(
      blob,
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }),
      60,
    );
    this.smoke = new THREE.InstancedMesh(
      blob,
      new THREE.MeshStandardMaterial({
        color: 0x3a3a40,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        roughness: 1,
      }),
      26,
    );
    for (const m of [this.flames, this.smoke]) {
      m.frustumCulled = false;
      this.group.add(m);
    }
    for (let i = 0; i < 60; i++) this.flames.setColorAt(i, C.set(0xffffff));
    this.group.visible = false;
  }
  light(b: Building) {
    if (b.yaw !== undefined) {
      // On a real street the house looks to where it wants, and the ground has a height.
      const s = Math.sin(b.yaw),
        c = Math.cos(b.yaw),
        out = b.d / 2 + 0.3;
      this.at.set(b.x + s * out, (b.y ?? 0) + 0.8, b.z + c * out);
      this.side.set(c, 0, -s).multiplyScalar(Math.min(b.w, 11) * 0.4);
      this.height = Math.min(b.h, 8);
      this.power = 1;
      this.group.visible = true;
      return;
    }
    const dx = Math.sign(Math.round(b.stop.x - b.x)),
      dz = Math.sign(Math.round(b.stop.z - b.z));
    const east = b.facing % 2 === 1;
    this.at.set(b.x + (east ? dx * (b.d / 2 + 0.3) : 0), 0.8, b.z + (east ? 0 : dz * (b.d / 2 + 0.3)));
    this.side.set(east ? 0 : 1, 0, east ? 1 : 0).multiplyScalar(Math.min(b.w, 11) * 0.4);
    this.height = Math.min(b.h, 8);
    this.power = 1;
    this.group.visible = true;
  }
  /** Height of the ground in front of the house. */
  get floor() {
    return this.at.y - 0.8;
  }
  get center() {
    return P.set(this.at.x, this.at.y + this.height * 0.45, this.at.z).clone();
  }
  update(time: number) {
    if (!this.group.visible) return;
    const { at, side, height, power } = this;
    for (let i = 0; i < 60; i++) {
      const seat = i % 5,
        t = (time * (0.7 + (i % 7) * 0.08) + i * 0.381) % 1,
        k = seat / 2 - 1,
        s = (1 - t) * (1.6 + (i % 4) * 0.5) * power * Math.min(1, t * 8);
      const sway = Math.sin(time * 5 + i) * 0.25 * t,
        y = at.y + (seat % 2 ? height * 0.5 : height * 0.12) + t * 3;
      this.flames.setMatrixAt(
        i,
        M.makeScale(s, s * 1.7, s).setPosition(at.x + side.x * (k + sway * 0.3), y, at.z + side.z * (k + sway * 0.3)),
      );
      this.flames.setColorAt(i, C.setHSL(0.13 - t * 0.12, 1, 0.62 - t * 0.12));
    }
    for (let i = 0; i < 26; i++) {
      const t = (time * 0.22 + i / 26) % 1,
        s = (1.4 + t * 5) * (0.35 + power * 0.65) * Math.min(1, (1 - t) * 3);
      this.smoke.setMatrixAt(
        i,
        M.makeScale(s, s, s).setPosition(
          at.x + side.x * Math.sin(i * 2.1) * 0.8 + t * 5,
          at.y + height * 0.7 + t * 17,
          at.z + side.z * Math.sin(i * 2.1) * 0.8 + t * 2,
        ),
      );
    }
    this.flames.instanceMatrix.needsUpdate = this.smoke.instanceMatrix.needsUpdate = true;
    this.flames.instanceColor!.needsUpdate = true;
  }
}
