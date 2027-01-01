import * as THREE from 'three';

interface Flying {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: number;
}
interface Drop extends Flying {
  left: number;
  size: number;
}
const MOST_BLOBS = 120,
  MOST_DROPS = 160,
  GRAVITY = 14;
const PLACE = new THREE.Object3D(),
  WAY = new THREE.Vector3(),
  AHEAD = new THREE.Vector3(0, 0, 1),
  COLOR = new THREE.Color();

/** Blobs of paint in the air, and the drops into which they burst. */
export class PaintDrops {
  readonly group = new THREE.Group();
  private readonly blobs: THREE.InstancedMesh;
  private readonly bits: THREE.InstancedMesh;
  private readonly drops: Drop[] = [];

  constructor() {
    const ball = new THREE.SphereGeometry(1, 12, 8),
      wet = new THREE.MeshStandardMaterial({ roughness: 0.2 });
    this.blobs = new THREE.InstancedMesh(ball, wet, MOST_BLOBS);
    this.bits = new THREE.InstancedMesh(ball, wet, MOST_DROPS);
    for (const m of [this.blobs, this.bits]) {
      m.frustumCulled = false;
      m.count = 0;
      m.setColorAt(0, COLOR.set(0xffffff));
      this.group.add(m);
    }
  }
  /** It bursts here. `size` 1 is a blob, more is a balloon. */
  burst(at: { x: number; y: number; z: number }, color: number, size = 1) {
    for (let i = 0; i < 9 * size; i++) {
      if (this.drops.length >= MOST_DROPS) this.drops.shift();
      const a = Math.random() * 6.283,
        up = Math.random() * 2 - 0.6,
        fast = (3 + Math.random() * 6) * Math.sqrt(size);
      this.drops.push({
        ...{ x: at.x, y: at.y, z: at.z, color },
        vx: Math.cos(a) * fast,
        vy: up * fast * 0.7,
        vz: Math.sin(a) * fast,
        left: 0.45 + Math.random() * 0.4,
        size: (0.1 + Math.random() * 0.16) * size ** 0.4,
      });
    }
  }
  private put(mesh: THREE.InstancedMesh, i: number, b: Flying, size: number, long: number) {
    PLACE.position.set(b.x, b.y, b.z);
    PLACE.quaternion.setFromUnitVectors(AHEAD, WAY.set(b.vx, b.vy, b.vz).normalize());
    PLACE.scale.set(size, size, size * long);
    PLACE.updateMatrix();
    mesh.setMatrixAt(i, PLACE.matrix);
    mesh.setColorAt(i, COLOR.set(b.color));
  }
  update(dt: number, flying: readonly Flying[]) {
    const { blobs, bits, drops } = this;
    blobs.count = Math.min(flying.length, MOST_BLOBS);
    for (let i = 0; i < blobs.count; i++) this.put(blobs, i, flying[i], 0.42, 2.2);
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.left -= dt;
      d.vy -= GRAVITY * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      if (d.left <= 0) drops.splice(i, 1);
    }
    bits.count = drops.length;
    drops.forEach((d, i) => this.put(bits, i, d, d.size * Math.min(1, d.left * 4), 1.3));
    for (const m of [blobs, bits]) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
