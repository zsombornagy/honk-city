import type * as THREE from 'three';

/**
 * For things that never move again. Three.js works out where everything is before every picture, also where houses are, and that
 * takes longer than drawing some of them. What is added to a group later is not touched.
 */
export function standStill(thing: THREE.Object3D, moving: readonly (THREE.Object3D | undefined)[] = []) {
  if (moving.includes(thing)) return;
  // Once more for the last time.
  thing.updateMatrix();
  thing.matrixAutoUpdate = false;
  for (const c of thing.children) standStill(c, moving);
}
