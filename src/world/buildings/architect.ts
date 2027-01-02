import * as THREE from 'three';
import { makeRng, pick, type Rng } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { clockHand, handMaterial } from '../../graphics/clockHands';
import { type Inside, roomMaterial, roomPane } from '../../graphics/rooms';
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
  /** Height of the ground at the building at work. */
  private ground = 0;
  /** Belongs to the building at work, so a house never changes when another one does. */
  rng: Rng = Math.random;

  /** Parts of one material, placed where the architect works at the moment. */
  get(name: SurfaceKind | 'plain' | 'metal' | 'glass' | 'rooms' | 'hands'): Batch {
    let b = this.batches.get(name);
    if (!b) {
      b = new Batch();
      this.batches.set(name, b);
    }
    b.at = this.matrix;
    b.foot = this.ground;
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
        name === 'plain'
          ? plain
          : name === 'metal'
            ? metal
            : name === 'glass'
              ? glass
              : name === 'rooms'
                ? roomMaterial()
                : name === 'hands'
                  ? handMaterial()
                  : surface(name as SurfaceKind);
      const mesh = b.mesh(material, name !== 'glass' && name !== 'rooms' && name !== 'hands');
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
    if (w > 5) this.signLamps(w, y + h / 2 + 0.1, z - 0.05);
    this.plain.box(DARK, w + 0.16, h + 0.16, 0.12, 0, y - h / 2 - 0.08, z - 0.07);
    s.applyMatrix4(this.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, z)));
    this.signs.push(s);
  }

  // ---- Parts ------------------------------------------------------------------------------------

  window(x: number, y: number, w: number, h: number, frame = WHITE, shutters?: number, sill = STONE) {
    const f = 0.09,
      p = this.plain;
    this.within(0, 0, 0.035, () => this.get('rooms').shape(roomPane(w, h, x, y, 0.8, this.rng(), 'home')));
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
  /** The two hands of a clock whose middle is at y. They show the time of the game. */
  clockHands(r: number, y: number, z: number) {
    this.get('hands')
      .add(clockHand('hours', r * 0.55, r * 0.11), DARK, 0, y, z)
      .add(clockHand('minutes', r * 0.82, r * 0.075), DARK, 0, y, z + 0.02);
  }
  /** Big windows between pillars, with a door in the middle if it has a colour. */
  storefront(w: number, h: number, frame: number, doorColor?: number, inside: Inside = 'grocery') {
    const p = this.plain,
      n = doorColor === undefined ? Math.max(2, Math.round(w / 3.2)) : Math.max(3, Math.round(w / 3.2)) | 1,
      bay = w / n;
    // One room behind all of them
    const front = { wide: w, bays: n, left: -w / 2, seed: this.rng() };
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
      if (doorColor !== undefined && i === (n - 1) / 2) {
        this.glass.box(0x1c2a34, bay - 0.4, h - 0.4, 0.04, x, 0, 0.0);
        this.door(x, doorColor, 1.25, 2.35);
        continue;
      }
      this.within(0, 0, 0.065, () =>
        this.get('rooms').shape(roomPane(bay - 0.34, h - 1, x, 0.6, 0.55, 0, inside, front)),
      );
      p.box(mix(frame, 0, 0.1), bay - 0.34, 0.6, 0.16, x, 0, 0.06)
        .box(frame, 0.06, h - 1, 0.1, x, 0.6, 0.06)
        .box(frame, bay - 0.34, 0.06, 0.1, x, h - 1.15, 0.06);
    }
  }
  /** The way into a tall house: a frame that stands out, two glass doors, light from above, and a plant on each side. */
  lobby(w: number, h: number, trim: number, glow = 0xffe2b0) {
    const p = this.plain,
      dark = mix(trim, 0, 0.62),
      door = 1.15;
    p.box(dark, w, h, 0.34, 0, 0, 0.12);
    for (const s of [-1, 1]) p.box(trim, 0.3, h + 0.16, 0.62, s * (w / 2), 0, 0.22);
    p.box(trim, w + 0.3, 0.34, 0.62, 0, h - 0.1, 0.22).box(glow, w - 0.7, 0.07, 0.16, 0, h - 0.18, 0.38);
    this.glass.box(0x16222c, w - 0.5, h - 0.35, 0.05, 0, 0.08, 0.31);
    for (const s of [-1, 1]) {
      p.box(0x2c3a46, door - 0.06, 2.5, 0.06, (s * door) / 2, 0.08, 0.35);
      this.glass.box(0x55788c, door - 0.3, 2.1, 0.03, (s * door) / 2, 0.24, 0.395);
      this.metal.box(0xd8c08a, 0.05, 0.9, 0.06, s * 0.16, 0.85, 0.43);
      p.box(0x3f474f, 0.62, 0.55, 0.5, s * (w / 2 - 0.62), 0, 0.68);
      for (let i = 0; i < 5; i++)
        p.bead(
          i % 2 ? 0x3f8a3e : 0x57a04a,
          0.26 - i * 0.02,
          s * (w / 2 - 0.62) + (i % 2 ? 0.1 : -0.1),
          0.66 + i * 0.2,
          0.68,
        );
    }
    p.box(mix(trim, 0, 0.45), door * 2 + 0.5, 0.03, 1.1, 0, 0, 0.95);
  }
  /**
   * What sticks out of a painted wall with windows, for the lowest floors: ledges, flowers, air conditioners.
   * `lintel`, `sill` and `wide` belong to a painted floor of 3.2 by 3.2 metres. A wall squeezes a whole number of
   * floors into its height, so `floor` says how high one really is.
   */
  windowLedges(
    w: number,
    from: number,
    floors: number,
    style: { sill: number; wide: number; lintel?: number },
    color: number,
    floor = 3.2,
  ) {
    const n = Math.max(1, Math.round(w / 3.2)),
      wide = (style.wide * w) / n / 3.2,
      p = this.plain;
    for (let f = 0; f < floors; f++)
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n,
          y = from + (f + style.sill / 3.2) * floor,
          kind = this.rng();
        p.box(color, wide + 0.3, 0.09, 0.2, x, y - 0.09, 0.08);
        if (style.lintel) p.box(color, wide + 0.36, 0.14, 0.14, x, from + (f + style.lintel / 3.2) * floor, 0.05);
        if (kind < 0.2) this.flowerBox(x, y, wide * 0.85);
        else if (kind < 0.27) this.coolingBox(x, y - 0.75);
      }
  }
  flowerBox(x: number, y: number, w: number) {
    this.plain.box(WOOD, w, 0.2, 0.26, x, y, 0.2).box(mix(WOOD, 0, 0.3), w + 0.04, 0.04, 0.3, x, y + 0.18, 0.2);
    const color = pick([0xe8505b, 0xf9d56e, 0xffffff, 0xd66fc0], this.rng);
    for (let i = 0; i * 0.16 < w - 0.1; i++) {
      const at = x - w / 2 + 0.1 + i * 0.16,
        up = y + 0.27 + this.rng() * 0.08;
      this.plain
        .bead(pick([0x3f8a3e, 0x57a04a], this.rng), 0.13, at, up, 0.17 + (i % 2) * 0.08)
        .bead(i % 3 ? color : 0xfff4d0, 0.06, at + 0.03, up + 0.12, 0.2 + (i % 2) * 0.1);
    }
  }
  /** An air conditioner on the wall. */
  coolingBox(x: number, y: number) {
    this.metal.box(0xd9dcdf, 0.85, 0.58, 0.34, x, y, 0.22);
    this.plain.add(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 16), DARK, x - 0.14, y + 0.29, 0.395, Math.PI / 2);
    for (let i = 0; i < 4; i++) this.metal.box(0x9aa1a8, 0.4, 0.015, 0.02, x - 0.14, y + 0.17 + i * 0.08, 0.41);
    for (const s of [-1, 1]) this.metal.box(METAL, 0.04, 0.04, 0.4, x + s * 0.32, y - 0.04, 0.2);
  }
  /** Lamps on bent arms that light a sign. */
  signLamps(w: number, y: number, z: number, color = METAL) {
    const n = Math.max(2, Math.round(w / 3));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n,
        arm = new THREE.CatmullRomCurve3([
          new THREE.Vector3(x, y, z),
          new THREE.Vector3(x, y + 0.32, z + 0.2),
          new THREE.Vector3(x, y + 0.26, z + 0.55),
          new THREE.Vector3(x, y + 0.08, z + 0.66),
        ]);
      this.metal
        .add(new THREE.TubeGeometry(arm, 8, 0.025, 5), color)
        .add(new THREE.ConeGeometry(0.17, 0.2, 12, 1, true), color, x, y + 0.04, z + 0.68, -0.35);
      this.plain.bead(0xfff0c0, 0.07, x, y - 0.02, z + 0.66);
    }
  }
  /** Skylight, pipes and vents, so that a roof is not empty. */
  roofThings(w: number, d: number, y: number) {
    const { rng } = this;
    for (let i = 0; i < 3; i++) {
      const x = (rng() - 0.5) * w * 0.7,
        z = (rng() - 0.5) * d * 0.7;
      this.metal.turned(
        0xa9afb5,
        [
          [0.12, 0],
          [0.12, 0.5],
          [0.24, 0.55],
          [0.24, 0.62],
          [0.0, 0.78],
        ],
        x,
        y,
        z,
        12,
      );
    }
    const x = (rng() < 0.5 ? -1 : 1) * w * 0.12;
    this.plain.box(CONCRETE, 1.9, 0.35, 1.3, x, y, -d * 0.28);
    this.glass.add(new THREE.BoxGeometry(1.7, 0.06, 1.1), 0x7ea6b8, x, y + 0.42, -d * 0.28, 0.12);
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
  /** The two pointed walls under a gable roof whose ridge runs along x. */
  gables(wall: Batch, color: number, w: number, h: number, d: number, y: number) {
    wall.goesOnUp();
    for (const s of [1, -1])
      wall.poly(color, [
        [(s * w) / 2, y, (s * d) / 2],
        [(s * w) / 2, y, (-s * d) / 2],
        [(s * w) / 2, y + h, 0],
      ]);
  }
  /** A pointed roof with four sides, for towers. */
  spire(color: number, w: number, h: number, y: number, over = 0.3) {
    const r = w / 2 + over,
      t = this.get('tiles');
    for (const [ax, az, bx, bz] of [
      [-r, r, r, r],
      [r, r, r, -r],
      [r, -r, -r, -r],
      [-r, -r, -r, r],
    ])
      t.poly(
        color,
        [
          [ax, y, az],
          [bx, y, bz],
          [0, y + h, 0],
        ],
        5,
      );
    this.plain.box(WHITE, r * 2, 0.18, r * 2, 0, y - 0.18, 0);
  }
  chimney(x: number, y: number, z: number, h: number) {
    this.get('bricks').wall(0xa5563f, 0.85, h, 0.65, x, y, z);
    this.plain.box(CONCRETE, 1.05, 0.14, 0.85, x, y + h, z);
    for (const s of [-1, 1]) this.plain.cylinder(0xb5653f, 0.11, 0.14, 0.4, x + s * 0.2, y + h + 0.14, z, 10);
  }

  build(b: Building, draw: DrawBuilding) {
    this.ground = b.y === undefined ? KERB + 0.06 : b.y + 0.05;
    this.stand(new THREE.Matrix4().makeRotationY(YAW[b.facing] + (b.yaw ?? 0)).setPosition(b.x, this.ground, b.z));
    this.rng = makeRng(Math.round(b.x * 13 + b.z * 7919));
    draw(this, b);
  }
}
