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
  LAKE_RADIUS,
  LAWN_HALF,
  type Layout,
  land,
  ROAD_HALF,
} from './plan';

/** Side of the square of grass that travels with the camera, and how many tufts stand in it. */
const FIELD = 64,
  TUFTS = 15000,
  BLADES = 5;
const MAP = 1024,
  SPAN = (ISLAND_HALF + 4) * 2;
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
  c.beginPath();
  c.roundRect(-ISLAND_HALF + 13, -ISLAND_HALF + 13, (ISLAND_HALF - 13) * 2, (ISLAND_HALF - 13) * 2, 67);
  c.fill();
  rect('#000', 0, 0, (CITY_HALF + ROAD_HALF) * 2 + 0.8, (CITY_HALF + ROAD_HALF) * 2 + 0.8);
  for (const b of layout.blocks) {
    if (!BLOCK_KINDS[b.kind].green) continue;
    rect('#ff0', b.x, b.z, LAWN_HALF * 2 - 0.6, LAWN_HALF * 2 - 0.6);
    if (b.kind === 'park') {
      rect('#000', b.x, b.z, 4, BLOCK_HALF * 2);
      rect('#000', b.x, b.z, BLOCK_HALF * 2, 4);
      disc('#000', b.x, b.z, 8.4);
    }
    if (b.kind === 'lake') disc('#000', b.x, b.z, LAKE_RADIUS + 2);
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
  for (const p of paths) rect('#000', p.x, p.z, p.w + 0.6, p.d + 0.6);
  for (const r of layout.ramps) rect('#000', r.x, r.z, r.facing % 2 ? r.l : r.w, r.facing % 2 ? r.w : r.l);
  const t = new THREE.CanvasTexture(canvas);
  t.flipY = false;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = THREE.NearestFilter;
  return t;
}

/**
 * Blades of grass, but only around the camera: one square of tufts that is laid out again and again like a
 * carpet, and a map that says where grass grows. The graphics card does all of it, in a single draw call.
 */
export class GrassField {
  readonly mesh: THREE.Mesh;
  /** Every camera has its own square, also the mirror in the car. */
  private readonly eye = { value: new THREE.Vector3() };
  private readonly clock = { value: 0 };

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
      tip: number[] = [];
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
    }
    const spots = new Float32Array(TUFTS * 3);
    for (let i = 0; i < TUFTS; i++) spots.set([rng() * FIELD, rng() * FIELD, rng()], i * 3);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(BLADES * 3).fill([0, 1, 0]).flat(), 3));
    g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 3));
    g.instanceCount = TUFTS;

    const material = patch(
      new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }),
      `grass-field-${map.wild}`,
      (shader) => {
        Object.assign(shader.uniforms, {
          eye: this.eye,
          clock: this.clock,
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
          attribute vec3 spot;
          varying vec3 blade;`,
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
        blade = mix(vec3(0.1, 0.26, 0.05), vec3(0.3, 0.43, 0.1), smoothstep(0.25, 0.75, dry)) * (0.72 + tip * 0.75) * (0.8 + 0.4 * spot.z);
        // A few daisies
        blade = mix(blade, vec3(0.95, 0.9, 0.75), step(0.985, spot.z) * step(0.5, tip) * step(0.5, wild.y));`,
        );
        shader.fragmentShader = swap(
          swap(shader.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 blade;'),
          '#include <color_fragment>',
          'diffuseColor.rgb = blade;',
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
    this.clock.value = time;
    const { x, y } = this.map.middle.value,
      reach = (this.map.span + FIELD) / 2;
    // From high above nobody sees blades.
    this.mesh.visible = high < 30 && Math.abs(camera.x - x) < reach && Math.abs(camera.z - y) < reach;
  }
}
