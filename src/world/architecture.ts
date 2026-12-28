import * as THREE from 'three';
import { makeRng, pick, type Rng } from '../core/math';
import { Batch, FONT, canvasTexture } from '../graphics/batch';
import { KERB, type Building } from './layout';
import { surface, type SurfaceKind } from '../graphics/textures';

const STONE = 0xe6dfd2, WHITE = 0xf5f3ee, METAL = 0x4a4f57, DARK = 0x24262b, WOOD = 0x8a5a38, CONCRETE = 0xb9b4aa, CHROME = 0xd5dade;
const YAW = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
const mix = (hex: number, other: number, t: number) => new THREE.Color(hex).lerp(new THREE.Color(other), t).getHex();

export const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.7 });
const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.65, envMapIntensity: 1.3 });

export function signMesh(text: string, w: number, h: number, back: string, front = '#fff') {
  const tex = canvasTexture(1024, Math.round((1024 * h) / w), (c) => {
    const H = c.canvas.height;
    c.fillStyle = back; c.fillRect(0, 0, 1024, H);
    c.strokeStyle = front; c.lineWidth = 6; c.strokeRect(14, 14, 996, H - 28);
    let size = H * 0.66;
    c.font = `700 ${size}px ${FONT}`;
    size *= Math.min(1, 920 / c.measureText(text).width);
    c.font = `700 ${size}px ${FONT}`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillText(text, 516, H / 2 + size * 0.05 + 5);
    c.fillStyle = front; c.fillText(text, 512, H / 2 + size * 0.05);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
}

/** Builds the houses of one block. All parts of one material end up in a single mesh. */
export class Architect {
  private batches = new Map<string, Batch>();
  private matrix = new THREE.Matrix4();
  private signs: THREE.Mesh[] = [];
  private rng: Rng = Math.random;

  private get(name: SurfaceKind | 'plain' | 'metal' | 'glass'): Batch {
    let b = this.batches.get(name);
    if (!b) this.batches.set(name, (b = new Batch()));
    b.at = this.matrix;
    return b;
  }
  private get p() { return this.get('plain'); }
  private get m() { return this.get('metal'); }
  private get g() { return this.get('glass'); }

  meshes(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [...this.signs];
    for (const [name, b] of this.batches) {
      const material = name === 'plain' ? plain : name === 'metal' ? metal : name === 'glass' ? glass : surface(name as SurfaceKind);
      const mesh = b.mesh(material, name !== 'glass');
      if (!mesh) continue;
      mesh.userData.fine = name === 'metal';
      out.push(mesh);
    }
    return out;
  }

  /** Works on one wall as if it were the front: x along it, z out of it. */
  private side(b: { w: number; d: number }, side: 0 | 1 | 2 | 3, draw: (width: number) => void, off = 0) {
    const saved = this.matrix, depth = (side % 2 ? b.w : b.d) / 2 + off;
    this.matrix = saved.clone().multiply(new THREE.Matrix4().makeRotationY(YAW[side])).multiply(new THREE.Matrix4().makeTranslation(0, 0, depth));
    draw(side % 2 ? b.d : b.w);
    this.matrix = saved;
  }
  private within(x: number, y: number, z: number, draw: () => void) {
    const saved = this.matrix;
    this.matrix = saved.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
    draw();
    this.matrix = saved;
  }
  private sign(text: string, w: number, h: number, back: string, front: string | undefined, y: number, z: number) {
    const s = signMesh(text, w, h, back, front);
    this.p.box(DARK, w + 0.16, h + 0.16, 0.12, 0, y - h / 2 - 0.08, z - 0.07);
    s.applyMatrix4(this.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, z)));
    this.signs.push(s);
  }

  // ---- Parts ------------------------------------------------------------------------------------

  private window(x: number, y: number, w: number, h: number, frame = WHITE, shutters?: number, sill = STONE) {
    const f = 0.09, p = this.p;
    this.g.box(pick([0x39566b, 0x2f4a5e, 0x46667a], this.rng), w, h, 0.05, x, y, 0.01);
    p.box(frame, f, h, 0.14, x - w / 2 + f / 2, y, 0.03).box(frame, f, h, 0.14, x + w / 2 - f / 2, y, 0.03);
    p.box(frame, w, f, 0.14, x, y, 0.03).box(frame, w, f, 0.14, x, y + h - f, 0.03);
    p.box(frame, 0.05, h, 0.09, x, y, 0.03);
    if (h > 1.2) p.box(frame, w, 0.05, 0.09, x, y + h * 0.62, 0.03);
    p.box(sill, w + 0.3, 0.09, 0.26, x, y - 0.09, 0.08).box(sill, w + 0.24, 0.16, 0.14, x, y + h, 0.03);
    if (shutters !== undefined) for (const s of [-1, 1]) {
      const sx = x + s * (w / 2 + w * 0.24);
      p.box(shutters, w * 0.42, h, 0.07, sx, y, 0.04);
      for (let i = 0; i < 6; i++) p.box(mix(shutters, 0, 0.25), w * 0.32, 0.05, 0.03, sx, y + h * (0.12 + i * 0.15), 0.08);
    }
  }
  private door(x: number, color: number, w = 1.1, h = 2.2) {
    const p = this.p;
    p.box(WHITE, w + 0.3, h + 0.16, 0.12, x, 0, 0.02).box(color, w, h, 0.1, x, 0, 0.07);
    for (const s of [-1, 1]) p.box(mix(color, 0, 0.18), w * 0.34, h * 0.3, 0.03, x + s * w * 0.22, h * 0.12, 0.12);
    this.g.box(0x39566b, w * 0.72, h * 0.3, 0.03, x, h * 0.58, 0.115);
    this.m.ball(0xd8b25a, 0.055, x + w * 0.38, h * 0.48, 0.16, 8);
  }
  private railing(w: number, z: number, y: number, h = 1, x = 0) {
    this.m.box(METAL, w, 0.06, 0.06, x, y + h, z).box(METAL, w, 0.05, 0.05, x, y + 0.08, z);
    const n = Math.max(2, Math.round(w / 0.28));
    for (let i = 0; i <= n; i++) this.m.box(METAL, 0.03, h, 0.03, x - w / 2 + (w * i) / n, y, z);
  }
  private balcony(x: number, y: number, w: number, solid: number | undefined) {
    this.p.box(CONCRETE, w, 0.16, 1.15, x, y, 0.57);
    if (solid !== undefined) this.g.box(solid, w, 0.95, 0.05, x, y + 0.16, 1.1).box(solid, 0.05, 0.95, 1.1, x - w / 2, y + 0.16, 0.57).box(solid, 0.05, 0.95, 1.1, x + w / 2, y + 0.16, 0.57);
    else this.railing(w, 1.1, y + 0.16, 0.95, x);
    this.m.box(METAL, w + 0.04, 0.05, 0.07, x, y + 1.1, 1.1);
  }
  /** A ledge around the house, in steps like a real cornice. */
  private cornice(w: number, d: number, y: number, color: number, size = 1) {
    [[0.25, 0.14], [0.5, 0.18], [0.75, 0.12]].reduce((at, [out, h]) => { this.p.box(color, w + out * size, h * size, d + out * size, 0, at, 0); return at + h * size; }, y);
  }
  private brackets(b: { w: number; d: number }, y: number, color: number) {
    for (const s of [0, 1, 2, 3] as const) this.side(b, s, (w) => { const n = Math.round(w / 1.1); for (let i = 0; i <= n; i++) this.p.box(color, 0.16, 0.34, 0.3, -w / 2 + 0.2 + ((w - 0.4) * i) / n, y, 0.12); });
  }
  private quoins(b: { w: number; d: number }, y: number, h: number, color: number) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i * 0.55 < h - 0.5; i++) {
      const long = i % 2 ? 0.75 : 0.5;
      this.p.box(color, long, 0.48, 1.25 - long, sx * (b.w / 2 - long / 2 + 0.05), y + i * 0.55, sz * (b.d / 2 - (1.25 - long) / 2 + 0.05));
    }
  }
  private awning(w: number, y: number, color: number, x = 0, depth = 1.7) {
    const n = Math.max(4, Math.round(w / 0.7)), tilt = 0.42;
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? WHITE : color, ax = x - w / 2 + ((i + 0.5) * w) / n;
      this.p.add(new THREE.BoxGeometry(w / n, 0.05, depth), c, ax, y, depth * 0.45, tilt);
      this.p.box(c, w / n, 0.24, 0.04, ax, y - 0.56 * (depth / 1.7) - 0.2, depth * 0.91);
    }
    for (const s of [-1, 1]) this.m.add(new THREE.CylinderGeometry(0.02, 0.02, depth, 6), METAL, x + s * (w / 2 - 0.05), y - 0.3, depth * 0.45, Math.PI / 2 + 0.2);
  }
  /** Shop windows between pillars, with a door in the middle. */
  private storefront(w: number, h: number, frame: number, doorColor: number) {
    const p = this.p, n = Math.max(3, Math.round(w / 3.2)) | 1, bay = w / n;
    p.box(frame, w, 0.4, 0.3, 0, h - 0.4, 0.1);
    for (let i = 0; i <= n; i++) p.box(frame, 0.34, h, 0.34, -w / 2 + i * bay, 0, 0.1).box(mix(frame, 0, 0.2), 0.42, 0.35, 0.42, -w / 2 + i * bay, 0, 0.1);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * bay;
      if (i === (n - 1) / 2) { this.g.box(0x1c2a34, bay - 0.4, h - 0.4, 0.04, x, 0, 0.0); this.door(x, doorColor, 1.25, 2.35); continue; }
      this.g.box(0x2a3d4b, bay - 0.34, h - 1, 0.05, x, 0.6, 0.04);
      p.box(mix(frame, 0, 0.1), bay - 0.34, 0.6, 0.16, x, 0, 0.06).box(frame, 0.06, h - 1, 0.1, x, 0.6, 0.06).box(frame, bay - 0.34, 0.06, 0.1, x, h - 1.15, 0.06);
      // Something to look at behind the glass
      for (let k = 0; k < 3; k++) p.box(pick([0xf2b134, 0xe05a4e, 0x57a773, 0x4f8fc0, 0xe7dfd0], this.rng), 0.34, 0.2 + this.rng() * 0.6, 0.04, x - bay * 0.28 + k * bay * 0.28, 0.66, 0.05);
    }
  }
  private flatRoof(w: number, d: number, y: number, color: number) {
    const p = this.p, t = 0.3, h = 0.9;
    p.box(0x77736d, w - 0.1, 0.08, d - 0.1, 0, y);
    for (const s of [-1, 1]) p.box(color, w, h, t, 0, y, s * (d / 2 - t / 2)).box(color, t, h, d - t * 2, s * (w / 2 - t / 2), y, 0);
    for (const s of [-1, 1]) p.box(STONE, w + 0.14, 0.1, t + 0.14, 0, y + h, s * (d / 2 - t / 2)).box(STONE, t + 0.14, 0.1, d - t * 2, s * (w / 2 - t / 2), y + h, 0);
  }
  private aircon(x: number, y: number, z: number, s = 1) {
    this.m.box(0xc9cdd1, 1.7 * s, 1 * s, 1.2 * s, x, y + 0.15, z).box(METAL, 1.4 * s, 0.15, 1 * s, x, y, z);
    for (let i = 0; i < 5; i++) this.m.box(0x8b9096, 1.72 * s, 0.05, 1 * s, x, y + 0.35 * s + i * 0.13 * s, z);
    this.m.add(new THREE.CylinderGeometry(0.42 * s, 0.42 * s, 0.1, 16), DARK, x, y + 1.18 * s, z);
  }
  private waterTank(x: number, y: number, z: number) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.m.box(METAL, 0.12, 1.9, 0.12, x + sx * 0.8, y, z + sz * 0.8);
    this.p.cylinder(WOOD, 1.35, 1.4, 2.5, x, y + 1.9, z, 18).add(new THREE.ConeGeometry(1.6, 1, 18), mix(WOOD, 0, 0.35), x, y + 4.9, z);
    for (let i = 0; i < 3; i++) this.m.add(new THREE.TorusGeometry(1.4, 0.03, 6, 24), METAL, x, y + 2.3 + i * 0.8, z, Math.PI / 2);
  }
  /** Two tiled slopes with thickness, gutters, and the ridge along x. */
  private gableRoof(color: number, w: number, h: number, d: number, y: number, over = 0.55) {
    const slope = Math.atan2(h, d / 2), len = (d / 2 + over) / Math.cos(slope), W = w + over * 1.5;
    for (const s of [-1, 1]) {
      const z = (s * (d / 2 + over)) / 2, cy = y + h - ((d / 2 + over) / 2) * Math.tan(slope);
      this.get('tiles').add(this.tiled(W, 0.18, len), color, 0, cy + 0.1, z, s * slope);
      this.p.add(new THREE.BoxGeometry(W + 0.06, 0.22, 0.1), WHITE, 0, y + h - (d / 2 + over) * Math.tan(slope) + 0.05, s * (d / 2 + over));
      this.m.add(new THREE.CylinderGeometry(0.09, 0.09, W, 8), 0x9a9fa5, 0, y + h - (d / 2 + over) * Math.tan(slope) + 0.12, s * (d / 2 + over + 0.1), 0, 0, Math.PI / 2);
      for (const e of [-1, 1]) this.p.add(new THREE.BoxGeometry(0.1, 0.24, len), WHITE, e * (W / 2 + 0.02), cy + 0.06, z, s * slope);
    }
    this.p.add(new THREE.CylinderGeometry(0.13, 0.13, W, 8), mix(color, 0, 0.25), 0, y + h + 0.16, 0, 0, 0, Math.PI / 2);
  }
  private tiled(w: number, h: number, d: number) {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 5, (uv.getY(i) * d) / 5);
    return g;
  }
  private hipRoof(color: number, w: number, h: number, d: number, y: number, over = 0.6) {
    const x = w / 2 + over, z = d / 2 + over, r = Math.max(0.2, (w - d) / 2), t = this.get('tiles');
    t.poly(color, [[-x, y, z], [x, y, z], [r, y + h, 0], [-r, y + h, 0]], 5).poly(color, [[x, y, -z], [-x, y, -z], [-r, y + h, 0], [r, y + h, 0]], 5);
    t.poly(color, [[x, y, z], [x, y, -z], [r, y + h, 0]], 5).poly(color, [[-x, y, -z], [-x, y, z], [-r, y + h, 0]], 5);
    this.p.box(WHITE, x * 2, 0.2, z * 2, 0, y - 0.2);
    this.p.add(new THREE.CylinderGeometry(0.12, 0.12, r * 2 + 0.3, 8), mix(color, 0, 0.25), 0, y + h + 0.02, 0, 0, 0, Math.PI / 2);
  }
  private chimney(x: number, y: number, z: number, h: number) {
    this.get('bricks').wall(0xa5563f, 0.85, h, 0.65, x, y, z);
    this.p.box(CONCRETE, 1.05, 0.14, 0.85, x, y + h, z);
    for (const s of [-1, 1]) this.p.cylinder(0xb5653f, 0.11, 0.14, 0.4, x + s * 0.2, y + h + 0.14, z, 10);
  }

  // ---- Houses -----------------------------------------------------------------------------------

  build(b: Building) {
    this.matrix = new THREE.Matrix4().makeRotationY(YAW[b.facing]).setPosition(b.x, KERB + 0.06, b.z);
    this.rng = makeRng(Math.round(b.x * 13 + b.z * 7919));
    this[b.kind](b);
  }

  private house(b: Building) {
    const { w, d, h } = b, two = h > 5, rng = this.rng, style = Math.floor(rng() * 4);
    const wall = this.get(style === 0 ? 'siding' : style === 1 ? 'bricks' : 'stucco');
    const color = style === 1 ? mix(0xb5654a, b.color, 0.35) : b.color, trim = style === 1 ? STONE : WHITE;
    const shutters = rng() < 0.55 ? b.accent : undefined, doorAt = (rng() < 0.5 ? -1 : 1) * w * 0.1;
    this.p.box(CONCRETE, w + 0.12, 0.45, d + 0.12);
    wall.wall(color, w, h, d, 0, 0, 0);
    const floors = two ? [0.95, 3.85] : [0.95];

    for (const s of [0, 1, 2, 3] as const) this.side(b, s, (len) => {
      for (const y of floors) {
        const spots = s === 0 ? [-len * 0.32, len * 0.33] : s === 2 ? [-len * 0.28, len * 0.28] : [-len * 0.22, len * 0.22];
        for (const x of spots) this.window(x, y, s % 2 ? 1 : 1.35, 1.45, trim, shutters);
        if (s === 0 && y > 2) this.window(doorAt, y + 0.15, 0.95, 1.25, trim);
      }
      if (style === 0 || style === 2) for (const e of [-1, 1]) this.p.box(trim, 0.16, h, 0.08, e * (len / 2 - 0.06), 0, 0.01);
      if (two) this.p.box(trim, len + 0.1, 0.16, 0.1, 0, 3.15, 0.02);
    });
    // Porch: steps, two posts and a little roof
    this.side(b, 0, () => {
      this.door(doorAt, b.accent);
      this.p.box(CONCRETE, 2.4, 0.16, 1.5, doorAt, 0, 0.75).box(CONCRETE, 2, 0.08, 0.4, doorAt, 0, 1.65);
      for (const s of [-1, 1]) this.p.box(WHITE, 0.14, 2.5, 0.14, doorAt + s * 1.02, 0.16, 1.32).box(WHITE, 0.24, 0.12, 0.24, doorAt + s * 1.02, 2.5, 1.32);
      this.within(doorAt, 2.65, 0.72, () => { this.p.box(WHITE, 2.4, 0.12, 1.55); this.gableRoof(b.accent, 1.55, 0.55, 2.3, 0.1, 0.1); });
      this.m.box(0xd8b25a, 0.12, 0.24, 0.12, doorAt + 0.85, 1.75, 0.08);
    });

    if (style === 3 || (two && style === 1)) this.hipRoof(b.accent, w, 2.5, d, h + 0.2);
    else {
      const rise = 2.9;
      this.gableRoof(b.accent, w, rise, d, h);
      for (const s of [1, -1]) {
        const x = (s * w) / 2;
        wall.poly(color, s > 0 ? [[x, h, d / 2], [x, h, -d / 2], [x, h + rise, 0]] : [[x, h, -d / 2], [x, h, d / 2], [x, h + rise, 0]]);
        this.side(b, s > 0 ? 1 : 3, () => this.window(0, h + 0.55, 0.8, 0.95, trim));
      }
      // Dormer window in the front slope
      if (rng() < 0.6) this.within(-doorAt, h + 0.55, d * 0.27, () => {
        wall.wall(color, 1.5, 1.5, 2);
        this.gableRoof(b.accent, 1.5, 0.6, 1.8, 1.5, 0.18);
        this.side({ w: 1.5, d: 2 }, 0, () => this.window(0, 0.4, 0.85, 0.9, trim));
      });
    }
    this.chimney(w * 0.3, h + 0.7, -d * 0.18, 2.6);
    // Flowers under the windows, a downpipe at the corner
    this.side(b, 0, (len) => {
      this.m.add(new THREE.CylinderGeometry(0.05, 0.05, h, 8), 0x9a9fa5, len / 2 - 0.2, h / 2, 0.12);
      if (rng() < 0.6) for (const x of [-len * 0.32, len * 0.33]) {
        this.p.box(WOOD, 1.3, 0.2, 0.24, x, 0.66, 0.2);
        for (let i = 0; i < 6; i++) this.p.ball(pick([0xe8505b, 0xf9d56e, 0xffffff, 0xd66fc0, 0x4f9e48], rng), 0.11, x - 0.5 + i * 0.2, 0.92, 0.22 + (i % 2) * 0.06, 6);
      }
    });
  }

  private shop(b: Building) {
    const { w, d, h } = b, rng = this.rng, G = 3.9, style = pick(['brick', 'plaster', 'plaster'] as const, rng);
    const color = style === 'brick' ? mix(0xb0583f, b.color, 0.3) : b.color, frame = pick([0x2f4a3f, 0x3a3f4a, 0x6b3434, 0xe9e4d8, b.accent], rng);
    this.get(style === 'brick' ? 'bricks' : 'stucco').wall(color, w, G, d);
    this.side(b, 0, () => {
      this.storefront(w - 0.6, 3, frame, b.accent);
      this.awning(w - 1.2, 3.05, b.accent);
    });
    this.p.box(mix(frame, 0, 0.15), w + 0.1, 0.55, d + 0.1);
    for (const s of [1, 2, 3] as const) this.side(b, s, (len) => {
      for (const x of [-len * 0.3, len * 0.3]) this.window(x, 1.05, 1.7, 1.9, frame);
      if (s === 2) { this.door(0, METAL, 1.1, 2.2); this.p.box(METAL, 1.6, 0.1, 0.9, 0, 2.5, 0.45); }
      else if (rng() < 0.7) { this.m.cylinder(METAL, 0.05, 0.05, G, len * 0.46, 0, 0.12, 8); this.p.box(0x7b8188, 0.6, 0.8, 0.25, 0, 1.2, 0.12); }
    });
    this.side(b, 0, () => this.sign(b.sign!, w - 3.6, 0.85, css(mix(frame, 0, frame === 0xe9e4d8 ? 0.75 : 0.1)), undefined, 3.62, 0.22));
    if (h > 5) {
      this.p.box(STONE, w + 0.3, 0.2, d + 0.3, 0, G);
      this.get(style).wall(color, w, h - G + 0.6, d, 0, G + 0.2, 0, 0, 3.2);
      if (style === 'plaster' && rng() < 0.7) this.quoins(b, G + 0.25, h - G, WHITE);
      if (rng() < 0.6) this.side(b, 0, () => { for (const x of h > 9 ? [-w / 5, w / 5] : [0]) this.balcony(x, G + 0.35, 2.7, undefined); });
    }
    const top = h > 5 ? h + 0.8 : G;
    if (style === 'plaster') this.brackets(b, top - 0.36, WHITE);
    this.cornice(w, d, top, style === 'brick' ? STONE : WHITE);
    if (h > 9 && rng() < 0.65) this.within(0, top + 0.44, 0, () => {
      // Steep attic with dormers, like old town houses
      const c = 0x4b5560, x = w / 2, z = d / 2, i = 1.4, r = 2.6, t = this.get('tiles');
      for (const s of [1, -1]) {
        t.poly(c, [[-x * s, 0, z * s], [x * s, 0, z * s], [(x - i) * s, r, (z - i) * s], [-(x - i) * s, r, (z - i) * s]], 5);
        t.poly(c, [[x * s, 0, z * s], [x * s, 0, -z * s], [(x - i) * s, r, -(z - i) * s], [(x - i) * s, r, (z - i) * s]], 5);
      }
      this.p.box(0x6a6f76, w - i * 2 + 0.2, 0.12, d - i * 2 + 0.2, 0, r);
      for (const sx of [-w * 0.28, 0, w * 0.28]) this.within(sx, 0.3, z - 0.9, () => { this.p.box(WHITE, 1.5, 1.8, 1.2).box(c, 1.8, 0.14, 1.5, 0, 1.8); this.side({ w: 1.5, d: 1.2 }, 0, () => this.window(0, 0.4, 1, 1.2)); });
      this.chimney(w * 0.38, r - 1.2, -d * 0.2, 2.6);
    });
    else this.within(0, top + 0.44, 0, () => { this.flatRoof(w, d, 0, color); this.aircon(-w * 0.25, 0.1, -d * 0.15); this.aircon(w * 0.2, 0.1, d * 0.1, 0.8); });
  }

  private tower(b: Building) {
    const { w, d } = b, rng = this.rng, floors = Math.round(b.h / 3.2), G = 4.2;
    const style = pick(floors >= 9 ? (['office', 'office', 'panel', 'brick'] as const) : (['brick', 'plaster', 'panel', 'office'] as const), rng);
    const color = style === 'brick' ? mix(pick([0xa8543c, 0x8f4a3a, 0xc08a5e], rng), b.color, 0.2) : b.color;
    const stone = style === 'office' ? 0x6d747c : style === 'brick' ? STONE : WHITE;

    // Ground floor: lobby and shops behind glass on all four sides
    this.p.box(mix(stone, 0x808080, 0.25), w, G, d);
    for (const s of [0, 1, 2, 3] as const) this.side(b, s, (len) => this.storefront(len - 0.8, 3.5, mix(stone, 0, 0.45), 0x3a3f4a), 0.02);
    this.side(b, 0, () => {
      this.p.box(METAL, 5, 0.22, 2.4, 0, 3.35, 1.2);
      this.g.box(0x7ea6b8, 4.7, 0.05, 2.1, 0, 3.58, 1.2);
      for (const s of [-1, 1]) this.m.cylinder(METAL, 0.07, 0.07, 3.35, s * 2.2, 0, 2.1, 10);
    });
    this.p.box(stone, w + 0.5, 0.35, d + 0.5, 0, G - 0.1);

    // The upper floors, tall ones step back near the top
    const step = floors >= 8 && style !== 'panel' ? 2 + Math.floor(rng() * 2) : 0, main = (floors - step) * 3.2, wall = this.get(style);
    wall.wall(color, w, main, d, 0, G, 0, 0, 3.2);
    let y = G + main, tw = w, td = d;
    if (step) {
      this.cornice(w, d, y - 0.2, stone);
      this.flatRoof(w, d, y + 0.24, stone);
      tw = w - 3.2; td = d - 3.2;
      wall.wall(color, tw, step * 3.2, td, 0, y + 0.24, 0, 0, 3.2);
      y += step * 3.2 + 0.24;
    }
    if (style === 'office') {
      for (const s of [0, 1, 2, 3] as const) this.side(b, s, (len) => { const n = Math.round(len / 3.2); for (let i = 0; i <= n; i++) this.m.box(0x9aa3ab, 0.16, main, 0.34, -len / 2 + (len * i) / n, G, 0.12); });
      this.p.box(0x59616a, tw + 0.2, 1.1, td + 0.2, 0, y - 0.1);
      this.flatRoof(tw, td, y + 0.6, 0x59616a);
    } else {
      if (style !== 'panel') { this.brackets({ w: tw, d: td }, y - 0.36, stone); this.cornice(tw, td, y, stone, 1.3); this.quoins(b, G + 0.3, main, stone); }
      this.flatRoof(tw, td, y + (style === 'panel' ? 0 : 0.56), style === 'panel' ? 0xd6d2c9 : color);
      if (style !== 'panel' && main > 10) this.p.box(stone, w + 0.24, 0.2, d + 0.24, 0, G + 6.3);
    }
    if (style === 'panel') {
      const n = Math.round(w / 3.2), bay = w / n, tint = pick([0x9fd0dc, 0xe0a070, 0xa8c890], rng);
      for (const s of [0, 2] as const) this.side(b, s, () => { for (let f = 0; f < floors; f++) for (const i of [1, n - 2]) this.balcony(-w / 2 + (i + 0.5) * bay, G + f * 3.2 + 0.05, bay - 0.3, tint); });
    }
    if (style === 'brick') this.side(b, 1, () => this.fireEscape(G, Math.floor(main / 3.2)));

    // Life on the roof
    const r = y + 0.7;
    this.p.box(CONCRETE, 3.6, 2.6, 3, -tw * 0.18, r, -td * 0.1).box(METAL, 4, 0.16, 3.4, -tw * 0.18, r + 2.6, -td * 0.1);
    this.aircon(tw * 0.24, r, td * 0.22); this.aircon(tw * 0.24, r, td * 0.22 - 2.2);
    if (style === 'brick') this.waterTank(tw * 0.2, r, -td * 0.24);
    if (floors >= 9) {
      this.m.cylinder(0xd5d9dd, 0.05, 0.12, 8, -tw * 0.18, r + 2.7, -td * 0.1, 8);
      for (let i = 0; i < 4; i++) this.m.box(0xd5d9dd, 1.1 - i * 0.2, 0.05, 0.05, -tw * 0.18, r + 6.5 + i * 0.8, -td * 0.1);
      this.p.ball(0xff3b30, 0.18, -tw * 0.18, r + 10.8, -td * 0.1, 10);
    }
  }

  private fireEscape(from: number, floors: number) {
    const x = -1.6, w = 3.4;
    for (let f = 0; f < floors; f++) {
      const y = from + f * 3.2 + 0.35;
      this.m.box(METAL, w, 0.07, 1.1, x, y, 0.58);
      this.railing(w, 1.1, y, 0.95, x);
      if (f < floors - 1) {
        const dir = f % 2 ? 1 : -1;
        for (const z of [0.42, 0.85]) this.m.add(new THREE.BoxGeometry(4.1, 0.1, 0.05), METAL, x, y + 1.6, z, 0, 0, dir * 0.9);
        for (let i = 0; i < 9; i++) this.m.box(METAL, 0.24, 0.03, 0.42, x + dir * (-1.15 + i * 0.29), y + 0.25 + i * 0.345, 0.63);
      }
    }
  }

  private pizzeria(b: Building) {
    const { w, d, h } = b;
    this.get('bricks').wall(0xb5603f, w, h, d);
    this.side(b, 0, () => {
      this.storefront(w - 1, 3.4, 0x2f5a3c, b.accent);
      this.awning(w - 1.4, 3.5, 0x2f8a4a, 0, 2.1);
      this.sign(b.sign!, 13, 1.35, css(b.accent), undefined, 4.75, 0.16);
      // Tables outside, close to the wall
      for (const x of [-8.5, -5.5, 5.5, 8.5]) {
        this.p.cylinder(WHITE, 0.5, 0.5, 0.05, x, 0.74, 2.2, 18).cylinder(METAL, 0.04, 0.05, 0.74, x, 0, 2.2, 8).cylinder(METAL, 0.28, 0.3, 0.04, x, 0, 2.2, 14);
        for (const s of [-1, 1]) this.p.box(b.accent, 0.42, 0.06, 0.42, x + s * 0.8, 0.45, 2.2).box(b.accent, 0.05, 0.5, 0.42, x + s * 1, 0.5, 2.2).box(METAL, 0.34, 0.45, 0.34, x + s * 0.8, 0, 2.2);
      }
    });
    for (const s of [1, 2, 3] as const) this.side(b, s, (len) => { for (const x of [-len * 0.3, 0, len * 0.3]) this.window(x, 1.3, 1.5, 1.9, 0x2f5a3c); });
    this.quoins(b, 0, h, STONE);
    this.cornice(w, d, h, STONE);
    this.flatRoof(w, d, h + 0.44, 0xb5603f);
    this.aircon(-w * 0.3, h + 0.5, -d * 0.2); this.chimney(w * 0.33, h + 0.4, -d * 0.2, 2.6);

    // The pizza on the roof can be seen from far away.
    const tilt = Math.PI / 2 - 0.2, rng = makeRng(5);
    this.within(0, h + 6, 0, () => {
      const p = this.p;
      for (const s of [-1, 1]) this.m.add(new THREE.CylinderGeometry(0.1, 0.13, 5.4, 8), METAL, s * 1.6, -3.4, -0.5, 0.08);
      p.add(new THREE.CylinderGeometry(4.2, 4.2, 0.4, 48), 0xe0a050, 0, 0, 0, tilt).add(new THREE.TorusGeometry(4.25, 0.42, 12, 48), 0xc98238, 0, 0, 0.1, -0.2);
      p.add(new THREE.CylinderGeometry(4, 4, 0.46, 48), 0xd8452a, 0, 0, 0.02, tilt).add(new THREE.CylinderGeometry(3.75, 3.85, 0.56, 40), 0xffd062, 0, 0, 0.04, tilt);
      const on = (r: number, a: number, g: THREE.BufferGeometry, c: number, z = 0.33) => { const x = Math.cos(a) * r, v = Math.sin(a) * r; p.add(g, c, x, v * 0.98 - z * 0.2, z - v * 0.199, tilt, 0, 0); };
      for (let i = 0; i < 14; i++) on(0.5 + ((i * 0.77) % 1) * 2.9, i * 2.4, new THREE.CylinderGeometry(0.5, 0.52, 0.12, 20), pick([0xb8321f, 0xc43d26], rng), 0.36);
      for (let i = 0; i < 12; i++) on(0.9 + rng() * 2.6, i * 1.9 + 1, new THREE.SphereGeometry(0.2, 10, 6).scale(1.7, 0.5, 0.8), 0x3e8a3a, 0.4);
      for (let i = 0; i < 10; i++) on(0.7 + rng() * 2.8, i * 2.9 + 0.5, new THREE.TorusGeometry(0.17, 0.07, 6, 14).rotateX(Math.PI / 2), 0x2a2a2a, 0.38);
    });
  }

  private garage(b: Building) {
    const { w, d, h } = b;
    this.get('stucco').wall(0xe4e7ea, w, h, d);
    this.p.box(b.color, w + 0.06, 1.1, d + 0.06, 0, 0).box(b.accent, w + 0.08, 0.18, d + 0.08, 0, 1.1);
    this.side(b, 0, () => {
      for (const x of [-8.7, 0, 8.7]) {
        this.p.box(DARK, 7.4, 4.5, 0.1, x, 0, 0.01);
        const open = x === 0 ? 2.6 : 0;
        for (let i = 0; i < 12 - open * 3; i++) this.m.box(i % 2 ? 0xc3cad0 : 0xd7dde2, 7, 0.36, 0.12, x, open + i * 0.36, 0.05);
        for (const s of [-1, 1]) this.p.box(b.accent, 0.22, 4.5, 0.24, x + s * 3.6, 0, 0.08);
        this.p.box(b.accent, 7.4, 0.26, 0.24, x, 4.4, 0.08);
      }
      // Tool chest and tyres next to the open door
      this.p.box(0xc0392b, 1, 1.1, 0.5, 4.35, 0, 0.6);
      for (let i = 0; i < 4; i++) { this.m.box(CHROME, 0.8, 0.03, 0.04, 4.35, 0.2 + i * 0.25, 0.87); this.p.add(new THREE.TorusGeometry(0.34, 0.14, 10, 20), DARK, -4.35, 0.14 + i * 0.27, 0.6, Math.PI / 2); }
      this.sign(b.sign!, 15, 1.4, '#22314a', css(b.accent), 5.85, 0.16);
    });
    for (const s of [1, 3] as const) this.side(b, s, (len) => { for (const x of [-len * 0.28, len * 0.28]) this.window(x, 2, 2.4, 1.6, METAL); });
    this.p.box(b.accent, w + 0.4, 0.35, d + 0.4, 0, h);
    this.flatRoof(w, d, h + 0.35, 0xd8dde1);
    this.aircon(9, h + 0.45, -3); this.aircon(5.5, h + 0.45, -3);
    for (let i = 0; i < 3; i++) this.p.add(new THREE.TorusGeometry(1.35, 0.5, 14, 32), DARK, -9 + i * 0.25, h + 0.95 + i * 0.95, 0, Math.PI / 2).add(new THREE.TorusGeometry(1.0, 0.12, 8, 28), CHROME, -9 + i * 0.25, h + 0.95 + i * 0.95, 0, Math.PI / 2);
  }

  private fire(b: Building) {
    const { w, d, h } = b;
    this.get('bricks').wall(b.color, w, h, d);
    this.p.box(STONE, w + 0.1, 0.5, d + 0.1).box(STONE, w + 0.14, 0.25, d + 0.14, 0, 4.9);
    this.side(b, 0, () => {
      for (const x of [-8.7, 0, 8.7]) {
        this.p.box(WHITE, 7.5, 4.8, 0.12, x, 0, 0.01);
        for (let i = 0; i < 4; i++) this.p.box(0xb5261c, 6.7, 1.02, 0.14, x, 0.1 + i * 1.1, 0.05);
        for (let i = 0; i < 4; i++) this.m.box(0x2b3b48, 1.35, 0.7, 0.05, x - 2.4 + i * 1.6, 2.45, 0.11);
        this.p.add(new THREE.CylinderGeometry(0.16, 0.16, 0.18, 14), 0xff5a3c, x, 5.05, 0.3, Math.PI / 2);
      }
      this.sign(b.sign!, 13, 1.35, '#ffffff', css(b.color), 6, 0.16);
    });
    for (const s of [1, 3] as const) this.side(b, s, (len) => { for (const x of [-len * 0.28, len * 0.28]) this.window(x, 2, 1.6, 2, WHITE); });
    this.cornice(w, d, h, STONE);
    this.flatRoof(w, d, h + 0.35, 0xd8dde1);
    // The tower where the hoses hang to dry
    this.within(-w / 2 + 3, h, -d / 2 + 3, () => {
      this.get('bricks').wall(b.color, 4, 8, 4);
      for (const s of [0, 1, 2, 3] as const) this.side({ w: 4, d: 4 }, s, () => { this.p.box(0x2b3b48, 1.2, 2.2, 0.06, 0, 4.6, 0.02); this.p.box(WHITE, 1.6, 0.2, 0.2, 0, 4.4, 0.06); });
      this.cornice(4, 4, 8, STONE);
      this.within(0, 8.3, 0, () => this.hipRoof(0x8c2f26, 4, 2.6, 4, 0.2, 0.3));
    });
    this.aircon(8, h + 0.45, -3);
  }

  private police(b: Building) {
    const { w, d, h } = b;
    this.get('stucco').wall(b.color, w, h, d);
    this.p.box(b.accent, w + 0.06, 1, d + 0.06).box(b.accent, w + 0.08, 0.5, d + 0.08, 0, 3.6);
    this.side(b, 0, () => {
      for (const x of [-9.8, 9.8]) this.within(x, 0, 0.02, () => this.storefront(6.6, 3.2, 0x7d8791, 0x4a7396));
      this.p.box(b.accent, 8, 0.4, 3, 0, 3.7, 1.5);
      for (const x of [-3.4, 3.4]) this.m.cylinder(0xc9cdd1, 0.12, 0.12, 3.7, x, 0, 2.7, 12);
      for (const x of [-1.05, 1.05]) this.door(x, b.accent, 1.7, 2.8);
      this.sign(b.sign!, 9.5, 1.5, css(b.accent), '#ffffff', 5.6, 0.16);
    });
    for (const s of [1, 2, 3] as const) this.side(b, s, (len) => { for (const x of [-len * 0.28, len * 0.28]) this.window(x, 4.6, 2.2, 1.4, WHITE); });
    this.cornice(w, d, h, WHITE);
    this.flatRoof(w, d, h + 0.35, 0xd8dde1);
    // A giant blue light: it can be seen from far away.
    this.p.cylinder(0x33383f, 1.8, 2.1, 0.7, 0, h + 0.4, 0, 24).cylinder(0x2f7bff, 1.35, 1.35, 1.6, 0, h + 1.1, 0, 24).add(new THREE.SphereGeometry(1.35, 24, 10, 0, 6.3, 0, 1.6), 0x2f7bff, 0, h + 2.7, 0);
    this.aircon(9, h + 0.45, -3); this.aircon(-9, h + 0.45, -3);
  }

  private hospital(b: Building) {
    const { w, d, h } = b;
    this.p.box(0xdfe4e8, w, 3.4, d);
    for (const s of [0, 1, 2, 3] as const) this.side(b, s, (len) => this.storefront(len - 0.6, 3.1, 0x7d8791, 0x5a8fb0), 0.02);
    this.get('panel').wall(0xf4f7fa, w, h - 3.4, d, 0, 3.4, 0, 0, 3.2);
    for (const y of [3.3, h - 0.1]) this.p.box(b.accent, w + 0.2, 0.3, d + 0.2, 0, y);
    // A glass stairwell and the entrance for ambulances
    this.get('office').wall(0xd6e4ea, 6.4, h + 1.6, 2, -w * 0.32, 0, d / 2 + 0.2, 0, 3.2);
    this.side(b, 0, () => {
      this.p.box(b.accent, 10, 0.4, 5, 4, 3.5, 2.5).box(WHITE, 10.1, 0.14, 5.1, 4, 3.62, 2.5);
      for (const x of [-0.6, 8.6]) this.m.cylinder(0xc9cdd1, 0.14, 0.14, 3.5, x, 0, 4.6, 12);
      this.within(4, 0, 0, () => this.sign(b.sign!, 9.5, 1.3, '#ffffff', css(b.accent), 5.2, 0.24));
    });
    this.flatRoof(w, d, h + 0.2, 0xe6eaed);
    this.p.box(b.accent, 1.3, 4.6, 0.7, 6, h + 0.9, 0).box(b.accent, 4.6, 1.3, 0.72, 6, h + 2.55, 0);
    for (const x of [-14, -10.5, 14]) this.aircon(x, h + 0.3, -4, 1.2);
  }

  private school(b: Building) {
    const { w, d, h } = b;
    this.get('brick').wall(0xc07a4c, w, h, d, 0, 0, 0, 0, 3.4);
    this.p.box(STONE, w + 0.2, 0.6, d + 0.2).box(STONE, w + 0.2, 0.2, d + 0.2, 0, h / 2);
    this.quoins(b, 0.6, h - 0.6, STONE);
    this.gableRoof(b.accent, w, 4, d, h);
    for (const s of [1, -1]) {
      const x = (s * w) / 2;
      this.get('bricks').poly(0xc07a4c, s > 0 ? [[x, h, d / 2], [x, h, -d / 2], [x, h + 4, 0]] : [[x, h, -d / 2], [x, h, d / 2], [x, h + 4, 0]]);
    }
    this.side(b, 0, () => {
      this.get('bricks').wall(0xc07a4c, 9, h + 1.4, 1.6, 0, 0, 0.4);
      this.within(0, 0, 1.2, () => {
        for (const x of [-1.05, 1.05]) this.door(x, b.accent, 1.7, 2.7);
        this.p.box(CONCRETE, 7, 0.2, 1.6, 0, 0, 0.8);
        for (const x of [-3, 3]) this.p.cylinder(WHITE, 0.24, 0.28, 3.4, x, 0.1, 1, 16).box(WHITE, 0.7, 0.2, 0.7, x, 3.5, 1);
        this.p.box(WHITE, 7.2, 0.4, 1.8, 0, 3.7, 0.7);
        this.sign(b.sign!, 7, 1.15, css(b.accent), undefined, 5.1, 0.1);
      });
      this.p.box(STONE, 9.3, 0.25, 1.9, 0, h + 1.4, 0.4);
    });
    // Clock tower
    this.within(0, h + 1.5, 0, () => {
      this.get('bricks').wall(0xc07a4c, 4.2, 6, 4.2);
      this.cornice(4.2, 4.2, 6, STONE);
      for (const s of [0, 1, 2, 3] as const) this.side({ w: 4.2, d: 4.2 }, s, () => {
        this.p.add(new THREE.CylinderGeometry(1.25, 1.25, 0.08, 32), WHITE, 0, 4.1, 0.04, Math.PI / 2).add(new THREE.TorusGeometry(1.28, 0.09, 8, 36), DARK, 0, 4.1, 0.08);
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; this.p.add(new THREE.BoxGeometry(0.06, 0.2, 0.03), DARK, Math.sin(a) * 1.05, 4.1 + Math.cos(a) * 1.05, 0.1, 0, 0, -a); }
        this.p.box(DARK, 0.08, 0.9, 0.04, 0, 4.1, 0.12).add(new THREE.BoxGeometry(0.62, 0.09, 0.04), DARK, 0.26, 4.22, 0.12, 0, 0, 0.45);
      });
      this.within(0, 6.4, 0, () => this.hipRoof(b.accent, 4.2, 3.2, 4.2, 0.2, 0.3));
      this.m.cylinder(0xd8b25a, 0.03, 0.05, 1.6, 0, 9.7, 0, 8);
    });
  }
}
