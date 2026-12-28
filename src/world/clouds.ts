import * as THREE from 'three';
import { makeRng } from '../core/math';

/** Soft white heaps high above the city. */
export function makeClouds(): THREE.Object3D {
  const rng = makeRng(3),
    geo = new THREE.IcosahedronGeometry(1, 2),
    mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      emissive: 0xc8dcec,
      emissiveIntensity: 0.8,
      fog: false,
    });
  const mesh = new THREE.InstancedMesh(geo, mat, 130),
    m = new THREE.Matrix4();
  for (let i = 0; i < 26; i++) {
    const a = rng() * 6.28,
      r = 180 + rng() * 620,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      y = 115 + rng() * 90;
    for (let k = 0; k < 5; k++) {
      const s = 9 + rng() * 13;
      mesh.setMatrixAt(
        i * 5 + k,
        m.makeScale(s * 1.5, s * 0.6, s).setPosition(x + (k - 2) * 13, y + rng() * 5, z + rng() * 10),
      );
    }
  }
  mesh.frustumCulled = false;
  return mesh;
}
