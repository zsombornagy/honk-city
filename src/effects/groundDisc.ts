import * as THREE from 'three';
import type { WorldGround } from '../world/plan';

/** Directions in which a disc asks how high the ground is. */
const SPOKES = 32;

/**
 * A flat disc that is laid over the road, for everything that is drawn on the ground. `out_` in its corners is the way from the middle, 1 at the edge:
 * shaders draw with it, so that every edge is sharp.
 */
export class GroundDisc {
  readonly shape = new THREE.BufferGeometry();
  private readonly at = new THREE.BufferAttribute(new Float32Array((SPOKES + 1) * 3), 3);

  constructor(private readonly radius: number) {
    const out = [0, 0],
      faces: number[] = [];
    for (let i = 0; i < SPOKES; i++) {
      const a = (i / SPOKES) * Math.PI * 2;
      out.push(Math.sin(a), Math.cos(a));
      this.at.setXYZ(i + 1, Math.sin(a) * radius, 0, Math.cos(a) * radius);
      faces.push(0, i + 1, ((i + 1) % SPOKES) + 1);
    }
    this.shape.setAttribute('position', this.at);
    this.shape.setAttribute('out_', new THREE.Float32BufferAttribute(out, 2));
    this.shape.setIndex(faces);
  }
  /** Bends it over the ground around a place. `size` is how much larger the mesh is drawn. */
  lay(x: number, z: number, y: number, ground: WorldGround, size = 1) {
    const { at, radius } = this;
    for (let i = 1; i <= SPOKES; i++) {
      const high = ground.height(x + at.getX(i) * size, z + at.getZ(i) * size, y + 1) - y;
      // Beside a bridge there is nothing to lie on
      at.setY(i, Math.abs(high) > radius * size * 0.6 ? 0 : high);
    }
    at.needsUpdate = true;
  }
}
/** What everything on the ground has in common: it lies on the road without flickering. */
export const onTheGround = (color: number) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  });
