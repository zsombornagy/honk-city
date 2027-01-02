import * as THREE from 'three';
import { SHOP_KINDS } from './scenes';

/** So many pictures belong to a kind of shop: two walls, the middle of the room, and two windows. So two bays side by side are not the same. */
export const LAYERS = 5;
/** Pictures side by side and one over the other, and how large each of them is, in points. */
export const COLUMNS = 8;
export const ROWS = Math.ceil((SHOP_KINDS.length * LAYERS) / COLUMNS);
export const CELL = 320;
/** All pictures in one, `photographShops` fills it. Where nothing stands it is transparent, and colours are multiplied with that already. */
export const album = new THREE.WebGLRenderTarget(COLUMNS * CELL, ROWS * CELL, {
  depthBuffer: false,
  generateMipmaps: true,
  minFilter: THREE.LinearMipmapLinearFilter,
  colorSpace: THREE.SRGBColorSpace,
});
