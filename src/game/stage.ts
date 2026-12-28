import * as THREE from 'three';
import { damp } from '../core/math';
import { skyReflections } from '../graphics/sky';
import { makeClouds } from '../world/clouds';

const MIN_RATIO = 0.7;

/** Scene, light, camera and the graphics card. Knows nothing about the game. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1800);
  readonly renderer: THREE.WebGLRenderer;
  /** Pixels drawn for each pixel of the page. */
  pixelRatio = Math.min(devicePixelRatio, 2);
  readonly sun = new THREE.DirectionalLight(0xfff1d6, 3);
  private frameTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    const { scene, sun } = this;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer = renderer;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 0.95;
    scene.background = new THREE.Color(0x9ed8f5);
    scene.environment = skyReflections(renderer);
    scene.environmentIntensity = 0.55;
    scene.fog = new THREE.Fog(0xb8e2f5, 160, 620);
    scene.add(new THREE.HemisphereLight(0xd8efff, 0xa9ad8a, 1.35), sun, sun.target, this.camera, makeClouds());
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 10, far: 300 });
  }

  /** Shadows are only drawn around one point: the car. */
  lightAround(x: number, z: number) {
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + 70, 120, z + 45);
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
  }
  /** Slow graphics card: draw fewer pixels rather than fewer frames. `seconds` is how long the last frame took. */
  adapt(seconds: number, time: number) {
    if (document.hidden || seconds > 0.5) return;
    this.frameTime = damp(this.frameTime, seconds, 0.7, Math.min(seconds, 0.1));
    if (time > 4 && this.frameTime > 0.024 && this.pixelRatio > MIN_RATIO) {
      this.pixelRatio = Math.max(MIN_RATIO, this.pixelRatio * 0.85);
      this.frameTime = 0.016;
      this.resize();
    }
  }
}
