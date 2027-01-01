import * as THREE from 'three';
import { clamp } from '../core/math';
import { patch, swap } from '../graphics/shaders';
import type { WorldGround } from '../world/plan';
import { GroundDisc, onTheGround } from './groundDisc';

/** Metres from the middle of the car to the widest circle, and to the one that has caught it. */
const WIDE = 9,
  TIGHT = 2.5;
/** Police further away than this, in metres, leave no mark. */
const SEEN = 75;
const MOST = 6;

/**
 * How a chase stands, on the road around the car that is chased. A red circle gets tighter: when it touches the car, they have it. And a mark points to every
 * police car, broader and brighter the closer that is. Before, a second bar at the top said the same, and nobody understood it.
 */
export class ChaseRing {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly disc = new GroundDisc(WIDE);
  /** Where the circle is and how strong, and for each police car the direction and how close it is. */
  private readonly circle = { value: new THREE.Vector2(1, 0) };
  private readonly marks = { value: Array.from({ length: MOST }, () => new THREE.Vector3()) };
  private asked = false;

  constructor(private readonly ground: WorldGround) {
    this.mesh = new THREE.Mesh(
      this.disc.shape,
      patch(onTheGround(0xff3b26), 'chase-ring', (shader) => {
        shader.uniforms.circle = this.circle;
        shader.uniforms.marks = this.marks;
        shader.vertexShader = swap(
          swap(shader.vertexShader, '#include <common>', '#include <common>\nattribute vec2 out_;\nvarying vec2 vOut;'),
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvOut = out_;',
        );
        shader.fragmentShader = swap(
          swap(
            shader.fragmentShader,
            '#include <common>',
            `#include <common>\nvarying vec2 vOut;\nuniform vec2 circle;\nuniform vec3 marks[${MOST}];`,
          ),
          '#include <color_fragment>',
          `#include <color_fragment>
          float r = length(vOut), soft = fwidth(r) + 0.004, light = 0.0;
          vec2 way = vOut / max(r, 0.001);
          // A wedge between two circles for each police car
          for (int i = 0; i < ${MOST}; i++) {
            float close = marks[i].z;
            if (close <= 0.0) continue;
            float wide = mix(0.988, 0.86, close), across = dot(way, marks[i].xy);
            light = max(light, smoothstep(wide, wide + 0.012, across) * mix(0.25, 0.8, close)
              * smoothstep(0.6 - soft, 0.6, r) * (1.0 - smoothstep(0.6 + 0.1 * close + 0.04, 0.64 + 0.1 * close + soft, r)));
          }
          // The circle itself, and red outside of it as if it was closing in
          float line = 1.0 - smoothstep(0.022, 0.022 + soft, abs(r - circle.x));
          float outside = smoothstep(circle.x, circle.x + soft, r) * (1.0 - smoothstep(circle.x, 1.0, r) * 0.8) * (1.0 - smoothstep(0.96, 1.0, r));
          light = max(light, circle.y * max(line * 0.95, outside * 0.34));
          diffuseColor.a *= light;`,
        );
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
  }
  /** Asked for in every picture of a chase. `caught` is 0..1, and `police` where they are. */
  show(
    car: { x: number; y: number; z: number },
    caught: number,
    police: readonly { x: number; z: number }[],
    time: number,
  ) {
    const { x, z } = car,
      // On the road, also below a car that jumps
      y = this.ground.height(x, z, car.y + 0.5),
      part = clamp(caught, 0, 1);
    this.asked = this.mesh.visible = true;
    this.mesh.position.set(x, y + 0.24, z);
    this.disc.lay(x, z, y, this.ground);
    // It beats faster the tighter it is.
    const beat = part > 0.45 ? 0.8 + 0.2 * Math.sin(time * (8 + part * 14)) : 1;
    this.circle.value.set((WIDE + (TIGHT - WIDE) * part ** 0.8) / WIDE, clamp(part * 7, 0, 1) * beat);
    this.marks.value.forEach((mark, i) => {
      const p = police[i],
        far = p ? Math.hypot(p.x - x, p.z - z) : Infinity;
      if (far > SEEN || far < 0.1) mark.set(0, 0, 0);
      else mark.set((p.x - x) / far, (p.z - z) / far, clamp(1 - (far - 6) / (SEEN - 6), 0.05, 1));
    });
  }
  /** Nobody has asked for it since the last picture: the chase is over. */
  update() {
    if (!this.asked) this.mesh.visible = false;
    this.asked = false;
  }
  /** For the tests: metres from the car to the circle, and how many police cars leave a mark. */
  get state() {
    return {
      visible: this.mesh.visible,
      metres: this.circle.value.x * WIDE,
      strength: this.circle.value.y,
      marks: this.marks.value.filter((m) => m.z > 0).length,
    };
  }
}
