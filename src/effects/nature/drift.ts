import * as THREE from 'three';
import { makeRng } from '../../core/math';
import { patch, swap } from '../../graphics/shaders';

const COUNT = 230;
/** The box around the camera in which things drift, in metres. What leaves it on one side comes in on the other. */
const WIDE = 56,
  TALL = 15;

/** What is in the air at one place. */
export interface Drift {
  /** Part of all pieces that are there, 0 to 1. */
  amount: number;
  /** Metres a second down, and along with the wind. */
  fall: number;
  wind: number;
  /** Colours of the pieces; each has a mixture of its own. */
  colors: readonly [number, number];
  size: number;
}
export const DRIFTS = {
  leaves: { amount: 0.6, fall: 0.75, wind: 1.6, colors: [0x5f8a2c, 0xd9a02e], size: 1 },
  forest: { amount: 1, fall: 0.65, wind: 0.9, colors: [0x55752c, 0xa8622a], size: 1.05 },
  town: { amount: 0.28, fall: 0.8, wind: 1.9, colors: [0x7d9a3c, 0xd08a2e], size: 0.95 },
  seeds: { amount: 0.4, fall: 0.12, wind: 1.1, colors: [0xfff6df, 0xffffff], size: 0.42 },
  sand: { amount: 0.75, fall: 0.1, wind: 7, colors: [0xe0b070, 0xc98f55], size: 0.3 },
  snow: { amount: 1, fall: 1.5, wind: 1.4, colors: [0xffffff, 0xe6f0ff], size: 0.55 },
  nothing: { amount: 0, fall: 0.5, wind: 1.5, colors: [0xffffff, 0xffffff], size: 0.5 },
} as const satisfies Record<string, Drift>;

/** Leaves, seeds, sand or snowflakes in the wind. The graphics card moves them all, in a single draw call. */
export class DriftingThings {
  readonly mesh: THREE.Mesh;
  private readonly eye = { value: new THREE.Vector3() };
  private readonly floor = { value: 0 };
  /** How far they were carried along the wind and down. Added up, so that a change of the wind does not throw them about. */
  private readonly way = { value: new THREE.Vector2() };
  private readonly clock = { value: 0 };
  private readonly amount = { value: 0 };
  private readonly size = { value: 1 };
  private readonly colors = [{ value: new THREE.Color() }, { value: new THREE.Color() }];
  private readonly goal = new THREE.Color();
  private now: Drift = DRIFTS.nothing;

  constructor() {
    const rng = makeRng(41),
      g = new THREE.InstancedBufferGeometry(),
      spots = new Float32Array(COUNT * 4);
    // A leaf: pointed at both ends, with a fold in the middle
    const leaf = [
      0, 0, -0.12, 0.045, 0.02, -0.05, 0.05, 0.022, 0.02, 0, 0, 0.13, -0.05, 0.022, 0.02, -0.045, 0.02, -0.05,
    ];
    g.setAttribute('position', new THREE.Float32BufferAttribute(leaf, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3));
    g.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4]);
    for (let i = 0; i < COUNT; i++) spots.set([rng() * WIDE, rng() * TALL, rng() * WIDE, i / COUNT], i * 4);
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 4));
    g.instanceCount = COUNT;
    const material = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'drift', (shader) => {
      Object.assign(shader.uniforms, {
        eye: this.eye,
        floorBelow: this.floor,
        way: this.way,
        clock: this.clock,
        amount: this.amount,
        size: this.size,
        colorA: this.colors[0],
        colorB: this.colors[1],
      });
      shader.vertexShader = swap(
        swap(
          shader.vertexShader,
          '#include <common>',
          `#include <common>
          uniform vec3 eye;
          uniform float floorBelow;
          uniform vec2 way;
          uniform float clock;
          uniform float amount;
          uniform float size;
          uniform vec3 colorA;
          uniform vec3 colorB;
          attribute vec4 spot;
          varying vec3 vLeaf;
          mat2 turned(float a){ return mat2(cos(a), sin(a), -sin(a), cos(a)); }`,
        ),
        '#include <begin_vertex>',
        `float own = fract(spot.w * 97.31), t = clock * (0.7 + own);
        vec3 at = spot.xyz;
        at.xz += way.x * (0.7 + 0.6 * own) * vec2(0.92, 0.4) + vec2(sin(t * 1.3 + own * 40.0), cos(t * 1.1 + own * 70.0)) * 0.7;
        at.y -= way.y * (0.7 + 0.6 * own);
        vec2 corner = eye.xz - ${(WIDE / 2).toFixed(1)};
        at.xz = corner + mod(at.xz - corner, ${WIDE.toFixed(1)});
        at.y = floorBelow + mod(at.y, ${TALL.toFixed(1)});
        float away = distance(at, eye);
        // Not into the face of the driver, and gone before the edge of the box
        float big = size * (0.7 + 0.7 * own) * step(spot.w, amount) * smoothstep(2.6, 5.0, away) * smoothstep(${(WIDE / 2).toFixed(1)}, ${(WIDE / 2 - 8).toFixed(1)}, away);
        // Far ones are never thinner than a dot on the screen.
        big *= 1.0 + away * 0.02;
        vec3 transformed = position * big;
        transformed.yz = turned(t * 2.1 + own * 50.0) * transformed.yz;
        transformed.xz = turned(t * 1.4 + own * 90.0) * transformed.xz;
        transformed += at;
        vLeaf = mix(colorA, colorB, fract(spot.w * 31.7)) * (0.75 + 0.4 * own);`,
      );
      shader.fragmentShader = swap(
        swap(
          swap(shader.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vLeaf;'),
          '#include <color_fragment>',
          'diffuseColor.rgb = vLeaf;',
        ),
        // The sun shines through a leaf: its lower side is not black.
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
      );
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      this.eye.value.setFromMatrixPosition(camera.matrixWorld);
    };
  }

  /** `floor` is the ground below the camera. */
  update(dt: number, time: number, kind: keyof typeof DRIFTS, floor: number) {
    const to = DRIFTS[kind],
      { amount, size, colors } = this;
    // The old ones disappear first, and then the new ones come.
    if (this.now !== to && amount.value < 0.02) {
      this.now = to;
      size.value = to.size;
      for (const [i, c] of colors.entries()) c.value.copy(this.goal.set(to.colors[i]));
    }
    const { now } = this,
      want = now === to ? to.amount : 0;
    amount.value += (want - amount.value) * Math.min(1, dt * (now === to ? 0.8 : 3));
    if (now !== to && amount.value < 0.03) amount.value = 0;
    this.way.value.x += now.wind * dt * (1 + 0.4 * Math.sin(time * 0.37));
    this.way.value.y += now.fall * dt;
    this.clock.value = time;
    this.floor.value +=
      (floor - this.floor.value) * (Math.abs(floor - this.floor.value) > 12 ? 1 : Math.min(1, dt * 3));
    this.mesh.visible = amount.value > 0;
  }
}
