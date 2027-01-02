import * as THREE from 'three';
import { makeRng } from '../../core/math';
import { EVERYWHERE } from '../../graphics/shaders';

const COUNT = 1100;
/** The box around the camera in which it rains, in metres. Further away the haze does the rest. */
const WIDE = 34,
  TALL = 16;
/** Metres a second down, and along with the wind. */
const FALLS = 17,
  WIND = 2.6;
/** Length and width of a drop, as it looks when it falls so fast. */
const LONG = 0.62,
  THIN = 0.011;

/** Rain: streaks around the camera, all moved by the graphics card in a single draw call. They never come closer than a windscreen. */
export class Rain {
  readonly mesh: THREE.Mesh;
  private readonly way = { value: 0 };
  private readonly amount = { value: 0 };
  private readonly light = { value: 1 };

  constructor() {
    const rng = makeRng(77),
      g = new THREE.InstancedBufferGeometry(),
      spots = new Float32Array(COUNT * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < COUNT; i++) spots.set([rng() * WIDE, rng() * TALL, rng() * WIDE, i / COUNT], i * 4);
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 4));
    g.instanceCount = COUNT;
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { ...EVERYWHERE, way: this.way, amount: this.amount, light: this.light },
      vertexShader: `
        attribute vec4 spot;
        uniform float way;
        uniform float amount;
        varying float vStrong;
        varying float vAlong;
        float wrap(float v, float size){ return v - size * floor(v / size); }
        void main(){
          float own = fract(spot.w * 91.7), fast = 0.85 + 0.3 * own;
          vec3 fall = normalize(vec3(${WIND.toFixed(1)}, -${FALLS.toFixed(1)}, ${(WIND * 0.4).toFixed(2)}));
          vec3 at = spot.xyz + fall * way * fast, corner = cameraPosition - vec3(${(WIDE / 2).toFixed(1)}, ${(TALL / 2).toFixed(1)}, ${(WIDE / 2).toFixed(1)});
          at = corner + vec3(wrap(at.x - corner.x, ${WIDE.toFixed(1)}), wrap(at.y - corner.y, ${TALL.toFixed(1)}), wrap(at.z - corner.z, ${WIDE.toFixed(1)}));
          vec3 look = cameraPosition - at;
          float away = length(look);
          vec3 side = normalize(cross(fall, look)) * ${THIN.toFixed(3)} * (1.0 + away * 0.13);
          // Not into the face, and softly gone at the edge of the box
          vStrong = step(spot.w, amount) * smoothstep(1.9, 3.4, away) * smoothstep(${(WIDE / 2).toFixed(1)}, ${(WIDE / 2 - 6).toFixed(1)}, away) * (0.5 + 0.5 * own);
          vAlong = position.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(at + side * position.x - fall * position.y * ${LONG.toFixed(2)}, 1.0);
          if (vStrong <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `
        uniform float light;
        varying float vStrong;
        varying float vAlong;
        void main(){ gl_FragColor = vec4(vec3(0.72, 0.8, 0.9) * light, vStrong * 0.3 * sin(vAlong * 3.14159)); }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 101;
    this.mesh.visible = false;
  }

  /** `day`: how bright it is outside. */
  update(dt: number, rain: number, day: number) {
    this.amount.value = rain;
    this.light.value = 0.18 + 0.82 * day;
    // Starts again after an hour, or the numbers get too big for the graphics card.
    this.way.value = (this.way.value + Math.hypot(FALLS, WIND) * dt) % (TALL * 4096);
    this.mesh.visible = rain > 0.01;
  }
}
