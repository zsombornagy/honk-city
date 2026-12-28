import * as THREE from 'three';

/** Reused in every frame, so that no memory is wasted. */
const M = new THREE.Matrix4(),
  P = new THREE.Vector3();

/** Water in an arc from the car to the fire. */
export class Hose {
  readonly mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.13, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xa8e4ff, roughness: 0.1, emissive: 0x4aa8d8, emissiveIntensity: 0.35 }),
    150,
  );
  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  spray(from: THREE.Vector3, to: THREE.Vector3, time: number) {
    this.mesh.visible = true;
    for (let i = 0; i < 150; i++) {
      const t = (time * 1.7 + i / 150) % 1,
        s = 0.6 + t * 1.3,
        w = t * 0.9;
      P.lerpVectors(from, to, t);
      this.mesh.setMatrixAt(
        i,
        M.makeScale(s, s, s).setPosition(
          P.x + Math.sin(i * 7.3) * w,
          P.y + Math.sin(t * Math.PI) * 2.6 + Math.cos(i * 5.1) * w * 0.6,
          P.z + Math.cos(i * 3.7) * w,
        ),
      );
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
