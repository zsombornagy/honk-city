import * as THREE from 'three';

const ease = (t: number) => t * t * (3 - 2 * t);
const V = new THREE.Vector3(),
  I = new THREE.Matrix4();

/**
 * Real dents: every corner of the car near the crash is pushed along with it and the metal around it
 * crumples. Cars share their shapes, so a dented car first gets copies of its own.
 */
export class Dents {
  private copies = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  constructor(
    private body: THREE.Object3D,
    private skip: (o: THREE.Object3D) => boolean,
  ) {}

  get any() {
    return this.copies.size > 0;
  }
  private meshes() {
    const out: THREE.Mesh[] = [];
    for (const o of this.body.children) if (o instanceof THREE.Mesh && !this.skip(o)) out.push(o);
    return out;
  }
  /** `at` and `push` are in the space of the car; `size` is the reach of the dent in metres. */
  hit(at: THREE.Vector3, push: THREE.Vector3, size: number) {
    const done = new Set<THREE.BufferGeometry>();
    for (const m of this.meshes()) {
      if (![...this.copies.values()].includes(m.geometry)) {
        let own = this.copies.get(m.geometry);
        if (!own) {
          own = m.geometry.clone();
          this.copies.set(m.geometry, own);
        }
        m.geometry = own;
      }
      const g = m.geometry;
      if (done.has(g)) continue;
      done.add(g);
      const p = g.attributes.position as THREE.BufferAttribute,
        n = g.attributes.normal as THREE.BufferAttribute;
      I.copy(m.matrix);
      for (let i = 0; i < p.count; i++) {
        V.fromBufferAttribute(p, i).applyMatrix4(I);
        const d = V.distanceTo(at) / size;
        if (d >= 1) continue;
        // The same place always crumples the same way, so neighbouring corners stay together.
        const k = ease(1 - d),
          a = Math.sin(V.x * 9.1 + V.y * 5.3) * Math.cos(V.z * 7.7 + V.y * 3.1),
          b = Math.sin(V.z * 8.3 - V.x * 6.1 + 1);
        const w = k * (0.8 + a * 0.35);
        p.setXYZ(
          i,
          p.getX(i) + push.x * w + b * 0.05 * k,
          p.getY(i) + push.y * w + a * 0.05 * k,
          p.getZ(i) + push.z * w + a * 0.05 * k,
        );
        V.set(n.getX(i) + a * k * 0.8, n.getY(i) + b * k * 0.8, n.getZ(i) - a * b * k * 0.8).normalize();
        n.setXYZ(i, V.x, V.y, V.z);
      }
      p.needsUpdate = n.needsUpdate = true;
    }
  }
  /** As good as new. */
  repair() {
    for (const m of this.meshes()) for (const [old, own] of this.copies) if (m.geometry === own) m.geometry = old;
    for (const own of this.copies.values()) own.dispose();
    this.copies.clear();
  }
}
