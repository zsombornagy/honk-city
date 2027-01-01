import * as THREE from 'three';
import { paint } from '../../graphics/batch';
import { surface, TILE } from '../../graphics/textures';
import { type DoorPath, halfAt, land } from '../plan';
import { DRAWN } from './terrain';

/** Over the ground: enough for the corners of its triangles, and less than what a shoe is high. */
const OVER = 0.045;
/** From one row of corners to the next, in metres. */
const STEP = 0.5;
const GRAVEL = 0xd3c09a;

/** Worn ways from the doors to the road. They follow the ground, so they have corners every half metre. On `flat` ground the height is known. */
export function pathMesh(paths: readonly DoorPath[], flat?: number): THREE.Mesh | undefined {
  if (!paths.length) return;
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (const path of paths) {
    const { from, to } = path,
      long = Math.hypot(to.x - from.x, to.z - from.z),
      rows = Math.max(2, Math.ceil(long / STEP)),
      dx = (to.x - from.x) / long,
      dz = (to.z - from.z) / long,
      first = position.length / 3;
    for (let i = 0; i <= rows; i++) {
      const part = i / rows,
        half = halfAt(path, part, (1 - part) * long);
      for (const side of [-1, 0, 1]) {
        const x = from.x + dx * part * long - dz * half * side,
          z = from.z + dz * part * long + dx * half * side;
        position.push(x, (flat ?? land.drawn(x, z) + DRAWN) + OVER, z);
        uv.push(x / TILE, z / TILE);
      }
      if (!i) continue;
      const at = first + i * 3;
      for (const k of [0, 1]) index.push(at + k - 3, at + k + 1, at + k, at + k - 3, at + k - 2, at + k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(paint(g, GRAVEL), surface('sand'));
  mesh.receiveShadow = true;
  return mesh;
}
