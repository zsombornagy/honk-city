import * as THREE from 'three';
import { makeRng, pick, type Rng } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { type SurfaceKind, surface } from '../../graphics/textures';
import { glass, metal, plain } from '../materials';
import { type Building, KERB } from '../plan';
import { CONCRETE, DARK, METAL, mix, STONE, WHITE, WOOD } from './colors';
import { signMesh } from './sign';

const YAW = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

/** Draws one building with the tools of the architect; the front looks towards +z. */
export type DrawBuilding = (architect: Architect, building: Building) => void;

/**
 * The toolbox for buildings: walls, windows, doors, roofs. It works for one block at a time, and all parts
 * of one material end up in a single mesh, because every mesh costs time to draw.
 */
export class Architect {
  private batches = new Map<string, Batch>();
  private matrix = new THREE.Matrix4();
  private signs: THREE.Mesh[] = [];
  /** Belongs to the building at work, so a house never changes when another one does. */
  rng: Rng = Math.random;

  /** Parts of one material, placed where the architect works at the moment. */
  get(name: SurfaceKind | 'plain' | 'metal' | 'glass'): Batch {
    let b = this.batches.get(name);
    if (!b) {
      b = new Batch();
      this.batches.set(name, b);
    }
    b.at = this.matrix;
    return b;
  }
  get plain() {
    return this.get('plain');
  }
  get metal() {
    return this.get('metal');
  }
  get glass() {
    return this.get('glass');
  }

  meshes(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [...this.signs];
    for (const [name, b] of this.batches) {
      const material =
        name === 'plain' ? plain : name === 'metal' ? metal : name === 'glass' ? glass : surface(name as SurfaceKind);
      const mesh = b.mesh(material, name !== 'glass');
      if (!mesh) continue;
      mesh.userData.fine = name === 'metal';
      out.push(mesh);
    }
    return out;
  }

  /** All parts move along, also those that a building asked for before. */
  private stand(matrix: THREE.Matrix4) {
    this.matrix = matrix;
    for (const b of this.batches.values()) b.at = matrix;
  }
  private workAt(offset: THREE.Matrix4, draw: () => void) {
    const before = this.matrix;
    this.stand(before.clone().multiply(offset));
    draw();
    this.stand(before);
  }
  /** Works on one wall as if it were the front: x along it, z out of it. */
  side(b: { w: number; d: number }, side: 0 | 1 | 2 | 3, draw: (width: number) => void, off = 0) {
    const depth = (side % 2 ? b.w : b.d) / 2 + off,
      offset = new THREE.Matrix4().makeRotationY(YAW[side]);
    this.workAt(offset.multiply(new THREE.Matrix4().makeTranslation(0, 0, depth)), () => draw(side % 2 ? b.d : b.w));
  }
  within(x: number, y: number, z: number, draw: () => void) {
    this.workAt(new THREE.Matrix4().makeTranslation(x, y, z), draw);
  }
  sign(text: string, w: number, h: number, back: string, front: string | undefined, y: number, z: number) {
    const s = signMesh(text, w, h, back, front);
    this.plain.box(DARK, w + 0.16, h + 0.16, 0.12, 0, y - h / 2 - 0.08, z - 0.07);
    s.applyMatrix4(this.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, z)));
    this.signs.push(s);
  }

  // ---- Parts ------------------------------------------------------------------------------------

  window(x: number, y: number, w: number, h: number, frame = WHITE, shutters?: number, sill = STONE) {
    const f = 0.09,
      p = this.plain;
    this.glass.box(pick([0x39566b, 0x2f4a5e, 0x46667a], this.rng), w, h, 0.05, x, y, 0.01);
    p.box(frame, f, h, 0.14, x - w / 2 + f / 2, y, 0.03).box(frame, f, h, 0.14, x + w / 2 - f / 2, y, 0.03);
    p.box(frame, w, f, 0.14, x, y, 0.03).box(frame, w, f, 0.14, x, y + h - f, 0.03);
    p.box(frame, 0.05, h, 0.09, x, y, 0.03);
    if (h > 1.2) p.box(frame, w, 0.05, 0.09, x, y + h * 0.62, 0.03);
    p.box(sill, w + 0.3, 0.09, 0.26, x, y - 0.09, 0.08).box(sill, w + 0.24, 0.16, 0.14, x, y + h, 0.03);
    if (shutters !== undefined)
      for (const s of [-1, 1]) {
        const sx = x + s * (w / 2 + w * 0.24);
        p.box(shutters, w * 0.42, h, 0.07, sx, y, 0.04);
        for (let i = 0; i < 6; i++)
          p.box(mix(shutters, 0, 0.25), w * 0.32, 0.05, 0.03, sx, y + h * (0.12 + i * 0.15), 0.08);
      }
  }
  door(x: number, color: number, w = 1.1, h = 2.2) {
    const p = this.plain;
    p.box(WHITE, w + 0.3, h + 0.16, 0.12, x, 0, 0.02).box(color, w, h, 0.1, x, 0, 0.07);
    for (const s of [-1, 1]) p.box(mix(color, 0, 0.18), w * 0.34, h * 0.3, 0.03, x + s * w * 0.22, h * 0.12, 0.12);
    this.glass.box(0x39566b, w * 0.72, h * 0.3, 0.03, x, h * 0.58, 0.115);
    this.metal.ball(0xd8b25a, 0.055, x + w * 0.38, h * 0.48, 0.16, 8);
  }
  railing(w: number, z: number, y: number, h = 1, x = 0) {
    this.metal.box(METAL, w, 0.06, 0.06, x, y + h, z).box(METAL, w, 0.05, 0.05, x, y + 0.08, z);
    const n = Math.max(2, Math.round(w / 0.28));
    for (let i = 0; i <= n; i++) this.metal.box(METAL, 0.03, h, 0.03, x - w / 2 + (w * i) / n, y, z);
  }
  balcony(x: number, y: number, w: number, solid: number | undefined) {
    this.plain.box(CONCRETE, w, 0.16, 1.15, x, y, 0.57);
    if (solid !== undefined)
      this.glass
        .box(solid, w, 0.95, 0.05, x, y + 0.16, 1.1)
        .box(solid, 0.05, 0.95, 1.1, x - w / 2, y + 0.16, 0.57)
        .box(solid, 0.05, 0.95, 1.1, x + w / 2, y + 0.16, 0.57);
    else this.railing(w, 1.1, y + 0.16, 0.95, x);
    this.metal.box(METAL, w + 0.04, 0.05, 0.07, x, y + 1.1, 1.1);
  }
  /** A ledge around the house, in steps like a real cornice. */
  cornice(w: number, d: number, y: number, color: number, size = 1) {
    [
      [0.25, 0.14],
      [0.5, 0.18],
      [0.75, 0.12],
    ].reduce((at, [out, h]) => {
      this.plain.box(color, w + out * size, h * size, d + out * size, 0, at, 0);
      return at + h * size;
    }, y);
  }
  brackets(b: { w: number; d: number }, y: number, color: number) {
    for (const s of [0, 1, 2, 3] as const)
      this.side(b, s, (w) => {
        const n = Math.round(w / 1.1);
        for (let i = 0; i <= n; i++)
          this.plain.box(color, 0.16, 0.34, 0.3, -w / 2 + 0.2 + ((w - 0.4) * i) / n, y, 0.12);
      });
  }
  quoins(b: { w: number; d: number }, y: number, h: number, color: number) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        for (let i = 0; i * 0.55 < h - 0.5; i++) {
          const long = i % 2 ? 0.75 : 0.5;
          this.plain.box(
            color,
            long,
            0.48,
            1.25 - long,
            sx * (b.w / 2 - long / 2 + 0.05),
            y + i * 0.55,
            sz * (b.d / 2 - (1.25 - long) / 2 + 0.05),
          );
        }
  }
  awning(w: number, y: number, color: number, x = 0, depth = 1.7) {
    const n = Math.max(4, Math.round(w / 0.7)),
      tilt = 0.42;
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? WHITE : color,
        ax = x - w / 2 + ((i + 0.5) * w) / n;
      this.plain.add(new THREE.BoxGeometry(w / n, 0.05, depth), c, ax, y, depth * 0.45, tilt);
      this.plain.box(c, w / n, 0.24, 0.04, ax, y - 0.56 * (depth / 1.7) - 0.2, depth * 0.91);
    }
    for (const s of [-1, 1])
      this.metal.add(
        new THREE.CylinderGeometry(0.02, 0.02, depth, 6),
        METAL,
        x + s * (w / 2 - 0.05),
        y - 0.3,
        depth * 0.45,
        Math.PI / 2 + 0.2,
      );
  }
  /** Shop windows between pillars, with a door in the middle. */
  storefront(w: number, h: number, frame: number, doorColor: number) {
    const p = this.plain,
      n = Math.max(3, Math.round(w / 3.2)) | 1,
      bay = w / n;
    p.box(frame, w, 0.4, 0.3, 0, h - 0.4, 0.1);
    for (let i = 0; i <= n; i++)
      p.box(frame, 0.34, h, 0.34, -w / 2 + i * bay, 0, 0.1).box(
        mix(frame, 0, 0.2),
        0.42,
        0.35,
        0.42,
        -w / 2 + i * bay,
        0,
        0.1,
      );
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * bay;
      if (i === (n - 1) / 2) {
        this.glass.box(0x1c2a34, bay - 0.4, h - 0.4, 0.04, x, 0, 0.0);
        this.door(x, doorColor, 1.25, 2.35);
        continue;
      }
      this.glass.box(0x2a3d4b, bay - 0.34, h - 1, 0.05, x, 0.6, 0.04);
      p.box(mix(frame, 0, 0.1), bay - 0.34, 0.6, 0.16, x, 0, 0.06)
        .box(frame, 0.06, h - 1, 0.1, x, 0.6, 0.06)
        .box(frame, bay - 0.34, 0.06, 0.1, x, h - 1.15, 0.06);
      // Something to look at behind the glass
      for (let k = 0; k < 3; k++)
        p.box(
          pick([0xf2b134, 0xe05a4e, 0x57a773, 0x4f8fc0, 0xe7dfd0], this.rng),
          0.34,
          0.2 + this.rng() * 0.6,
          0.04,
          x - bay * 0.28 + k * bay * 0.28,
          0.66,
          0.05,
        );
    }
  }
  flatRoof(w: number, d: number, y: number, color: number) {
    const p = this.plain,
      t = 0.3,
      h = 0.9;
    p.box(0x77736d, w - 0.1, 0.08, d - 0.1, 0, y);
    for (const s of [-1, 1])
      p.box(color, w, h, t, 0, y, s * (d / 2 - t / 2)).box(color, t, h, d - t * 2, s * (w / 2 - t / 2), y, 0);
    for (const s of [-1, 1])
      p.box(STONE, w + 0.14, 0.1, t + 0.14, 0, y + h, s * (d / 2 - t / 2)).box(
        STONE,
        t + 0.14,
        0.1,
        d - t * 2,
        s * (w / 2 - t / 2),
        y + h,
        0,
      );
  }
  aircon(x: number, y: number, z: number, s = 1) {
    this.metal.box(0xc9cdd1, 1.7 * s, 1 * s, 1.2 * s, x, y + 0.15, z).box(METAL, 1.4 * s, 0.15, 1 * s, x, y, z);
    for (let i = 0; i < 5; i++) this.metal.box(0x8b9096, 1.72 * s, 0.05, 1 * s, x, y + 0.35 * s + i * 0.13 * s, z);
    this.metal.add(new THREE.CylinderGeometry(0.42 * s, 0.42 * s, 0.1, 16), DARK, x, y + 1.18 * s, z);
  }
  waterTank(x: number, y: number, z: number) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) this.metal.box(METAL, 0.12, 1.9, 0.12, x + sx * 0.8, y, z + sz * 0.8);
    this.plain
      .cylinder(WOOD, 1.35, 1.4, 2.5, x, y + 1.9, z, 18)
      .add(new THREE.ConeGeometry(1.6, 1, 18), mix(WOOD, 0, 0.35), x, y + 4.9, z);
    for (let i = 0; i < 3; i++)
      this.metal.add(new THREE.TorusGeometry(1.4, 0.03, 6, 24), METAL, x, y + 2.3 + i * 0.8, z, Math.PI / 2);
  }
  /** Two tiled slopes with thickness, gutters, and the ridge along x. */
  gableRoof(color: number, w: number, h: number, d: number, y: number, over = 0.55) {
    const slope = Math.atan2(h, d / 2),
      len = (d / 2 + over) / Math.cos(slope),
      W = w + over * 1.5;
    for (const s of [-1, 1]) {
      const z = (s * (d / 2 + over)) / 2,
        cy = y + h - ((d / 2 + over) / 2) * Math.tan(slope);
      this.get('tiles').add(this.tiled(W, 0.18, len), color, 0, cy + 0.1, z, s * slope);
      this.plain.add(
        new THREE.BoxGeometry(W + 0.06, 0.22, 0.1),
        WHITE,
        0,
        y + h - (d / 2 + over) * Math.tan(slope) + 0.05,
        s * (d / 2 + over),
      );
      this.metal.add(
        new THREE.CylinderGeometry(0.09, 0.09, W, 8),
        0x9a9fa5,
        0,
        y + h - (d / 2 + over) * Math.tan(slope) + 0.12,
        s * (d / 2 + over + 0.1),
        0,
        0,
        Math.PI / 2,
      );
      for (const e of [-1, 1])
        this.plain.add(new THREE.BoxGeometry(0.1, 0.24, len), WHITE, e * (W / 2 + 0.02), cy + 0.06, z, s * slope);
    }
    this.plain.add(
      new THREE.CylinderGeometry(0.13, 0.13, W, 8),
      mix(color, 0, 0.25),
      0,
      y + h + 0.16,
      0,
      0,
      0,
      Math.PI / 2,
    );
  }
  private tiled(w: number, h: number, d: number) {
    const g = new THREE.BoxGeometry(w, h, d),
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 5, (uv.getY(i) * d) / 5);
    return g;
  }
  hipRoof(color: number, w: number, h: number, d: number, y: number, over = 0.6) {
    const x = w / 2 + over,
      z = d / 2 + over,
      r = Math.max(0.2, (w - d) / 2),
      t = this.get('tiles');
    t.poly(
      color,
      [
        [-x, y, z],
        [x, y, z],
        [r, y + h, 0],
        [-r, y + h, 0],
      ],
      5,
    ).poly(
      color,
      [
        [x, y, -z],
        [-x, y, -z],
        [-r, y + h, 0],
        [r, y + h, 0],
      ],
      5,
    );
    t.poly(
      color,
      [
        [x, y, z],
        [x, y, -z],
        [r, y + h, 0],
      ],
      5,
    ).poly(
      color,
      [
        [-x, y, -z],
        [-x, y, z],
        [-r, y + h, 0],
      ],
      5,
    );
    this.plain.box(WHITE, x * 2, 0.2, z * 2, 0, y - 0.2);
    this.plain.add(
      new THREE.CylinderGeometry(0.12, 0.12, r * 2 + 0.3, 8),
      mix(color, 0, 0.25),
      0,
      y + h + 0.02,
      0,
      0,
      0,
      Math.PI / 2,
    );
  }
  chimney(x: number, y: number, z: number, h: number) {
    this.get('bricks').wall(0xa5563f, 0.85, h, 0.65, x, y, z);
    this.plain.box(CONCRETE, 1.05, 0.14, 0.85, x, y + h, z);
    for (const s of [-1, 1]) this.plain.cylinder(0xb5653f, 0.11, 0.14, 0.4, x + s * 0.2, y + h + 0.14, z, 10);
  }

  build(b: Building, draw: DrawBuilding) {
    this.stand(new THREE.Matrix4().makeRotationY(YAW[b.facing]).setPosition(b.x, KERB + 0.06, b.z));
    this.rng = makeRng(Math.round(b.x * 13 + b.z * 7919));
    draw(this, b);
  }
}
