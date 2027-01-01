import * as THREE from 'three';
import { patch, swap } from '../graphics/shaders';
import type { WorldGround } from '../world/plan';
import { GroundDisc, onTheGround } from './groundDisc';

/** Seconds that it runs, and how far beyond the ring, as a part of it. */
const RUNS = 0.55,
  FAR = 1.9;

/** A wave of light that runs outwards from a ring that is full. */
export class Wave {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly disc = new GroundDisc(1);
  private readonly done = { value: 1 };
  private time = RUNS;

  constructor(private readonly ground: WorldGround) {
    this.mesh = new THREE.Mesh(
      this.disc.shape,
      patch(onTheGround(0xffffff), 'wave', (shader) => {
        shader.uniforms.done = this.done;
        shader.vertexShader = swap(
          swap(shader.vertexShader, '#include <common>', '#include <common>\nattribute vec2 out_;\nvarying vec2 vOut;'),
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvOut = out_;',
        );
        shader.fragmentShader = swap(
          swap(
            shader.fragmentShader,
            '#include <common>',
            '#include <common>\nvarying vec2 vOut;\nuniform float done;',
          ),
          '#include <color_fragment>',
          `#include <color_fragment>
          float r = length(vOut), front = 0.5 + 0.5 * done;
          diffuseColor.a *= (1.0 - done) * smoothstep(front - 0.35, front - 0.02, r) * (1.0 - smoothstep(front - 0.02, front, r));`,
        );
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  start({ x, y, z }: { x: number; y: number; z: number }, radius: number, color: number) {
    const size = radius * FAR;
    this.mesh.position.set(x, y + 0.22, z);
    this.mesh.scale.set(size, 1, size);
    this.disc.lay(x, z, y, this.ground, size);
    this.mesh.material.color.set(color).lerp(WHITE, 0.4);
    this.time = 0;
    this.mesh.visible = true;
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    this.time += dt;
    this.done.value = Math.min(1, this.time / RUNS);
    this.mesh.visible = this.time < RUNS;
  }
}
const WHITE = new THREE.Color(0xffffff);
