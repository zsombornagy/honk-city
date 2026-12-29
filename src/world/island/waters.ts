import * as THREE from 'three';
import { LAKE, RIVER, riverPoints } from '../plan';
import { makeWater } from '../water';

/** The lake and the river. Both are a bit wider than their beds, and the banks cut them to size. */
export function makeWaters(): THREE.Object3D[] {
  const material = makeWater('lake');
  const lake = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), material);
  lake.scale.set(LAKE.size[0] * 1.13, 1, LAKE.size[1] * 1.13);
  lake.rotation.y = -LAKE.turn;
  lake.position.set(LAKE.at[0], LAKE.level, LAKE.at[1]);
  const pos: number[] = [],
    index: number[] = [];
  riverPoints.forEach((p, i) => {
    const a = riverPoints[Math.max(0, i - 1)],
      b = riverPoints[Math.min(riverPoints.length - 1, i + 1)],
      l = Math.hypot(b.x - a.x, b.z - a.z),
      wide = RIVER.width + 5;
    for (const s of [1, -1])
      pos.push(p.x + ((s * (b.z - a.z)) / l) * wide, p.level - 0.03, p.z - ((s * (b.x - a.x)) / l) * wide);
    if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  const river = new THREE.Mesh(g, material);
  for (const m of [lake, river]) m.receiveShadow = true;
  return [lake, river];
}
