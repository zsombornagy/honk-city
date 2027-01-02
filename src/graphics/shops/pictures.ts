import * as THREE from 'three';
import { makeRng } from '../../core/math';
import { Batch } from '../batch';
import { BAY, INTERIORS, SHOP_KINDS } from './scenes';

/** So many pictures belong to a kind of shop: two walls, the middle of the room, and two windows. So two bays side by side are not the same. */
export const LAYERS = 5;
/** Pictures side by side and one over the other, and how large each of them is, in points. */
export const COLUMNS = 8;
export const ROWS = Math.ceil((SHOP_KINDS.length * LAYERS) / COLUMNS);
const CELL = 320;
/** How far from the picture the photographer stands, and how high, in metres: as somebody on the pavement does. */
const STANDS = 6.5,
  EYES = 1.55;

const target = new THREE.WebGLRenderTarget(COLUMNS * CELL, ROWS * CELL, {
  samples: 4,
  generateMipmaps: true,
  minFilter: THREE.LinearMipmapLinearFilter,
  colorSpace: THREE.SRGBColorSpace,
});
/** All pictures in one. Where nothing stands it is transparent, and colours are multiplied with that already. */
export const shopPictures = target.texture;

/** Takes the photos, once. Until then there is nothing behind the glass. */
export function photographShops(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(),
    sun = new THREE.DirectionalLight(0xfff2dc, 2.3),
    things = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }),
    near = 1,
    k = near / STANDS;
  // The frame of the picture is exactly one bay, where the plane z = 0 is.
  camera.projectionMatrix.makePerspective(
    (-BAY.wide / 2) * k,
    (BAY.wide / 2) * k,
    (BAY.high - EYES) * k,
    -EYES * k,
    near,
    20,
  );
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.position.set(0, EYES, STANDS);
  // The lamps of a shop hang in front of the shelves, a little to the side.
  sun.position.set(-1.3, 4.6, 3.4);
  sun.target.position.set(0, 1, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.01;
  Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 0.5, far: 9 });
  scene.add(new THREE.HemisphereLight(0xfff8ee, 0x8a7460, 1.5), sun, sun.target);

  const before = renderer.getRenderTarget(),
    { autoClear } = renderer,
    clear = renderer.getClearColor(new THREE.Color()),
    alpha = renderer.getClearAlpha(),
    shadows = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = true;
  renderer.setClearColor(0x000000, 0);
  target.scissorTest = true;
  target.texture.generateMipmaps = false;
  renderer.autoClear = true;
  const count = SHOP_KINDS.length * LAYERS;
  SHOP_KINDS.forEach((kind, n) => {
    const { wall, middle, window } = INTERIORS[kind];
    [wall, wall, middle, window, window].forEach((draw, layer) => {
      const number = n * LAYERS + layer,
        b = new Batch();
      draw(b, makeRng(number * 7 + 5));
      const mesh = new THREE.Mesh(b.geometry(), things);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      const x = (number % COLUMNS) * CELL,
        y = Math.floor(number / COLUMNS) * CELL;
      target.viewport.set(x, y, CELL, CELL);
      target.scissor.set(x, y, CELL, CELL);
      // The small versions for far away are made once, after the last one.
      target.texture.generateMipmaps = number === count - 1;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      scene.remove(mesh);
      mesh.geometry.dispose();
    });
  });
  renderer.setRenderTarget(before);
  renderer.autoClear = autoClear;
  renderer.setClearColor(clear, alpha);
  renderer.shadowMap.autoUpdate = shadows;
  things.dispose();
  sun.shadow.map?.dispose();
  sun.dispose();
}
