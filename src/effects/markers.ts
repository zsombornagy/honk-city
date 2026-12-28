import * as THREE from 'three';
import { canvasTexture } from '../graphics/batch';

export const MARKER_RADIUS = 4.6;

const picture = (emoji: string) => canvasTexture(128, 128, (c) => { c.font = '96px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(emoji, 64, 70); });

/** A glowing ring on the road with a beam and a bobbing picture: "stop here". */
export class Marker {
  readonly group = new THREE.Group();
  private icon: THREE.Sprite;
  private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(emoji: string, color: number) {
    this.ring = new THREE.Mesh(new THREE.RingGeometry(MARKER_RADIUS - 0.7, MARKER_RADIUS, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false }));
    this.ring.position.y = 0.22;
    const fade = canvasTexture(4, 64, (c) => { const g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.75)'); c.fillStyle = g; c.fillRect(0, 0, 4, 64); });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(MARKER_RADIUS, MARKER_RADIUS, 9, 32, 1, true).translate(0, 4.6, 0), new THREE.MeshBasicMaterial({ color, map: fade, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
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
  set(x: number, z: number) { this.group.position.set(x, 0, z); return this; }
  /** `fill` is how long the car has been standing inside, 0..1. */
  update(time: number, fill: number) {
    this.icon.position.y = 6.4 + Math.sin(time * 2.5) * 0.4;
    const s = 1 + Math.sin(time * 4) * 0.03 - fill * 0.25;
    this.ring.scale.set(s, 1, s);
    this.beam.scale.set(s, 1, s);
  }
}

export function starMesh(): THREE.Mesh {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2, r = i % 2 ? 0.48 : 1;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 2 }).center();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xffd23e, emissive: 0xffa800, emissiveIntensity: 0.55, roughness: 0.3 }));
  m.castShadow = true;
  return m;
}

export function arrowMesh(): THREE.Mesh {
  const s = new THREE.Shape([[0, 1.1], [0.95, 0], [0.38, 0], [0.38, -1], [-0.38, -1], [-0.38, 0], [-0.95, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }).center().rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xf2553d, depthTest: false, transparent: true }));
  const edge = new THREE.Mesh(g.clone().scale(1.22, 0.5, 1.2), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
  edge.renderOrder = 10; m.renderOrder = 11;
  m.add(edge);
  return m;
}

const WHITE = new THREE.Color(0xffffff);
export const SMOKE = new THREE.Color(0x2c2c30);
/** Little puffs for tyre smoke and dust. */
export class Puffs {
  readonly mesh: THREE.InstancedMesh;
  private list = Array.from({ length: 70 }, () => ({ x: 0, y: -50, z: 0, t: 9, size: 1 }));
  private next = 0;
  private m = new THREE.Matrix4();
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.4, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 1 }), this.list.length);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < this.list.length; i++) this.mesh.setColorAt(i, WHITE);
  }
  add(x: number, y: number, z: number, size = 1, color = WHITE) {
    this.mesh.setColorAt(this.next, color);
    this.mesh.instanceColor!.needsUpdate = true;
    Object.assign(this.list[this.next], { x: x + Math.random() * 0.4 - 0.2, y, z: z + Math.random() * 0.4 - 0.2, t: 0, size });
    this.next = (this.next + 1) % this.list.length;
  }
  update(dt: number) {
    this.list.forEach((p, i) => {
      p.t += dt * 1.5; p.y += dt * 1.1;
      const s = p.t < 1 ? Math.sin(p.t * Math.PI) * p.size * (1 + p.t) : 0;
      this.mesh.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(p.x, p.y, p.z));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
