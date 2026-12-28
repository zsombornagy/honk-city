import * as THREE from 'three';
import { canvasTexture, FONT } from '../graphics/batch';
import { BLACK } from './catalog/colors';

/** Materials that all cars share. Only the paint belongs to a single car. */
export const glass = new THREE.MeshPhysicalMaterial({
  color: 0x0d1a24,
  roughness: 0.06,
  metalness: 0.2,
  clearcoat: 1,
  clearcoatRoughness: 0.03,
  envMapIntensity: 1.5,
});
export const dark = new THREE.MeshStandardMaterial({ color: BLACK, roughness: 0.75 });
export const detail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
export const shiny = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.16,
  metalness: 0.75,
  envMapIntensity: 1.3,
});
export const lamps = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.1,
  emissive: 0xffffff,
  emissiveIntensity: 0.12,
});
/** Everything about the paint but its colour. */
export const PAINT_FINISH = { roughness: 0.42, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06 };
/** Roof and doors from inside. */
export const headliner = new THREE.MeshStandardMaterial({
  color: 0x6d6a66,
  roughness: 0.95,
  side: THREE.BackSide,
  envMapIntensity: 0.4,
});
export const edges = new THREE.MeshStandardMaterial({
  color: 0x191a1e,
  roughness: 0.9,
  side: THREE.BackSide,
  envMapIntensity: 0.3,
});
/** Glass, seen from inside. */
export const nothing = new THREE.MeshBasicMaterial({ visible: false });
let plate: THREE.MeshStandardMaterial | undefined;
/** Made late, because the font has to be there first. */
export const plateMaterial = () =>
  (plate ??= new THREE.MeshStandardMaterial({
    roughness: 0.5,
    map: canvasTexture(256, 64, (c) => {
      c.fillStyle = '#f7f7f2';
      c.fillRect(0, 0, 256, 64);
      c.fillStyle = '#2456b0';
      c.fillRect(0, 0, 26, 64);
      c.strokeStyle = '#222';
      c.lineWidth = 4;
      c.strokeRect(2, 2, 252, 60);
      c.fillStyle = '#1a1a1a';
      c.font = `700 48px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('HONK 42', 142, 35);
    }),
  }));
