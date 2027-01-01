import * as THREE from 'three';
import type { Surface } from './surface';

export const stripePaint = (color: number) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.3,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
/** Two ribbons from the nose over the roof to the tail. They lie on the car wherever that goes. */
export function stripes(at: Surface, length: number, color: number): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const pos: number[] = [],
    index: number[] = [],
    steps = Math.round(length * 14);
  for (const middle of [-0.27, 0.27]) {
    let last = -1;
    for (let i = 0; i <= steps; i++) {
      const z = (i / steps - 0.5) * length * 0.985,
        heights = [-0.13, 0.13].map((dx) => at(middle + dx, z, true));
      if (heights.includes(undefined)) {
        last = -1;
        continue;
      }
      const first = pos.length / 3;
      for (const [k, dx] of [-0.13, 0.13].entries()) pos.push(middle + dx, heights[k]! + 0.014, z);
      if (last >= 0) index.push(last, first, last + 1, last + 1, first, first + 1);
      last = first;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return new THREE.Mesh(g, stripePaint(color));
}
