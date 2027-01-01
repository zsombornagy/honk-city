import * as THREE from 'three';
import { CarMesh } from '../vehicles/carMesh';
import type { CarSpec } from '../vehicles/catalog';
import { extraSamples } from '../vehicles/extras';
import { shapeName } from '../vehicles/stretch';
import type { Stage } from './stage';

const WIDE = 300,
  HIGH = 196;
/** How much of the picture is car, and over how many pixels its shadow ends at the edge. A van with a giant ice cream on its roof is higher than wide, and may use more of the height, or the van itself would look tiny. */
const FILLS = 0.88,
  FILLS_HEIGHT = 0.95,
  SOFT = 9;
/** From the front and a little from above, like in a brochure. */
const FROM = new THREE.Vector3(0.82, 0.36, 1).normalize();

/** Which picture a place waits for. */
const WANTS = new WeakMap<HTMLImageElement, string>();

/**
 * Small pictures of the cars for the garage. They are drawn by the graphics card of the game, one after the other, so
 * that the garage opens at once and new cars need no picture files.
 */
export class Portraits {
  private readonly done = new Map<string, string>();
  private waiting = new Map<string, { places: HTMLImageElement[]; paint: () => string }>();
  private busy = false;

  constructor(private readonly stage: Stage) {}

  /** Puts the picture into its place: now, or as soon as it is painted. One that somebody looks at comes `first`. */
  ask(spec: CarSpec, color: number, place: HTMLImageElement, first = false) {
    const key = `${shapeName(spec)} ${spec.wing ?? ''} ${spec.lift ?? 0} ${JSON.stringify(spec.style ?? {})} ${JSON.stringify(spec.shows ?? {})} ${color}`,
      ready = this.done.get(key);
    if (ready) {
      WANTS.delete(place);
      place.src = ready;
      return;
    }
    // While it waits for one picture it may be asked for another one, and then only the last one counts.
    WANTS.set(place, key);
    const places = [...(this.waiting.get(key)?.places ?? []), place],
      one = { places, paint: () => this.paint(spec, color) };
    if (first) {
      this.waiting.delete(key);
      this.waiting = new Map([[key, one], ...this.waiting]);
    } else this.waiting.set(key, one);
    if (this.busy) return;
    this.busy = true;
    void this.prepare(spec).then(() => this.next());
  }
  private next() {
    this.busy = this.waiting.size > 0;
    if (!this.busy) return;
    setTimeout(() => {
      for (const [key, { places, paint }] of this.waiting) {
        this.waiting.delete(key);
        // Nobody looks at it any more: the garage is closed, and painting would disturb the driving.
        const wanted = places.filter((p) => p.isConnected && WANTS.get(p) === key);
        if (!wanted.length) continue;
        const ready = paint();
        this.done.set(key, ready);
        for (const p of wanted) p.src = ready;
        break;
      }
      this.next();
    }, 15);
  }

  /** One car that stays, or the graphics card would forget after every picture how such a car is drawn. */
  private sample?: Promise<unknown>;
  /**
   * Lets the graphics card learn to draw cars in the light of these pictures, beside the other work. Without this it does so for the first picture, and in some browsers
   * everything stands still for seconds.
   */
  prepare(spec: CarSpec): Promise<unknown> {
    if (this.sample) return this.sample;
    const { renderer } = this.stage,
      { scene, camera } = this.pose(spec, spec.defaultPaint),
      target = new THREE.WebGLRenderTarget(WIDE, HIGH, { samples: 4, type: THREE.HalfFloatType }),
      before = renderer.getRenderTarget();
    // Stripes and rims too. Every car takes its own away with it, and these stay.
    scene.add(...extraSamples());
    // Shaders are made for the place they draw to.
    renderer.setRenderTarget(target);
    this.sample = renderer.compileAsync(scene, camera).catch(() => {});
    renderer.setRenderTarget(before);
    target.dispose();
    return this.sample;
  }
  /** A car in front of nothing, with a sun of its own. */
  private pose(spec: CarSpec, color: number) {
    const { scene: city } = this.stage,
      scene = new THREE.Scene(),
      car = new CarMesh(spec, color),
      sun = new THREE.DirectionalLight(0xfff4e0, 2.6),
      camera = new THREE.PerspectiveCamera(24, WIDE / HIGH, 1, 60);
    sun.position.set(3, 6, 5);
    scene.add(car.root, sun, new THREE.HemisphereLight(0xdfeeff, 0x8d8a80, 1.6));
    scene.environment = city.environment;
    scene.environmentIntensity = 0.5;
    camera.position.copy(FROM).multiplyScalar(spec.length * 2.6);
    camera.lookAt(0, spec.width * 0.4, 0);
    fill(camera, car.root);
    return { scene, camera, car };
  }

  private paint(spec: CarSpec, color: number): string {
    const { renderer } = this.stage,
      { scene, camera, car } = this.pose(spec, color),
      target = new THREE.WebGLRenderTarget(WIDE, HIGH, { samples: 4, type: THREE.HalfFloatType }),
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

/** Shifts and stretches what the camera sees, so that the car fills its picture. */
function fill(camera: THREE.PerspectiveCamera, car: THREE.Object3D) {
  const seen = new THREE.Box2(),
    p = new THREE.Vector3();
  car.updateMatrixWorld(true);
  camera.updateMatrixWorld();
  car.traverse((o) => {
    // The shadow below the car is a flat piece, and may be cut off.
    if (!(o instanceof THREE.Mesh) || o.geometry instanceof THREE.PlaneGeometry) return;
    const at = o.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i += 2) {
      p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).project(camera);
      seen.expandByPoint(new THREE.Vector2(p.x, p.y));
    }
  });
  const size = seen.getSize(new THREE.Vector2()),
    middle = seen.getCenter(new THREE.Vector2()),
    k = 2 * Math.min(FILLS / size.x, FILLS_HEIGHT / size.y);
  // Not by hand in the matrix of the camera: Three.js works that out again when it draws.
  camera.setViewOffset(
    WIDE,
    HIGH,
    ((middle.x - 1 / k + 1) / 2) * WIDE,
    ((1 - middle.y - 1 / k) / 2) * HIGH,
    WIDE / k,
    HIGH / k,
  );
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
        edge = Math.min(x, y, WIDE - 1 - x, HIGH - 1 - y) / SOFT,
        a = Math.min(1, THREE.DataUtils.fromHalfFloat(light[from + 3]));
      if (!a) continue;
      for (let c = 0; c < 3; c++) {
        const v = THREE.DataUtils.fromHalfFloat(light[from + c]) / a;
        image.data[to + c] = 255 * Math.min(1, v) ** (1 / 2.2);
      }
      image.data[to + 3] = 255 * a * Math.min(1, edge);
    }
  g.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
