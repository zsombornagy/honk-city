import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { makeRng } from '../../core/math';
import { Batch } from '../batch';
import { without } from '../shaders';
import { staysDry } from '../wetGround';
import { album, CELL, COLUMNS, LAYERS } from './album';
import { BAY, INTERIORS, SHOP_KINDS } from './scenes';

/** How far from the picture the photographer stands, and how high, in metres: as somebody on the pavement does. */
const STANDS = 6.5,
  EYES = 1.55;

/**
 * Takes the photos, once. Until then there is nothing behind the glass. Every material in the game is lit by the town and the sky: without the
 * shadows of clouds, the street lamps and the tunnels, or the shops would look for ever as it was outside when the game was loaded.
 */
export function photographShops(renderer: THREE.WebGLRenderer) {
  without(['airClouds', 'townLamps', 'tunnelNear'], () => takePhotos(renderer));
}
function takePhotos(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(),
    sun = new THREE.DirectionalLight(0xfff2dc, 2.3),
    things = staysDry(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 })),
    near = 1,
    k = near / STANDS,
    // One photo at a time in here, with smooth edges. The big picture would need eight times its memory for them, and keep it.
    photo = new THREE.WebGLRenderTarget(CELL, CELL, { samples: 4, colorSpace: THREE.SRGBColorSpace }),
    glue = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { photo: { value: photo.texture } },
        vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: 'varying vec2 at; uniform sampler2D photo; void main(){ gl_FragColor = texture2D(photo, at); }',
        blending: THREE.NoBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
  // The frame of the picture is exactly one bay, where the plane z = 0 is. Three.js asks for this again when it counts the depth backwards.
  camera.updateProjectionMatrix = () => {
    const { projectionMatrix: frame, projectionMatrixInverse: back } = camera;
    frame.makePerspective(
      (-BAY.wide / 2) * k,
      (BAY.wide / 2) * k,
      (BAY.high - EYES) * k,
      -EYES * k,
      near,
      20,
      camera.coordinateSystem,
      camera.reversedDepth,
    );
    back.copy(frame).invert();
  };
  camera.updateProjectionMatrix();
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
  album.texture.generateMipmaps = false;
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
      // The small versions for far away are made once, after the last one.
      album.texture.generateMipmaps = number === count - 1;
      renderer.setRenderTarget(photo);
      renderer.render(scene, camera);
      album.viewport.set(x, y, CELL, CELL);
      renderer.autoClear = false;
      renderer.setRenderTarget(album);
      glue.render(renderer);
      renderer.autoClear = true;
      scene.remove(mesh);
      mesh.geometry.dispose();
    });
  });
  renderer.setRenderTarget(before);
  renderer.autoClear = autoClear;
  renderer.setClearColor(clear, alpha);
  renderer.shadowMap.autoUpdate = shadows;
  things.dispose();
  photo.dispose();
  (glue.material as THREE.Material).dispose();
  glue.dispose();
  sun.shadow.map?.dispose();
  sun.dispose();
}
