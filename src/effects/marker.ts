import * as THREE from 'three';
import { canvasTexture } from '../graphics/batch';
import { patch, swap } from '../graphics/shaders';
import type { WorldGround } from '../world/plan';

export const MARKER_RADIUS = 4.6;

/** A little picture that can float over something. */
export const emojiPicture = (emoji: string) =>
  canvasTexture(128, 128, (c) => {
    c.font = '96px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(emoji, 64, 70);
  });

/**
 * The beam hangs in the sky and does not touch the road: it is there to be seen from far away, over houses and trees. Whoever is
 * near sees only the ring.
 */
export const BEAM = { from: 17, to: 78 };
/** The picture floats at the lower end of the beam. Without a beam it marks something that moves, and is right above its roof. */
export const PICTURE = { high: 13.5, low: 4.3 };
/** Directions in which the ring asks how high the ground is. */
const SPOKES = 24;
/** From the middle to the edge: how far, and how strong the light is. A glow, then the ring itself. */
const CIRCLES = [
  [0, 0.05],
  [0.55, 0.1],
  [0.85, 0.34],
  [0.86, 0.95],
  [1, 0.95],
] as const;

/** A flat disc of light. `lay` bends it over the road. */
function disc(): THREE.BufferGeometry {
  const at: number[] = [],
    colors: number[] = [],
    faces: number[] = [];
  CIRCLES.forEach(([out, light], c) => {
    for (let i = 0; i < SPOKES * 2; i++) {
      const a = (i / SPOKES) * Math.PI;
      at.push(Math.sin(a) * out * MARKER_RADIUS, 0, Math.cos(a) * out * MARKER_RADIUS);
      colors.push(1, 1, 1, light);
      if (!c) continue;
      const here = c * SPOKES * 2,
        next = (i + 1) % (SPOKES * 2),
        inside = here - SPOKES * 2;
      faces.push(here + i, here + next, inside + i, here + next, inside + next, inside + i);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(faces);
  return g;
}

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

/** A glowing ring on the road, and high above it a small picture and a thin beam of light: "stop here". */
export class Marker {
  readonly group = new THREE.Group();
  /** The light that the ring throws on the road at night. */
  readonly glow: readonly [number, number, number];
  private icon: THREE.Sprite;
  private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(emoji: string, color: number) {
    const { r, g, b } = new THREE.Color(color);
    this.glow = [r * 2.6, g * 2.6, b * 2.6];
    this.ring = new THREE.Mesh(
      disc(),
      new THREE.MeshBasicMaterial({
        color,
        vertexColors: true,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -8,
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
    const tex = emojiPicture(emoji);
    this.icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    this.icon.scale.setScalar(3.4);
    this.group.add(this.ring, this.beam, this.icon);
  }
  private pictures = new Map<string, THREE.Texture>();
  private shown = '';
  /** The size it had when it was laid on the ground, 0 before that. */
  private laid = 0;
  /** Another picture, for another kind of stop. */
  show(emoji: string, size = 1, beam = true) {
    this.beam.visible = beam;
    this.icon.scale.setScalar(beam ? 3.4 : 1.9);
    this.group.scale.set(size, 1, size);
    if (emoji === this.shown) return;
    this.shown = emoji;
    if (!this.pictures.has(emoji)) this.pictures.set(emoji, emojiPicture(emoji));
    this.icon.material.map = this.pictures.get(emoji)!;
  }
  /** Lays the ring on the ground at this place: `y` is its height there, to find a bridge or a tunnel. */
  set(x: number, z: number, y: number, ground: WorldGround) {
    const { position, scale } = this.group;
    if (this.laid && position.x === x && position.z === z && position.y === y && this.laid === scale.x) return this;
    this.laid = scale.x;
    position.set(x, y, z);
    const points = this.ring.geometry.getAttribute('position');
    for (let i = 0; i < SPOKES * 2; i++) {
      const edge = (CIRCLES.length - 1) * SPOKES * 2 + i,
        high = ground.height(x + points.getX(edge) * scale.x, z + points.getZ(edge) * scale.x, y + 1) - y,
        // Beside a bridge there is nothing to lie on
        rise = Math.abs(high) > MARKER_RADIUS * scale.x * 0.6 ? 0 : high;
      CIRCLES.forEach(([out], c) => {
        points.setY(c * SPOKES * 2 + i, rise * out);
      });
    }
    points.needsUpdate = true;
    return this;
  }
  /** Of the picture, over the ring. */
  get height() {
    return this.icon.position.y;
  }
  /** `fill` is how long the car has been standing inside, 0..1. */
  update(time: number, fill: number) {
    this.icon.position.y = (this.beam.visible ? PICTURE.high : PICTURE.low) + Math.sin(time * 2.5) * 0.25;
    this.ring.scale.setScalar(1 + Math.sin(time * 4) * 0.03 - fill * 0.25);
  }
}
