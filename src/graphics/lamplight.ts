import * as THREE from 'three';
import { clamp } from '../core/math';
import { EVERYWHERE, swap } from './shaders';

/** A lamp that lights what is around it. */
export interface Lamp {
  x: number;
  /** Height; what is higher up stays dark, because lamps have a lid. */
  y: number;
  z: number;
  /** Colour times strength. */
  color: readonly [number, number, number];
  /** Metres until nothing is left of it. */
  reach: number;
  /** Shines only this way, like the two lamps of a car. */
  yaw?: number;
  /** Metres that such a light climbs for each metre ahead: uphill it has to reach what is higher than the lamp. */
  rise?: number;
  /** Height over the ground, where the ground is not at 0. */
  above?: number;
}
/** What one sees of a lamp: a bright spot with a halo. */
export interface Glow {
  x: number;
  y: number;
  z: number;
  color: readonly [number, number, number];
  /** Metres across the halo. */
  size: number;
  /** Only bright from this side. */
  yaw?: number;
}

/**
 * How much of the light of a car falls onto the road ahead when its nose points `above` higher than the road, in radians. All of it as long as the
 * car drives: at the foot of a hill the road only looks as if the nose pointed below it.
 */
export const lightOnRoad = (above: number, flies: boolean) => (flies ? clamp(1.1 - Math.abs(above) * 3.5, 0.12, 1) : 1);

/** Side of the square in which moving lamps throw light, in metres, and how far its middle is ahead of the camera. */
const NEAR = 220,
  NEAR_AHEAD = 50,
  NEAR_PIXELS = 640,
  TOWN_PIXELS = 1024;
const MOST_LAMPS = 700,
  MOST_GLOWS = 900;

const LIGHTS = {
  townLamps: { value: 0 },
  townAwake: { value: 0 },
  lampColors: { value: null as THREE.Texture | null },
  lampPlaces: { value: null as THREE.Texture | null },
  nearColors: { value: null as THREE.Texture | null },
  nearPlaces: { value: null as THREE.Texture | null },
  /** Middle and half the side of each map. */
  townFrame: { value: new THREE.Vector3(0, 0, 1) },
  nearFrame: { value: new THREE.Vector3(0, 0, 1) },
};
Object.assign(EVERYWHERE, LIGHTS);

let done = false;
/** Lets every material that Three.js lights be lit by the lamps of the town as well. */
export function addLamplight() {
  if (done) return;
  done = true;
  const chunk = THREE.ShaderChunk;
  // `airDaylight`, `townLamps` and `townAwake` are there for everybody.
  chunk.common += '\nuniform float airDaylight;\nuniform float townLamps;\nuniform float townAwake;\n';
  chunk.lights_pars_begin += `
  uniform sampler2D lampColors;
  uniform sampler2D lampPlaces;
  uniform sampler2D nearColors;
  uniform sampler2D nearPlaces;
  uniform vec3 townFrame;
  uniform vec3 nearFrame;
  /** What the lamps have given to this place: the dark of a tunnel must not take it away again. */
  vec3 lampShine = vec3(0.0), lampGloss = vec3(0.0);
  /** The light that arrives at a place in the city, and the way to where it comes from. */
  vec3 lampsAt(sampler2D colors, sampler2D places, vec3 frame, vec3 spot, out vec3 way){
    way = vec3(0.0, 1.0, 0.0);
    vec2 at = (spot.xz - frame.xy) / frame.z * 0.5 + 0.5;
    if (min(at.x, at.y) < 0.0 || max(at.x, at.y) > 1.0) return vec3(0.0);
    vec4 light = textureLod(colors, at, 0.0);
    if (light.a < 0.0005) return vec3(0.0);
    vec3 to = textureLod(places, at, 0.0).xyz / light.a;
    to.y -= spot.y;
    way = normalize(vec3(to.x, max(to.y, 0.15), to.z));
    return light.rgb * smoothstep(-1.1, 0.7, to.y);
  }`;
  chunk.lights_fragment_maps = `
  #if defined( RE_IndirectDiffuse )
    if (townLamps > 0.0 || tunnelNear > 0.0) {
      vec3 lampSpot = ((vec4(geometryPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz, lampWay;
      // By day only the cars have light, and one only sees it in the dark of a tunnel.
      bool byDay = townLamps <= 0.0;
      float share = byDay ? inTunnel(lampSpot).x * 1.6 : 1.0;
      vec3 shineBefore = reflectedLight.directDiffuse, glossBefore = reflectedLight.directSpecular;
      IncidentLight lampRay;
      lampRay.visible = true;
      for (int i = byDay ? 1 : 0; i < 2 && share > 0.0; i++) {
        lampRay.color = i == 0
          ? lampsAt(lampColors, lampPlaces, townFrame, lampSpot, lampWay)
          : lampsAt(nearColors, nearPlaces, nearFrame, lampSpot, lampWay);
        lampRay.color *= share;
        if (lampRay.color.r + lampRay.color.b <= 0.0) continue;
        // A part of it comes back from the street and the walls.
        irradiance += lampRay.color * 0.28;
        lampRay.color *= 0.8;
        lampRay.direction = normalize((viewMatrix * vec4(lampWay, 0.0)).xyz);
        RE_Direct(lampRay, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      }
      lampShine = reflectedLight.directDiffuse - shineBefore;
      lampGloss = reflectedLight.directSpecular - glossBefore;
    }
  #endif
  ${chunk.lights_fragment_maps}`;
}
/** Something white that Three.js does not light: at night it must not shine by itself. */
export function dimAtNight(shader: { fragmentShader: string }) {
  shader.fragmentShader = swap(
    shader.fragmentShader,
    '#include <color_fragment>',
    '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.2 + 0.2 * townLamps, 1.0, airDaylight);',
  );
}

/**
 * A map of the light on the ground, seen from above. All lamps are painted into it, one over the other, and every
 * surface looks up what arrives at its place. So hundreds of lamps cost no more than one.
 */
class LampMap {
  readonly target: THREE.WebGLRenderTarget;
  readonly frame = new THREE.Vector3();
  private readonly places = new THREE.InstancedBufferAttribute(new Float32Array(MOST_LAMPS * 4), 4);
  private readonly colors = new THREE.InstancedBufferAttribute(new Float32Array(MOST_LAMPS * 3), 3);
  /** The direction, the height over the ground, and how it climbs. */
  private readonly ways = new THREE.InstancedBufferAttribute(new Float32Array(MOST_LAMPS * 4), 4);
  private readonly quads = new THREE.InstancedBufferGeometry();
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera();

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly pixels: number,
    /** Where the light begins to fade towards the rim of the map: 1 is the rim itself. */
    fadeFrom: number,
  ) {
    this.target = new THREE.WebGLRenderTarget(pixels, pixels, {
      count: 2,
      type: THREE.HalfFloatType,
      depthBuffer: false,
    });
    const quad = new THREE.PlaneGeometry(2, 2);
    this.quads.index = quad.index;
    this.quads.setAttribute('position', quad.attributes.position);
    this.quads.setAttribute('place', this.places);
    this.quads.setAttribute('light', this.colors);
    this.quads.setAttribute('way', this.ways);
    const mesh = new THREE.Mesh(
      this.quads,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneFactor,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { frame: { value: this.frame }, fadeFrom: { value: fadeFrom } },
        vertexShader: `
        in vec4 place; in vec3 light; in vec4 way;
        uniform vec3 frame;
        out float above; out vec2 off; out vec2 inMap; out vec3 lit; out vec2 ahead; out float high; out float reach; out float rise;
        void main(){
          off = position.xy * place.w;
          lit = light; ahead = way.xy; above = way.z; high = place.y; reach = place.w; rise = way.w;
          inMap = (place.xz + off - frame.xy) / frame.z;
          gl_Position = vec4(inMap, 0.0, 1.0);
        }`,
        fragmentShader: `
        in float above; in vec2 off; in vec2 inMap; in vec3 lit; in vec2 ahead; in float high; in float reach; in float rise;
        uniform float fadeFrom;
        layout(location = 0) out vec4 color;
        layout(location = 1) out vec4 there;
        void main(){
          float d = length(off), rim = max(0.0, 1.0 - d * d / (reach * reach)), power, top = high;
          if (dot(ahead, ahead) > 0.0) {
            float along = dot(off, ahead), side = dot(off, vec2(ahead.y, -ahead.x)) / (0.9 + max(along, 0.0) * 0.3);
            top += max(along, 0.0) * rise;
            power = exp(-side * side * 1.3) * smoothstep(0.0, 6.0, along) * rim * rim / (1.0 + along * 0.05);
          } else power = rim * rim / (1.0 + d * d / (above * above + 1.0));
          if (fadeFrom < 1.0) power *= 1.0 - smoothstep(fadeFrom, 1.0, max(abs(inMap.x), abs(inMap.y)));
          color.rgb = lit * power;
          color.a = dot(color.rgb, vec3(0.34));
          there = vec4(vec3(-off.x, top, -off.y) * color.a, 1.0);
        }`,
      }),
    );
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  /** Paints the square of `side` metres around a point. */
  draw(lamps: readonly Lamp[], x: number, z: number, side: number) {
    const n = Math.min(lamps.length, MOST_LAMPS),
      { places, colors, ways, renderer } = this;
    for (let i = 0; i < n; i++) {
      const l = lamps[i];
      places.setXYZW(i, l.x, l.y, l.z, l.reach);
      colors.setXYZ(i, ...l.color);
      const above = l.above ?? l.y;
      if (l.yaw === undefined) ways.setXYZW(i, 0, 0, above, 0);
      else ways.setXYZW(i, Math.sin(l.yaw), Math.cos(l.yaw), above, l.rise ?? 0);
    }
    places.needsUpdate = colors.needsUpdate = ways.needsUpdate = true;
    this.quads.instanceCount = n;
    // In whole pixels, otherwise the light shivers while the car drives.
    const step = side / this.pixels;
    this.frame.set(Math.round(x / step) * step, Math.round(z / step) * step, side / 2);
    const before = renderer.getRenderTarget(),
      alpha = renderer.getClearAlpha();
    renderer.getClearColor(BEFORE);
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
    renderer.setClearColor(BEFORE, alpha);
  }
}
const BEFORE = new THREE.Color(),
  AHEAD = new THREE.Vector3();

/** The lamps of the town at night: the light they throw, and how they look themselves. */
export class Lamplight {
  readonly glows: THREE.Points;
  /** How bright the spots are. By day they are only there in a tunnel. */
  private readonly glowing = { value: 0 };
  /** What every spot is multiplied with. Whoever should not go along with the hour divides by it. */
  get brightness() {
    return this.glowing.value || 1;
  }
  private readonly town: LampMap;
  private readonly near: LampMap;
  private readonly spots = new THREE.BufferAttribute(new Float32Array(MOST_GLOWS * 4), 4);
  private readonly colors = new THREE.BufferAttribute(new Float32Array(MOST_GLOWS * 3), 3);
  private readonly ways = new THREE.BufferAttribute(new Float32Array(MOST_GLOWS * 2), 2);

  constructor(renderer: THREE.WebGLRenderer) {
    this.town = new LampMap(renderer, TOWN_PIXELS, 1);
    this.near = new LampMap(renderer, NEAR_PIXELS, 0.8);
    [LIGHTS.lampColors.value, LIGHTS.lampPlaces.value] = this.town.target.textures;
    [LIGHTS.nearColors.value, LIGHTS.nearPlaces.value] = this.near.target.textures;
    LIGHTS.townFrame.value = this.town.frame;
    LIGHTS.nearFrame.value = this.near.frame;
    this.town.draw([], 0, 0, 1);
    this.near.draw([], 0, 0, 1);

    const g = new THREE.BufferGeometry(),
      height = { value: 720 };
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST_GLOWS * 3), 3));
    g.setAttribute('spot', this.spots);
    g.setAttribute('light', this.colors);
    g.setAttribute('way', this.ways);
    this.glows = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          height, // Not `townLamps`: that name belongs to all materials, and by day it is 0.
          glowing: this.glowing,
        },
        vertexShader: `
        attribute vec4 spot; attribute vec3 light; attribute vec2 way;
        uniform float height; uniform float glowing;
        varying vec3 lit;
        void main(){
          vec3 toEye = cameraPosition - spot.xyz;
          float away = length(toEye);
          toEye /= away;
          float seen = dot(way, way) > 0.0 ? smoothstep(-0.05, 0.75, dot(toEye, vec3(way.x, 0.0, way.y))) : 1.0;
          lit = light * seen * glowing * exp(-away * 0.0022);
          // A little towards the eye, so that the lamp itself does not cut the halo in half
          vec4 place = viewMatrix * vec4(spot.xyz + toEye * min(0.45, away * 0.3), 1.0);
          gl_Position = projectionMatrix * place;
          gl_PointSize = seen * glowing <= 0.0 ? 0.0 : clamp(spot.w * projectionMatrix[1][1] * height * 0.5 / -place.z, 2.0, 420.0);
        }`,
        fragmentShader: `
        varying vec3 lit;
        void main(){
          float r = length(gl_PointCoord * 2.0 - 1.0);
          if (r > 1.0) discard;
          float rim = 1.0 - r;
          gl_FragColor = vec4(lit * (exp(-r * r * 130.0) * 5.0 + exp(-r * r * 14.0) * 0.34 + rim * rim * 0.09), 1.0);
        }`,
      }),
    );
    this.glows.frustumCulled = false;
    this.glows.visible = false;
    this.glows.renderOrder = 5;
    this.glows.onBeforeRender = (r) => {
      height.value = r.getRenderTarget()?.height ?? r.domElement.height;
    };
  }

  /** `on` is how much of their light the lamps give, `awake` the part of the homes with light. `inTunnel` when cars have light by day. */
  set(on: number, awake: number, inTunnel = false) {
    LIGHTS.townLamps.value = on;
    LIGHTS.townAwake.value = awake;
    this.glowing.value = on || (inTunnel ? 1 : 0);
    this.glows.visible = this.glowing.value > 0;
  }
  /** Lamps that stand still. Only needed when one of them changes. */
  drawTown(lamps: readonly Lamp[], x: number, z: number, side: number) {
    this.town.draw(lamps, x, z, side);
  }
  /** Lamps that move, in every frame, around what the camera looks at. */
  drawNear(lamps: readonly Lamp[], camera: THREE.Camera) {
    const { position } = camera,
      ahead = camera.getWorldDirection(AHEAD);
    this.near.draw(lamps, position.x + ahead.x * NEAR_AHEAD, position.z + ahead.z * NEAR_AHEAD, NEAR);
  }
  showGlows(glows: readonly Glow[]) {
    const n = Math.min(glows.length, MOST_GLOWS);
    for (let i = 0; i < n; i++) {
      const g = glows[i];
      this.spots.setXYZW(i, g.x, g.y, g.z, g.size);
      this.colors.setXYZ(i, ...g.color);
      if (g.yaw === undefined) this.ways.setXY(i, 0, 0);
      else this.ways.setXY(i, Math.sin(g.yaw), Math.cos(g.yaw));
    }
    this.spots.needsUpdate = this.colors.needsUpdate = this.ways.needsUpdate = true;
    this.glows.geometry.setDrawRange(0, n);
  }
}
