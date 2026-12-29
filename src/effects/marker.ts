import * as THREE from 'three';
import { canvasTexture } from '../graphics/batch';
import { patch, swap } from '../graphics/shaders';

export const MARKER_RADIUS = 4.6;

const picture = (emoji: string) =>
  canvasTexture(128, 128, (c) => {
    c.font = '96px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(emoji, 64, 70);
  });

/** A glowing ring on the road with a beam and a bobbing picture: "stop here". */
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
      new THREE.RingGeometry(MARKER_RADIUS - 0.7, MARKER_RADIUS, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false }),
    );
    this.ring.position.y = 0.22;
    const fade = canvasTexture(4, 64, (c) => {
      const fading = c.createLinearGradient(0, 0, 0, 64);
      fading.addColorStop(0, 'rgba(255,255,255,0)');
      fading.addColorStop(1, 'rgba(255,255,255,.75)');
      c.fillStyle = fading;
      c.fillRect(0, 0, 4, 64);
    });
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(MARKER_RADIUS, MARKER_RADIUS, 9, 32, 1, true).translate(0, 4.6, 0),
      patch(
        new THREE.MeshBasicMaterial({ color, map: fade, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
        'beam',
        (shader) => {
          shader.vertexShader = swap(
            swap(shader.vertexShader, '#include <common>', '#include <common>\nvarying float vAway;'),
            '#include <project_vertex>',
            '#include <project_vertex>\nvAway = length(mvPosition.xyz);',
          );
          // Clear close to the camera, so that nobody looks through coloured fog, and not glaring at night
          shader.fragmentShader = swap(
            swap(shader.fragmentShader, '#include <common>', '#include <common>\nvarying float vAway;'),
            '#include <color_fragment>',
            `#include <color_fragment>
            diffuseColor.a *= smoothstep(4.0, 17.0, vAway);
            diffuseColor.rgb *= mix(0.35, 1.0, airDaylight);`,
          );
        },
      ),
    );
    const tex = picture(emoji);
    this.icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    this.icon.scale.setScalar(3.4);
    this.group.add(this.ring, this.beam, this.icon);
  }
  private pictures = new Map<string, THREE.Texture>();
  private shown = '';
  /** Another picture, for another kind of stop. */
  show(emoji: string, size = 1, beam = true) {
    this.beam.visible = beam;
    this.group.scale.set(size, 1, size);
    if (emoji === this.shown) return;
    this.shown = emoji;
    if (!this.pictures.has(emoji)) this.pictures.set(emoji, picture(emoji));
    this.icon.material.map = this.pictures.get(emoji)!;
  }
  set(x: number, z: number, y = 0) {
    this.group.position.set(x, y, z);
    return this;
  }
  /** `fill` is how long the car has been standing inside, 0..1. */
  update(time: number, fill: number) {
    this.icon.position.y = 6.4 + Math.sin(time * 2.5) * 0.4;
    const s = 1 + Math.sin(time * 4) * 0.03 - fill * 0.25;
    this.ring.scale.set(s, 1, s);
    this.beam.scale.set(s, 1, s);
  }
}
