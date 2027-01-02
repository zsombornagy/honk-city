import * as THREE from 'three';
import { graphicsCardName } from '../core/frames';
import { FINE, fogAt } from '../core/weather';
import { setAir, thickenAir } from '../graphics/air';
import { setClocks } from '../graphics/clockHands';
import { Daylight } from '../graphics/daylight';
import { detailEye } from '../graphics/dissolve';
import { addLamplight, Lamplight } from '../graphics/lamplight';
import { Picture } from '../graphics/picture';
import { Sky } from '../graphics/sky';
import { darkenTunnels } from '../graphics/tunnelLight';
import { addWetGround, wetGround } from '../graphics/wetGround';
import { LAMP_EVERY } from '../world/island/tunnel';

const MIN_RATIO = 0.7;
/** One step of the sun: a fifth of a degree. */
const TURN = 0.0035;
/** From here to there everything fades into the haze, in metres: on a clear day, and in the thickest fog. */
const CLEAR = [700, 3400] as const,
  THICK = [1, 150] as const;
/** Side of the square with shadows, and of the picture that holds them. */
const SHADOWS = 190,
  SHADOW_PIXELS = 4096;

/** Scene, light, camera and the graphics card. Knows nothing about the game. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 7000);
  readonly renderer: THREE.WebGLRenderer;
  /** Pixels drawn for each pixel of the page. */
  pixelRatio = Math.min(devicePixelRatio, 2);
  /** The light of the hour, and the lamps of the town. */
  readonly light = new Daylight();
  readonly lamplight: Lamplight;
  /** The only light with shadows: the sun by day, the moon at night. */
  private readonly sun = new THREE.DirectionalLight(0xffffff, 1);
  private readonly heaven = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private readonly fog = new THREE.Fog(0xffffff, ...CLEAR);
  private readonly sky: Sky;
  private readonly picture: Picture;
  /** Where the shadows come from at the moment. */
  private readonly from = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    const { scene, sun } = this;
    thickenAir();
    addLamplight();
    darkenTunnels(LAMP_EVERY);
    addWetGround();
    setAir(this.light);
    // The edges are smoothed in the picture that is drawn first, not on the screen.
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      // Exact also far away. Without it the lawns of the city flicker as soon as one sees them from a plane.
      reversedDepthBuffer: true,
    });
    this.renderer = renderer;
    // Asking whether a shader has mistakes means waiting until it is ready. Only for those who change shaders.
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.picture = new Picture(renderer);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    this.sky = new Sky(renderer, this.light);
    this.lamplight = new Lamplight(renderer);
    // It would tell everything in it to work out its place again.
    scene.matrixAutoUpdate = false;
    scene.environment = this.sky.reflections;
    scene.environmentIntensity = 0.6;
    scene.fog = this.fog;
    scene.add(this.heaven, sun, sun.target, this.camera, this.sky.mesh, this.lamplight.glows);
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

  private weather = FINE;
  /** Sets the sky and all the light for a time of day. `time` lets the clouds move. */
  setHour(hour: number, time: number, weather = FINE) {
    setClocks(hour);
    wetGround(weather, time);
    const { light, sun, heaven, fog } = this;
    // In steps, because all colours are mixed again whenever it changes
    const thick = Math.round(fogAt(weather, this.camera.position.y) * 50) / 50;
    if (hour !== light.hour || weather !== this.weather || thick !== light.weather.fog) {
      this.weather = weather;
      // Up on a mountain the sun shines, whatever it is like in the valley.
      light.set(hour, { ...weather, fog: thick });
      setAir(light);
    }
    sun.color.copy(light.light);
    heaven.color.copy(light.colors.above);
    heaven.groundColor.copy(light.colors.below);
    fog.color.copy(light.colors.haze);
    const { rain } = weather;
    fog.near = CLEAR[0] * (THICK[0] / CLEAR[0]) ** thick * (1 - 0.7 * rain);
    fog.far = CLEAR[1] * (THICK[1] / CLEAR[1]) ** thick * (1 - 0.55 * rain);
    this.renderer.toneMappingExposure = light.exposure;
    this.sky.update(light, time, thick);
  }
  /** Shadows are only drawn around one point: a bit in front of the car, on the side that the camera looks at. */
  lightAround(x: number, y: number, z: number) {
    const { sun, camera } = this,
      { from } = this,
      ahead = camera.getWorldDirection(V).setY(0).normalize();
    // The sun turns in small steps: with a new direction in every frame the edges of all shadows would shiver.
    if (from.angleTo(this.light.from) > TURN) from.copy(this.light.from);
    ACROSS.set(0, 1, 0).cross(from).normalize();
    UPWARDS.copy(from).cross(ACROSS);
    V.set(x + ahead.x * 45, y, z + ahead.z * 45);
    // In whole pixels of the shadow picture, otherwise the edges of all shadows crawl while driving.
    const step = SHADOWS / SHADOW_PIXELS,
      a = Math.round(V.dot(ACROSS) / step) * step,
      b = Math.round(V.dot(UPWARDS) / step) * step,
      c = V.dot(from);
    sun.target.position.set(0, 0, 0).addScaledVector(ACROSS, a).addScaledVector(UPWARDS, b).addScaledVector(from, c);
    sun.position.copy(from).multiplyScalar(210).add(sun.target.position);
  }
  private readonly learnt = new Set<string>();
  /**
   * Hands the shaders of all new materials in here to the graphics card, and does not wait: it learns them beside the other work.
   * The things need not be in the scene yet.
   */
  learn(things: THREE.Object3D) {
    const samples: THREE.Object3D[] = [];
    things.traverse((o) => {
      const { material } = o as THREE.Mesh;
      if (!material) return;
      const all = Array.isArray(material) ? material : [material],
        kind = `${all.map((m) => m.uuid)} ${o instanceof THREE.InstancedMesh && !!o.instanceColor} ${o.type}`;
      if (this.learnt.has(kind)) return;
      this.learnt.add(kind);
      samples.push(o);
    });
    this.picture.learn(samples, this.camera, this.scene);
  }
  prepare() {
    return this.picture.prepare(this.scene, this.camera);
  }
  /** `placed` when something was drawn a moment ago: then everything knows already where it is. */
  draw(placed = false) {
    detailEye.value.copy(this.camera.position);
    this.scene.matrixWorldAutoUpdate = !placed;
    this.picture.draw(this.scene, this.camera);
    this.scene.matrixWorldAutoUpdate = true;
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
  /** Slow graphics card: first no dark corners, then fewer pixels. Returns false when nothing is left to give up. */
  simplify(): boolean {
    if (this.picture.shade) this.picture.shade = false;
    else if (this.pixelRatio > MIN_RATIO) {
      this.pixelRatio = Math.max(MIN_RATIO, this.pixelRatio * 0.85);
      this.resize();
    } else return false;
    return true;
  }
  /** Nothing is left to give up. */
  get simplest() {
    return !this.picture.shade && this.pixelRatio <= MIN_RATIO;
  }
  /** What the browser tells about the graphics card. */
  get card(): string {
    const gl = this.renderer.getContext();
    const more = gl.getExtension('WEBGL_debug_renderer_info');
    return graphicsCardName(String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''));
  }
}

const V = new THREE.Vector3(),
  SIZE = new THREE.Vector2(),
  // The two directions of the shadow picture, as the light looks at the city
  ACROSS = new THREE.Vector3(),
  UPWARDS = new THREE.Vector3();
