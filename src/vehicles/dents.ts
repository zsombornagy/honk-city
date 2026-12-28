import * as THREE from 'three';
import { clamp } from '../core/math';

const ease = (t: number) => t * t * (3 - 2 * t);
/** Nothing is pushed further than this, however often the car crashes. */
const DEEPEST = 0.75;
const V = new THREE.Vector3(),
  MOVED = new THREE.Vector3();

export interface DentedShape {
  geometry: THREE.BufferGeometry;
  /** Sheet metal gets real folds; small round parts only lean. */
  sheet: boolean;
  /** 1 goes all the way with the dent; a bonnet springs open instead of being crushed. */
  give: number;
}

/**
 * Real dents: every corner of the car near the crash is pushed along with it, and the metal around it
 * folds and gets dirty. The shapes have to belong to this one car.
 */
export class Dents {
  private readonly originals: Float32Array[];
  constructor(private readonly shapes: DentedShape[]) {
    this.originals = shapes.map((s) => (s.geometry.attributes.position.array as Float32Array).slice());
  }

  /** `at` and `push` are in the space of the car; `size` is the reach of the dent in metres. */
  hit(at: THREE.Vector3, push: THREE.Vector3, size: number) {
    this.shapes.forEach(({ geometry, sheet, give }, s) => {
      const p = geometry.attributes.position as THREE.BufferAttribute,
        n = geometry.attributes.normal as THREE.BufferAttribute,
        c = geometry.attributes.color as THREE.BufferAttribute | undefined,
        old = this.originals[s];
      let touched = false;
      for (let i = 0; i < p.count; i++) {
        // Measured where the corner was when the car was new, so neighbours always stay together.
        const x = old[i * 3],
          y = old[i * 3 + 1],
          z = old[i * 3 + 2],
          d = V.set(x, y, z).distanceTo(at) / size;
        if (d >= 1) continue;
        touched = true;
        const k = ease(1 - d) * give,
          a = Math.sin(x * 9.1 + y * 5.3) * Math.cos(z * 7.7 + y * 3.1),
          b = Math.sin(z * 8.3 - x * 6.1 + 1),
          fold = Math.sin(x * 23 + z * 17) * Math.cos(y * 19 - z * 11);
        const w = k * (0.8 + a * 0.4),
          crumple = 0.07 * k,
          sharp = sheet ? 0.045 * k * fold : 0;
        MOVED.set(
          p.getX(i) - x + push.x * w + b * crumple + sharp,
          p.getY(i) - y + push.y * w + a * crumple + sharp,
          p.getZ(i) - z + push.z * w + a * crumple - sharp,
        ).clampLength(0, DEEPEST);
        p.setXYZ(i, x + MOVED.x, y + MOVED.y, z + MOVED.z);
        if (!sheet) {
          V.set(n.getX(i) + a * k * 0.8, n.getY(i) + b * k * 0.8, n.getZ(i) - a * b * k * 0.8).normalize();
          n.setXYZ(i, V.x, V.y, V.z);
        } else if (c) {
          // Paint comes off where it hurts most.
          const dirt = 1 - clamp((k - 0.25) * 1.5, 0, 1) * (0.45 + 0.4 * Math.abs(fold + a * 0.5));
          c.setXYZ(i, c.getX(i) * dirt, c.getY(i) * dirt, c.getZ(i) * dirt);
        }
      }
      if (!touched) return;
      p.needsUpdate = n.needsUpdate = true;
      if (sheet) geometry.computeVertexNormals();
      if (c) c.needsUpdate = true;
      geometry.computeBoundingSphere();
    });
  }
}
