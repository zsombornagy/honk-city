import * as THREE from 'three';
import { LAKE, placeWaters, RIVER, riverPoints } from '../plan';
import { makeWater } from '../water';

/** A sloping ribbon along a river, `wide` metres to each side. */
function ribbon(points: readonly { x: number; z: number; level: number }[], wide: number): THREE.BufferGeometry {
  const pos: number[] = [],
    index: number[] = [];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(points.length - 1, i + 1)],
      l = Math.hypot(b.x - a.x, b.z - a.z);
    for (const s of [1, -1])
      pos.push(p.x + ((s * (b.z - a.z)) / l) * wide, p.level - 0.03, p.z - ((s * (b.x - a.x)) / l) * wide);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}

/** The lake and the river. Both are a bit wider than their beds, and the banks cut them to size. */
export function makeWaters(): THREE.Object3D[] {
  if (placeWaters) return realWaters(placeWaters);
  const lake = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), makeWater('lake'));
  lake.scale.set(LAKE.size[0] * 1.13, 1, LAKE.size[1] * 1.13);
  lake.rotation.y = -LAKE.turn;
  lake.position.set(LAKE.at[0], LAKE.level, LAKE.at[1]);
  const river = new THREE.Mesh(ribbon(riverPoints, RIVER.width + 5), makeWater('river'));
  for (const m of [lake, river]) m.receiveShadow = true;
  return [lake, river];
}

/** Rivers and ponds of a real place, in one mesh for each kind. */
function realWaters({ rivers, ponds }: NonNullable<typeof placeWaters>): THREE.Object3D[] {
  const all: THREE.Object3D[] = [];
  for (const { points, wide } of rivers) all.push(new THREE.Mesh(ribbon(points, wide / 2 + 3), makeWater('river')));
  const material = makeWater('lake');
  for (const { shape, level } of ponds) {
    // The shape lies in x and -z before it is turned over.
    const g = new THREE.ShapeGeometry(new THREE.Shape(shape.map(([x, z]) => new THREE.Vector2(x, -z))));
    const pond = new THREE.Mesh(g.rotateX(-Math.PI / 2), material);
    pond.position.y = level;
    all.push(pond);
  }
  for (const m of all) m.receiveShadow = true;
  return all;
}
