import * as THREE from 'three';
import { clamp } from '../core/math';
import { EVERYWHERE } from '../graphics/shaders';
import type { Seat } from './catalog';
import { dark } from './materials';

/** Seconds for once there and back, in the heaviest rain and in a few drops. */
const FAST = 1.15,
  SLOW = 2.4;
/** How far a wiper turns, in radians from lying flat. */
const TURNS = 1.75,
  LIES = 0.07;

/** Where the wiper is after so many parts of its way there and back, 0 to 1 and again. */
export const wiperAt = (phase: number) => LIES + TURNS * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));

/** The windscreen from inside when it rains: drops that grow, and two wipers that take them away. */
export class WetGlass {
  readonly group = new THREE.Group();
  private readonly wipers: THREE.Object3D[];
  private readonly uniforms = { rain: { value: 0 }, clock: { value: 0 }, phase: { value: 0 } };
  /** Parts of the way there and back. It stops only where the wipers lie. */
  private phase = 0;
  /** How wet the glass is. It dries a little later than the rain stops. */
  private wet = 0;

  constructor({ cowl, cowlY, half, roof, header }: Seat) {
    const high = Math.hypot(roof - cowlY, cowl - header) * 0.98,
      wide = half * 1.9,
      long = Math.min(high * 0.92, wide * 0.5),
      /** Both turn the same way, from the right side of each half. */
      feet = [-wide * 0.47, wide * 0.02];
    this.group.position.set(0, cowlY, cowl - 0.02);
    this.group.rotation.x = -Math.atan2(cowl - header, roof - cowlY);
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(wide, high).translate(0, high / 2, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          ...EVERYWHERE,
          ...this.uniforms,
          feet: { value: new THREE.Vector2(feet[0], feet[1]) },
          reach: { value: long },
        },
        vertexShader:
          'varying vec2 at; void main(){ at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          uniform float rain;
          uniform float clock;
          uniform float phase;
          uniform vec2 feet;
          uniform float reach;
          uniform float airDaylight;
          varying vec2 at;
          float chance(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
          /** Seconds, or nearly, since the wiper was here: 1 where it never comes. */
          float since(vec2 q){
            float best = 1.0;
            for (int i = 0; i < 2; i++) {
              vec2 d = q - vec2(i == 0 ? feet.x : feet.y, 0.0);
              float r = length(d), a = (atan(d.y, d.x) - ${LIES.toFixed(3)}) / ${TURNS.toFixed(3)};
              if (r > reach || r < 0.07 || a < 0.0 || a > 1.0) continue;
              float there = acos(1.0 - 2.0 * a) / 6.28318;
              best = min(best, min(fract(phase - there), fract(phase - 1.0 + there)));
            }
            return best;
          }
          void main(){
            float shade = 0.0, light = 0.0, dry = since(at);
            for (int i = 0; i < 2; i++) {
              float size = i == 0 ? 24.0 : 44.0;
              vec2 cell = floor(at * size), p = fract(at * size) - 0.5;
              float luck = chance(cell + float(i) * 17.0), age = fract(luck * 7.0 + clock * 0.21);
              // New drops have to come first where the wiper was.
              if (luck > rain * 0.75 || luck * 0.9 > dry * 1.5) continue;
              p -= (vec2(chance(cell + 3.1), chance(cell + 8.7)) - 0.5) * 0.5;
              float big = (0.13 + 0.2 * chance(cell + 5.3)) * smoothstep(0.0, 0.12, age) * smoothstep(1.0, 0.85, age), r = length(p) / max(big, 0.001);
              if (r > 1.0) continue;
              // A drop is a small lens: dark above, bright below
              shade = max(shade, smoothstep(1.0, 0.7, r) * 0.5);
              light = max(light, smoothstep(0.1, 0.9, -p.y / big) * smoothstep(1.0, 0.8, r));
            }
            if (shade < 0.01) discard;
            gl_FragColor = vec4(mix(vec3(0.16, 0.2, 0.25), vec3(0.85, 0.92, 1.0), light) * (0.12 + 0.75 * airDaylight), shade * (0.45 + 0.4 * light));
          }`,
      }),
    );
    glass.renderOrder = 102;
    this.wipers = feet.map((x) => {
      const arm = new THREE.Group(),
        blade = new THREE.Mesh(new THREE.BoxGeometry(long, 0.012, 0.01).translate(long / 2, 0, 0.012), dark);
      arm.add(blade);
      arm.position.x = x;
      return arm;
    });
    this.group.add(glass, ...this.wipers);
    this.group.visible = false;
  }

  update(rain: number, time: number, dt: number) {
    this.wet = rain > this.wet ? rain : Math.max(rain, this.wet - dt * 0.25);
    const wipes = this.wet > 0.02,
      { uniforms } = this;
    if (wipes || this.phase) {
      const next = this.phase + dt / (SLOW + (FAST - SLOW) * clamp(this.wet, 0, 1));
      this.phase = next < 1 ? next : wipes ? next % 1 : 0;
    }
    this.group.visible = wipes || this.phase > 0;
    if (!this.group.visible) return;
    uniforms.rain.value = this.wet;
    uniforms.clock.value = time % 1000;
    uniforms.phase.value = this.phase;
    for (const w of this.wipers) w.rotation.z = wiperAt(this.phase);
  }
}
