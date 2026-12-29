import * as THREE from 'three';
import { CarMesh } from '../vehicles/carMesh';
import type { CarSpec } from '../vehicles/catalog';
import type { Stage } from './stage';

const WIDE = 300,
  HIGH = 168;
/** From the front and a little from above, like in a brochure. */
const FROM = new THREE.Vector3(0.82, 0.36, 1).normalize();

/**
 * Small pictures of the cars for the garage. They are drawn by the graphics card of the game, one after the other, so
 * that the garage opens at once and new cars need no picture files.
 */
export class Portraits {
  private readonly done = new Map<string, string>();
  private readonly waiting = new Map<string, () => void>();
  private busy = false;

  constructor(private readonly stage: Stage) {}

  /** Calls `show` with the picture: now, or as soon as it is painted. */
  ask(spec: CarSpec, color: number, show: (url: string) => void) {
    const key = `${spec.id} ${color}`,
      ready = this.done.get(key);
    if (ready) {
      show(ready);
      return;
    }
    // Somebody who asks again for the same car has a new place for the picture.
    this.waiting.set(key, () => {
      const url = this.paint(spec, color);
      this.done.set(key, url);
      show(url);
    });
    if (!this.busy) this.next();
  }
  private next() {
    this.busy = this.waiting.size > 0;
    if (!this.busy) return;
    setTimeout(() => {
      const [key, paint] = this.waiting.entries().next().value!;
      this.waiting.delete(key);
      paint();
      this.next();
    }, 15);
  }

  private paint(spec: CarSpec, color: number): string {
    const { renderer, scene: city } = this.stage,
      scene = new THREE.Scene(),
      car = new CarMesh(spec, color),
      sun = new THREE.DirectionalLight(0xfff4e0, 2.6),
      box = new THREE.Box3().setFromObject(car.root),
      middle = box.getCenter(new THREE.Vector3()),
      camera = new THREE.PerspectiveCamera(24, WIDE / HIGH, 1, 60);
    sun.position.set(3, 6, 5);
    scene.add(car.root, sun, new THREE.HemisphereLight(0xdfeeff, 0x8d8a80, 1.6));
    scene.environment = city.environment;
    scene.environmentIntensity = 0.5;
    // A long car has to be further away to fit in, and a tall one as well.
    const size = box.getSize(new THREE.Vector3()),
      far = Math.max((size.z * 0.6 + size.x * 0.8) / 0.88, size.y / 0.31);
    camera.position.copy(middle).addScaledVector(FROM, far);
    camera.lookAt(middle);

    const target = new THREE.WebGLRenderTarget(WIDE, HIGH, { samples: 4, type: THREE.HalfFloatType }),
      before = renderer.getRenderTarget(),
      background = renderer.getClearColor(new THREE.Color()),
      alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(scene, camera);
    const light = new Uint16Array(WIDE * HIGH * 4);
    renderer.readRenderTargetPixels(target, 0, 0, WIDE, HIGH, light);
    renderer.setRenderTarget(before);
    renderer.setClearColor(background, alpha);
    target.dispose();
    car.dispose();
    return picture(light);
  }
}

/** Light as the graphics card counts it, upside down, becomes a picture for the page. */
function picture(light: Uint16Array): string {
  const canvas = document.createElement('canvas'),
    g = canvas.getContext('2d')!,
    image = new ImageData(WIDE, HIGH);
  canvas.width = WIDE;
  canvas.height = HIGH;
  for (let y = 0; y < HIGH; y++)
    for (let x = 0; x < WIDE; x++) {
      const from = ((HIGH - 1 - y) * WIDE + x) * 4,
        to = (y * WIDE + x) * 4,
        a = Math.min(1, THREE.DataUtils.fromHalfFloat(light[from + 3]));
      if (!a) continue;
      for (let c = 0; c < 3; c++) {
        const v = THREE.DataUtils.fromHalfFloat(light[from + c]) / a;
        image.data[to + c] = 255 * Math.min(1, v) ** (1 / 2.2);
      }
      image.data[to + 3] = 255 * a;
    }
  g.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
