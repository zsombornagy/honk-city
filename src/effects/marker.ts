import * as THREE from 'three';
import { canvasTexture } from '../graphics/batch';
import { patch, swap } from '../graphics/shaders';
import type { WorldGround } from '../world/plan';
import { GroundDisc, onTheGround } from './groundDisc';

export const MARKER_RADIUS = 4.6;

/** A little picture that can float over something, or lie on the road. */
export const emojiPicture = (emoji: string) => {
  const t = canvasTexture(256, 256, (c) => {
    c.font = '192px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(emoji, 128, 140);
  });
  t.anisotropy = 8;
  return t;
};

/**
 * The beam hangs in the sky and does not touch the road: it is there to be seen from far away, over houses and trees. Whoever is
 * near sees only the ring.
 */
export const BEAM = { from: 17, to: 78 };
/** Without a beam a ring marks something that moves, and then its picture floats right above the roof. Otherwise it is painted on the ground. */
const OVER_THE_ROOF = 4.3;
/** The picture in the ring, as a part of it: half as wide, and longer than wide like everything that is painted on a road, because one sees it from the side. */
const PAINTED = { wide: 0.5, long: 0.72 };
/** The picture turns to whoever comes, and stays as it is when they are nearer than so many metres. */
const TURNS_FROM = 12;

/** Soft at both sides, and fading into the sky at both ends. */
const lightFade = () =>
  canvasTexture(32, 64, (c) => {
    const across = c.createLinearGradient(0, 0, 32, 0);
    for (const [at, light] of [
      [0, 0],
      [0.3, 0.22],
      [0.44, 0.95],
      [0.56, 0.95],
      [0.7, 0.22],
      [1, 0],
    ])
      across.addColorStop(at, `rgba(255,255,255,${light})`);
    c.fillStyle = across;
    c.fillRect(0, 0, 32, 64);
    const up = c.createLinearGradient(0, 0, 0, 64);
    up.addColorStop(0, 'rgba(0,0,0,0)');
    up.addColorStop(0.6, 'rgba(0,0,0,.85)');
    up.addColorStop(0.82, 'rgba(0,0,0,1)');
    up.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = up;
    c.fillRect(0, 0, 32, 64);
  });

/** A glowing ring on the road with a picture painted in it, and high above it a thin beam of light: "stop here". */
export class Marker {
  readonly group = new THREE.Group();
  /** The light that the ring throws on the road at night. */
  readonly glow: readonly [number, number, number];
  readonly color: number;
  private readonly disc = new GroundDisc(MARKER_RADIUS);
  /** What the shader of the ring wants to know. */
  private readonly look = {
    fill: { value: 0 },
    beat: { value: 0 },
    facing: { value: new THREE.Vector2(0, 1) },
    picture: { value: null as THREE.Texture | null },
    painted: { value: 1 },
  };
  private icon: THREE.Sprite;
  private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(emoji: string, color: number) {
    const { r, g, b } = new THREE.Color(color);
    this.glow = [r * 2.6, g * 2.6, b * 2.6];
    this.color = color;
    this.ring = new THREE.Mesh(
      this.disc.shape,
      patch(onTheGround(color), 'ring', (shader) => {
        Object.assign(shader.uniforms, this.look);
        shader.vertexShader = swap(
          swap(shader.vertexShader, '#include <common>', '#include <common>\nattribute vec2 out_;\nvarying vec2 vOut;'),
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvOut = out_;',
        );
        shader.fragmentShader = swap(
          swap(
            shader.fragmentShader,
            '#include <common>',
            '#include <common>\nvarying vec2 vOut;\nuniform float fill;\nuniform float beat;\nuniform vec2 facing;\nuniform sampler2D picture;\nuniform float painted;',
          ),
          '#include <color_fragment>',
          `#include <color_fragment>
          float r = length(vOut), soft = fwidth(r) + 0.004;
          // A glow, the ring itself, and what is full already
          float light = mix(0.05, 0.3, smoothstep(0.0, 0.86, r));
          light = mix(light, 0.95, smoothstep(0.86 - soft, 0.86, r));
          float full = fill * 0.87, inside = (1.0 - smoothstep(full - soft, full, r)) * step(0.001, fill);
          light = max(light, inside * 0.62);
          light = max(light, step(0.001, fill) * (1.0 - smoothstep(0.02, 0.02 + soft, abs(r - full))));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), inside * 0.18 + beat * smoothstep(0.86, 0.93, r) * 0.35);
          // The picture lies on top, with its lower side to whoever comes
          vec2 p = vec2(vOut.x * facing.y - vOut.y * facing.x, -dot(vOut, facing)) / vec2(${PAINTED.wide.toFixed(2)}, ${PAINTED.long.toFixed(2)});
          vec4 paint = texture2D(picture, p * 0.5 + 0.5) * painted * step(max(abs(p.x), abs(p.y)), 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, paint.rgb * mix(0.65, 1.0, airDaylight), paint.a);
          diffuseColor.a = max(light, paint.a);
          diffuseColor.a *= 1.0 - smoothstep(1.0 - soft, 1.0, r);`,
        );
      }),
    );
    this.ring.position.y = 0.2;
    this.beam = new THREE.Mesh(
      new THREE.PlaneGeometry(2, BEAM.to - BEAM.from).translate(0, (BEAM.from + BEAM.to) / 2, 0),
      patch(
        new THREE.MeshBasicMaterial({
          color,
          map: lightFade(),
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
        'beam',
        (shader) => {
          shader.vertexShader = swap(
            swap(shader.vertexShader, '#include <common>', '#include <common>\nvarying float vAway;'),
            '#include <project_vertex>',
            // Turned to the camera, and far away not thinner than a line on the screen
            `#include <project_vertex>
            mvPosition = modelViewMatrix * vec4(0.0, transformed.y, 0.0, 1.0);
            vAway = length(mvPosition.xyz);
            mvPosition.x += position.x * max(0.55, vAway * 0.005);
            gl_Position = projectionMatrix * mvPosition;`,
          );
          // Clear close to the camera, so that nobody looks through coloured fog, and not glaring at night
          shader.fragmentShader = swap(
            swap(shader.fragmentShader, '#include <common>', '#include <common>\nvarying float vAway;'),
            '#include <color_fragment>',
            `#include <color_fragment>
            diffuseColor.a *= smoothstep(4.0, 17.0, vAway);
            diffuseColor.rgb *= mix(0.6, 1.0, airDaylight);`,
          );
        },
      ),
    );
    this.look.picture.value = emojiPicture(emoji);
    this.icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.look.picture.value, transparent: true }));
    this.icon.scale.setScalar(1.9);
    this.icon.position.y = OVER_THE_ROOF;
    this.icon.visible = false;
    this.group.add(this.ring, this.beam, this.icon);
  }
  private pictures = new Map<string, THREE.Texture>();
  private shown = '';
  /** The size it had when it was laid on the ground, 0 before that. */
  private laid = 0;
  /** Another picture, for another kind of stop. */
  show(emoji: string, size = 1, beam = true) {
    this.beam.visible = beam;
    this.icon.visible = !beam;
    this.look.painted.value = beam ? 1 : 0;
    this.group.scale.set(size, 1, size);
    if (emoji === this.shown) return;
    this.shown = emoji;
    if (!this.pictures.has(emoji)) this.pictures.set(emoji, emojiPicture(emoji));
    this.icon.material.map = this.look.picture.value = this.pictures.get(emoji)!;
  }
  /** Lays the ring on the ground at this place: `y` is its height there, to find a bridge or a tunnel. */
  set(x: number, z: number, y: number, ground: WorldGround) {
    const { position, scale } = this.group;
    if (this.laid && position.x === x && position.z === z && position.y === y && this.laid === scale.x) return this;
    this.laid = scale.x;
    position.set(x, y, z);
    this.disc.lay(x, z, y, ground, scale.x);
    return this;
  }
  /** How high the picture floats over the ring; 0 when it is painted on the ground. */
  get height() {
    return this.icon.visible ? this.icon.position.y : 0;
  }
  /** For the tests: how full it looks. */
  get filled() {
    return this.look.fill.value;
  }
  /** `fill` is how long the car has been inside, 0..1, and `eye` where somebody looks from. */
  update(time: number, fill: number, eye: { x: number; z: number }) {
    const { look, group, icon } = this,
      dx = eye.x - group.position.x,
      dz = eye.z - group.position.z,
      far = Math.hypot(dx, dz);
    icon.position.y = OVER_THE_ROOF + Math.sin(time * 2.5) * 0.25;
    look.fill.value = fill;
    look.beat.value = 0.5 + 0.5 * Math.sin(time * 4);
    if (far > TURNS_FROM) look.facing.value.set(dx / far, dz / far);
  }
}
