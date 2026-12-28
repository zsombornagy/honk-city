import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const color = new THREE.Color();
const Z = new THREE.Matrix4();

/** Paints a geometry in one colour and drops what merging does not need. */
export function paint(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  color.set(hex);
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

/** Collects painted shapes and turns them into a single mesh, so a whole block is one draw call. */
export class Batch {
  private parts: THREE.BufferGeometry[] = [];
  /** Applied to everything that is added: where the current building stands. */
  at = new THREE.Matrix4();

  origin(x: number, y: number, z: number, yaw = 0) {
    this.at.makeRotationY(yaw).setPosition(x, y, z);
    return this;
  }
  add(geo: THREE.BufferGeometry, hex: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = paint(geo, hex);
    Z.makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
    g.applyMatrix4(Z).applyMatrix4(this.at);
    this.parts.push(g);
    return this;
  }
  /** A box standing on y. */
  box(hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), hex, x, y + h / 2, z, 0, ry);
  }
  cylinder(hex: number, r1: number, r2: number, h: number, x = 0, y = 0, z = 0, sides = 12) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, sides), hex, x, y + h / 2, z);
  }
  ball(hex: number, r: number, x = 0, y = 0, z = 0, detail = 12) {
    return this.add(new THREE.SphereGeometry(r, detail, Math.ceil(detail * 0.7)), hex, x, y, z);
  }
  /** Facades: a box whose windows repeat every `cell` metres instead of stretching. */
  facade(hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, cell = 3.2) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const across = Math.abs(n.getX(i)) > 0.5 ? d : w;
      if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.02, 0.02);
      else uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(across / cell)), uv.getY(i) * Math.max(1, Math.round(h / cell)));
    }
    return this.add(g, hex, x, y + h / 2, z);
  }
  /** A gable roof with its ridge along x. */
  roof(hex: number, w: number, h: number, d: number, y: number) {
    const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2);
    return this.add(g, hex, 0, y, 0, 0, Math.PI / 2);
  }
  geometry(): THREE.BufferGeometry | undefined {
    if (!this.parts.length) return undefined;
    const g = mergeGeometries(this.parts)!;
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }
  mesh(material: THREE.Material, shadow = true): THREE.Mesh | undefined {
    const g = this.geometry();
    if (!g) return undefined;
    const m = new THREE.Mesh(g, material);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  }
}

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export const FONT = '"Fredoka", system-ui, sans-serif';
