import * as THREE from 'three';
import { patch, swap } from '../graphics/shaders';

/** Materials of everything in the city that takes its colours from its corners. */
export const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
export const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.7 });
export const glass = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.05,
  metalness: 0.65,
  envMapIntensity: 1.3,
});
/** Glass of lamps that burn at night. Their light on the ground comes from somewhere else. */
export const lampGlass = patch(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }),
  'lamp-glass',
  (shader) => {
    shader.fragmentShader = swap(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance += diffuseColor.rgb * (0.25 + 5.0 * townLamps);',
    );
  },
);
