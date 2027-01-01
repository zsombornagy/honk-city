import * as THREE from 'three';
import type { WorldGround } from '../world/plan';

/** Directions and circles in which a disc asks how high the ground is. */
const SPOKES = 24,
  CIRCLES = 4;
/** The ground rises and falls by no more than this, in metres for each metre. What is steeper is an edge, as beside a bridge or a dam, and there the disc goes on level. */
const STEEP = 0.9;

/**
 * A flat disc that is laid over the road, for everything that is drawn on the ground. `out_` in its corners is the way from the middle, 1 at the edge:
 * shaders draw with it, so that every edge is sharp.
 */
export class GroundDisc {
  readonly shape = new THREE.BufferGeometry();
  private readonly at = new THREE.BufferAttribute(new Float32Array((SPOKES * CIRCLES + 1) * 3), 3);

  constructor(private readonly radius: number) {
    const out = [0, 0],
      faces: number[] = [];
    for (let c = 1; c <= CIRCLES; c++)
      for (let i = 0; i < SPOKES; i++) {
        const a = (i / SPOKES) * Math.PI * 2,
          far = c / CIRCLES,
          [x, z] = [Math.sin(a) * far, Math.cos(a) * far],
          here = this.corner(c, i),
          next = this.corner(c, i + 1);
        out.push(x, z);
        this.at.setXYZ(here, x * radius, 0, z * radius);
        if (c === 1) faces.push(0, here, next);
        else faces.push(here, next, this.corner(c - 1, i), next, this.corner(c - 1, i + 1), this.corner(c - 1, i));
      }
    this.shape.setAttribute('position', this.at);
    this.shape.setAttribute('out_', new THREE.Float32BufferAttribute(out, 2));
    this.shape.setIndex(faces);
  }
  private corner(circle: number, spoke: number) {
    return circle ? 1 + (circle - 1) * SPOKES + (spoke % SPOKES) : 0;
  }
  /** Bends it over the ground around a place, whose height is `y`. `size` is how much larger the mesh is drawn. */
  lay(x: number, z: number, y: number, ground: WorldGround, size = 1) {
    const { at } = this,
      most = ((this.radius * size) / CIRCLES) * STEEP;
    for (let i = 0; i < SPOKES; i++) {
      let last = 0;
      for (let c = 1; c <= CIRCLES; c++) {
        const k = this.corner(c, i),
          high = ground.height(x + at.getX(k) * size, z + at.getZ(k) * size, y + last + 1) - y;
        if (Math.abs(high - last) < most) last = high;
        at.setY(k, last);
      }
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
