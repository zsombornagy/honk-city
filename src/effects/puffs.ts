import * as THREE from 'three';

const WHITE = new THREE.Color(0xffffff);
/** Dark smoke of a broken engine, and the white steam that comes before. */
export const SMOKE = new THREE.Color(0x2c2c30);
export const STEAM = new THREE.Color(0xe9eef2);

/** Little puffs for tyre smoke and dust. */
export class Puffs {
  readonly mesh: THREE.InstancedMesh;
  private list = Array.from({ length: 110 }, () => ({ x: 0, y: -50, z: 0, t: 9, size: 1, life: 1 }));
  private next = 0;
  private m = new THREE.Matrix4();
  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.4, 1),
      new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 1 }),
      this.list.length,
    );
    this.mesh.frustumCulled = false;
    for (let i = 0; i < this.list.length; i++) this.mesh.setColorAt(i, WHITE);
  }
  /** `life` makes it last longer, so it rises higher. */
  add(x: number, y: number, z: number, size = 1, color = WHITE, life = 1) {
    this.mesh.setColorAt(this.next, color);
    this.mesh.instanceColor!.needsUpdate = true;
    Object.assign(this.list[this.next], {
      x: x + Math.random() * 0.4 - 0.2,
      y,
      z: z + Math.random() * 0.4 - 0.2,
      t: 0,
      size,
      life,
    });
    this.next = (this.next + 1) % this.list.length;
  }
  update(dt: number) {
    this.list.forEach((p, i) => {
      p.t += (dt * 1.5) / p.life;
      p.y += dt * (p.life > 1 ? 1.9 : 1.1);
      const s = p.t < 1 ? Math.sin(p.t * Math.PI) * p.size * (1 + p.t) : 0;
      this.mesh.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(p.x, p.y, p.z));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
