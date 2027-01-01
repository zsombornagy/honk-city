import * as THREE from 'three';
import { makeRng } from '../core/math';
import { noiseTexture, patch, swap } from '../graphics/shaders';
import {
  BLOCK_HALF,
  BLOCK_KINDS,
  CITY_HALF,
  directionOf,
  type Gardens,
  ISLAND_HALF,
  KERB,
  LAWN_HALF,
  type Layout,
  land,
  meadowLine,
  type Point,
  pondLine,
  ROAD_HALF,
  waterWays,
} from './plan';

/** Side of the square of grass that travels with the camera, and how many tufts stand in it. */
const FIELD = 64,
  TUFTS = 15000,
  BLADES = 5,
  /** So many blades of a tuft may carry a flower, and how far its petals reach. */
  HEADS = 3,
  PETALS = 0.062;
const MAP = 1280,
  SPAN = (ISLAND_HALF + 70) * 2;
/** For the constructor: the map of the city stands still. */
export const CITY_LAWNS = { span: SPAN, middle: { value: new THREE.Vector2() }, wild: false };

/** Seen from above: red is where grass grows, green is the lawns, which lie higher than the meadow. */
export function grassMap(layout: Layout, { paths }: Gardens) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = MAP;
  const c = canvas.getContext('2d')!,
    k = MAP / SPAN;
  c.setTransform(k, 0, 0, k, MAP / 2, MAP / 2);
  const rect = (color: string, x: number, z: number, w: number, d: number) => {
    c.fillStyle = color;
    c.fillRect(x - w / 2, z - d / 2, w, d);
  };
  const disc = (color: string, x: number, z: number, r: number) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, z, r, 0, 7);
    c.fill();
  };
  rect('#000', 0, 0, SPAN, SPAN);
  c.fillStyle = '#f00';
  const line = (points: Point[]) => {
    c.beginPath();
    for (const p of points) c.lineTo(p.x, p.z);
    c.fill();
  };
  line(meadowLine());
  rect('#000', 0, 0, (CITY_HALF + ROAD_HALF) * 2 + 0.8, (CITY_HALF + ROAD_HALF) * 2 + 0.8);
  for (const b of layout.blocks) {
    if (!BLOCK_KINDS[b.kind].green) continue;
    rect('#ff0', b.x, b.z, LAWN_HALF * 2 - 0.6, LAWN_HALF * 2 - 0.6);
    if (b.kind === 'park') {
      rect('#000', b.x, b.z, 4, BLOCK_HALF * 2);
      rect('#000', b.x, b.z, BLOCK_HALF * 2, 4);
      disc('#000', b.x, b.z, 8.4);
    }
    if (b.kind === 'lake') {
      c.fillStyle = '#000';
      line(pondLine(2).map((p) => ({ x: p.x + b.x, z: p.z + b.z })));
    }
  }
  for (const b of layout.buildings) {
    const turned = directionOf(b.facing)[0] !== 0;
    rect('#000', b.x, b.z, (turned ? b.d : b.w) + 0.7, (turned ? b.w : b.d) + 0.7);
    // The steps in front of the door
    const [dx, dz] = directionOf(b.facing);
    rect('#000', b.x + dx * (b.d / 2 + 1), b.z + dz * (b.d / 2 + 1), dx ? 2.4 : 5, dx ? 5 : 2.4);
  }
  // The ways to the bridges
  for (const road of land.roads.roads)
    if (road.from.startsWith('city'))
      for (const p of road.points) if (p.s < 60) disc('#000', p.x, p.z, road.half + 0.8);
  for (const { path, flat } of waterWays())
    if (flat !== undefined) {
      const { from, to, wide } = path;
      for (let t = 0; t <= 1; t += 0.01)
        disc('#000', from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, wide / 2 + 0.3);
    }
  for (const p of paths) rect('#000', p.x, p.z, p.w + 0.6, p.d + 0.6);
  for (const r of layout.ramps) rect('#000', r.x, r.z, r.facing % 2 ? r.l : r.w, r.facing % 2 ? r.w : r.l);
  const t = new THREE.CanvasTexture(canvas);
  t.flipY = false;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = THREE.NearestFilter;
  return t;
}

/** One wind for all fields. */
const clock = { value: 0 };
export const moveGrass = (time: number) => {
  clock.value = time;
};

/**
 * Blades of grass, but only around the camera: one square of tufts that is laid out again and again like a
 * carpet, and a map that says where grass grows. The graphics card does all of it, in a single draw call.
 */
export class GrassField {
  readonly mesh: THREE.Mesh;
  /** Every camera has its own square, also the mirror in the car. */
  private readonly eye = { value: new THREE.Vector3() };

  /**
   * `lawns` is a map of where grass grows: a square of `span` metres around `middle`, which may move. Red is how much
   * grows, green is where it is cut short. A `wild` map has the height of the ground in green instead.
   */
  constructor(
    lawns: THREE.Texture,
    private readonly map: { span: number; middle: { value: THREE.Vector2 }; wild: boolean },
  ) {
    const rng = makeRng(5),
      g = new THREE.InstancedBufferGeometry(),
      pos: number[] = [],
      tip: number[] = [],
      petal: number[] = [];
    for (let i = 0; i < BLADES; i++) {
      const a = (i / BLADES) * 6.28 + rng(),
        r = 0.05 + rng() * 0.13,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        turn = rng() * 6.28,
        w = 0.016 + rng() * 0.008,
        h = 0.6 + rng() * 0.4,
        lean = 0.07 + rng() * 0.12;
      pos.push(x - Math.cos(turn) * w, 0, z - Math.sin(turn) * w);
      pos.push(x + Math.cos(turn) * w, 0, z + Math.sin(turn) * w);
      pos.push(x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
      tip.push(0, 0, 1);
      petal.push(0, 0, 0);
      if (i >= HEADS) continue;
      // A flower at the end of this blade, a bit tilted. Its height is a part of the height of the tuft, like that of the blade.
      const at = (k: number) => {
        const b = turn + (k * Math.PI) / 2;
        return [
          x + Math.cos(a) * lean + Math.cos(b) * PETALS,
          h + Math.cos(b - a) * 0.09,
          z + Math.sin(a) * lean + Math.sin(b) * PETALS,
        ];
      };
      for (const k of [0, 1, 2, 0, 2, 3]) pos.push(...at(k));
      tip.push(1, 1, 1, 1, 1, 1);
      // Which corner it is, 1 to 4: the shader cuts five petals out of the square.
      petal.push(1, 2, 3, 1, 3, 4);
    }
    const spots = new Float32Array(TUFTS * 3);
    for (let i = 0; i < TUFTS; i++) spots.set([rng() * FIELD, rng() * FIELD, rng()], i * 3);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(tip.length).fill([0, 1, 0]).flat(), 3));
    g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
    g.setAttribute('petal', new THREE.Float32BufferAttribute(petal, 1));
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 3));
    g.instanceCount = TUFTS;

    const material = patch(
      new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }),
      `grass-field-${map.wild}`,
      (shader) => {
        Object.assign(shader.uniforms, {
          eye: this.eye,
          clock,
          noise: { value: noiseTexture() },
          lawns: { value: lawns },
          lawnMiddle: map.middle,
        });
        shader.vertexShader = swap(
          swap(
            shader.vertexShader,
            '#include <common>',
            `#include <common>
          uniform vec3 eye;
          uniform float clock;
          uniform sampler2D lawns;
          uniform vec2 lawnMiddle;
          uniform sampler2D noise;
          attribute float tip;
          attribute float petal;
          attribute vec3 spot;
          varying vec3 blade;
          varying vec3 bloom;`,
          ),
          '#include <begin_vertex>',
          `vec2 corner = eye.xz - ${(FIELD / 2).toFixed(1)};
        vec2 root = corner + mod(spot.xy - corner, ${FIELD.toFixed(1)});
        vec4 lawn = texture2D(lawns, (root - lawnMiddle) / ${map.span.toFixed(1)} + 0.5);
        float cut = ${map.wild ? '0.0' : 'lawn.g'}, ground = ${map.wild ? 'lawn.g' : `mix(0.05, ${(KERB + 0.07).toFixed(3)}, lawn.g)`};
        float away = distance(root, eye.xz);
        vec2 wild = texture2D(noise, root * 0.05).rg;
        float tall = mix(0.24 + 0.2 * wild.x, 0.1 + 0.05 * wild.x, cut) * (0.7 + spot.z * 0.6);
        tall *= smoothstep(${(FIELD / 2 - 1).toFixed(1)}, ${(FIELD / 2 - 13).toFixed(1)}, away) * ${map.wild ? 'smoothstep(0.15, 0.7, lawn.r)' : 'step(0.5, lawn.r)'};
        float turn = spot.z * 40.0;
        vec3 transformed = position;
        transformed.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * transformed.xz * (1.0 + away * 0.03);
        transformed.y *= tall;
        transformed.xz += tip * tall * 0.35 * vec2(sin(clock * 1.7 + root.x * 0.4), cos(clock * 1.3 + root.y * 0.5));
        // Nothing grows here: all corners in one point
        if (tall < 0.01) transformed = vec3(0.0, -99.0, 0.0);
        else transformed += vec3(root.x, ground, root.y);
        float dry = texture2D(noise, root * 0.011).r * 0.6 + texture2D(noise, root * 0.05).g * 0.4;
        float moist = texture2D(noise, root * 0.0031).g;
        blade = mix(vec3(0.09, 0.25, 0.05), vec3(0.36, 0.42, 0.1), smoothstep(0.3, 0.75, dry)) * (0.72 + tip * 0.75) * (0.8 + 0.4 * spot.z);
        blade = mix(blade, blade * vec3(0.68, 0.92, 0.75), smoothstep(0.4, 0.7, moist));
        // Daisies here and there, and whole patches of flowers, each patch in a colour of its own
        float garden = smoothstep(0.58, 0.68, texture2D(noise, root * 0.017).b), hue = texture2D(noise, root * 0.0071).a;
        vec3 petals = hue < 0.42 ? vec3(0.9, 0.16, 0.07) : hue < 0.52 ? vec3(0.98, 0.76, 0.1) : hue < 0.6 ? vec3(0.45, 0.3, 0.85) : vec3(0.95, 0.9, 0.78);
        float blooms = step(mix(0.975, 0.72, garden * (1.0 - cut)), spot.z) * step(0.5, wild.y + garden);
        float corner_ = petal * 1.5708;
        bloom = vec3(cos(corner_), sin(corner_), step(0.5, petal));
        if (petal > 0.5) {
          if (blooms < 0.5) transformed = vec3(0.0, -99.0, 0.0);
          blade = mix(vec3(0.95, 0.9, 0.75), petals, step(0.3, garden)) * (0.85 + 0.4 * fract(spot.z * 57.0));
        }`,
        );
        shader.fragmentShader = swap(
          swap(
            shader.fragmentShader,
            '#include <common>',
            '#include <common>\nvarying vec3 blade;\nvarying vec3 bloom;',
          ),
          '#include <color_fragment>',
          `diffuseColor.rgb = blade;
          if (bloom.z > 0.5) {
            float r = length(bloom.xy);
            if (r > 0.52 + 0.18 * cos(5.0 * atan(bloom.y, bloom.x))) discard;
            // Yellow in the middle
            diffuseColor.rgb = mix(vec3(0.85, 0.55, 0.05), blade, smoothstep(0.16, 0.22, r));
          }`,
        );
        // Both sides of a blade are lit like the ground below it.
        shader.fragmentShader = swap(
          shader.fragmentShader,
          '#include <normal_fragment_begin>',
          'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
        );
      },
    );
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      this.eye.value.setFromMatrixPosition(camera.matrixWorld);
    };
  }

  /** `high` is how far the camera is above the ground. */
  update(time: number, camera: THREE.Vector3, high = camera.y) {
    moveGrass(time);
    const { x, y } = this.map.middle.value,
      reach = (this.map.span + FIELD) / 2;
    // From high above nobody sees blades.
    this.mesh.visible = high < 30 && Math.abs(camera.x - x) < reach && Math.abs(camera.z - y) < reach;
  }
}
