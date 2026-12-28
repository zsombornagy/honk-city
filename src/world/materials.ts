import * as THREE from 'three';

/** Materials of everything in the city that takes its colours from its corners. */
export const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
export const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.7 });
export const glass = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.05,
  metalness: 0.65,
  envMapIntensity: 1.3,
});
