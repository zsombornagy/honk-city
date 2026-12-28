import * as THREE from 'three';
import { damp } from '../core/math';
import { HAZE, SUN, thickenAir } from '../graphics/air';
import { Picture } from '../graphics/picture';
import { paintSky, skyReflections } from '../graphics/sky';

const MIN_RATIO = 0.7;
/** Side of the square with shadows, and of the picture that holds them. */
const SHADOWS = 190,
  SHADOW_PIXELS = 4096;

/** Scene, light, camera and the graphics card. Knows nothing about the game. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1800);
  readonly renderer: THREE.WebGLRenderer;
  /** Pixels drawn for each pixel of the page. */
  pixelRatio = Math.min(devicePixelRatio, 2);
  readonly sun = new THREE.DirectionalLight(0xffe0b4, 3.9);
  private readonly picture: Picture;
  private frameTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    const { scene, sun } = this;
    thickenAir();
    // The edges are smoothed in the picture that is drawn first, not on the screen.
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer = renderer;
    this.picture = new Picture(renderer);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 0.95;
    scene.background = paintSky(renderer);
    scene.environment = skyReflections(renderer);
    scene.environmentIntensity = 0.6;
    scene.fog = new THREE.Fog(HAZE, 180, 680);
    scene.add(new THREE.HemisphereLight(0xbcd9ff, 0x9c8f70, 0.95), sun, sun.target, this.camera);
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHADOW_PIXELS, SHADOW_PIXELS);
    sun.shadow.radius = 2.2;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, {
      left: -SHADOWS / 2,
      right: SHADOWS / 2,
      top: SHADOWS / 2,
      bottom: -SHADOWS / 2,
      near: 10,
      far: 420,
    });
  }

  /** Shadows are only drawn around one point: a bit in front of the car, on the side that the camera looks at. */
  lightAround(x: number, z: number) {
    const { sun, camera } = this,
      ahead = camera.getWorldDirection(V).setY(0).normalize();
    V.set(x + ahead.x * 45, 0, z + ahead.z * 45);
    // In whole pixels of the shadow picture, otherwise the edges of all shadows crawl while driving.
    const step = SHADOWS / SHADOW_PIXELS,
      a = Math.round(V.dot(ACROSS) / step) * step,
      b = Math.round(V.dot(UPWARDS) / step) * step,
      c = V.dot(SUN);
    sun.target.position.set(0, 0, 0).addScaledVector(ACROSS, a).addScaledVector(UPWARDS, b).addScaledVector(SUN, c);
    sun.position.copy(SUN).multiplyScalar(210).add(sun.target.position);
  }
  prepare() {
    return this.picture.prepare(this.scene, this.camera);
  }
  draw() {
    this.picture.draw(this.scene, this.camera);
  }
  setFieldOfView(degrees: number) {
    if (Math.abs(this.camera.fov - degrees) < 0.05) return;
    this.camera.fov = degrees;
    this.camera.updateProjectionMatrix();
  }
  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    const { x, y } = this.renderer.getDrawingBufferSize(SIZE);
    this.picture.resize(x, y);
  }
  /** Slow graphics card: draw fewer pixels rather than fewer frames. `seconds` is how long the last frame took. */
  adapt(seconds: number, time: number) {
    if (document.hidden || seconds > 0.5) return;
    this.frameTime = damp(this.frameTime, seconds, 0.7, Math.min(seconds, 0.1));
    if (time < 4 || this.frameTime < 0.024) return;
    if (this.picture.shade) {
      this.picture.shade = false;
      this.frameTime = 0.016;
    } else if (this.pixelRatio > MIN_RATIO) {
      this.pixelRatio = Math.max(MIN_RATIO, this.pixelRatio * 0.85);
      this.frameTime = 0.016;
      this.resize();
    }
  }
}

const V = new THREE.Vector3(),
  SIZE = new THREE.Vector2(),
  // The two directions of the shadow picture, as the light looks at the city
  ACROSS = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(),
  UPWARDS = SUN.clone().cross(ACROSS);
