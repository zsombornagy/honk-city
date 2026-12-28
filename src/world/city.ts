import * as THREE from 'three';
import { Architect, plain } from './architecture';
import { Batch, canvasTexture } from '../graphics/batch';
import { TILE, surface } from '../graphics/textures';
import {
  BLOCKS, BLOCK_HALF, CITY_HALF, ISLAND_CORNER, ISLAND_HALF, KERB, LAKE_RADIUS, PITCH, ROAD_HALF, roadAt,
  type Block, type Layout,
} from './layout';

const GRASS = 0x7cc25a, PAVING = 0xd9d2c5, PLAZA = 0xe8d9bd, SAND = 0xf3dfa8;

function islandShape(grow: number): THREE.Shape {
  const h = ISLAND_HALF + grow, r = ISLAND_CORNER + grow, s = new THREE.Shape();
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h); s.absarc(h - r, -h + r, r, -Math.PI / 2, 0, false);
  s.lineTo(h, h - r); s.absarc(h - r, h - r, r, 0, Math.PI / 2, false);
  s.lineTo(-h + r, h); s.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-h, -h + r); s.absarc(-h + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Beach and meadow: the shape's own coordinates are metres, so the picture is scaled instead. */
function slabMaterial(hex: number) {
  const grass = surface('grass'), map = grass.map!.clone(), normalMap = grass.normalMap!.clone();
  map.repeat.set(1 / TILE, 1 / TILE); normalMap.repeat.copy(map.repeat);
  return new THREE.MeshStandardMaterial({ color: hex, roughness: 1, map, normalMap });
}

export class City {
  readonly group = new THREE.Group();
  private readonly plain = plain;
  private readonly water = new THREE.MeshStandardMaterial({ color: 0x3fb4d8, roughness: 0.18, metalness: 0.1 });
  private spray!: THREE.Points;
  private readonly fine: { mesh: THREE.Object3D; x: number; z: number }[] = [];

  constructor(readonly layout: Layout) {}

  /** Builds the city bit by bit and reports how far it is, so that the loading screen can move. */
  *build(): Generator<number> {
    this.terrain();
    this.roads();
    for (const [i, b] of this.layout.blocks.entries()) {
      this.block(b);
      if (i % 3 === 2) yield (i + 1) / this.layout.blocks.length;
    }
    this.trees();
    this.ramps();
  }

  private put(mesh: THREE.Mesh | undefined, shadow = true) {
    if (!mesh) return;
    mesh.castShadow = shadow;
    this.group.add(mesh);
  }
  private slab(shape: THREE.Shape, y: number, hex: number) {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), slabMaterial(hex));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.receiveShadow = true;
    this.group.add(m);
  }

  private terrain() {
    const sea = new THREE.Mesh(new THREE.CircleGeometry(1600, 48), this.water);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.9;
    this.group.add(sea);
    this.slab(islandShape(5), -0.55, 0xd9c48c);
    this.slab(islandShape(0), 0.02, SAND);
    this.slab(islandShape(-12), 0.06, GRASS);
  }

  private roads() {
    const road = new Batch(), lines = new Batch();
    const len = CITY_HALF * 2 + ROAD_HALF * 2;
    for (let i = 0; i <= BLOCKS; i++) {
      road.wall(0x5f6168, ROAD_HALF * 2, 0.1, len, roadAt(i), 0, 0);
      road.wall(0x5f6168, len, 0.1, ROAD_HALF * 2, 0, 0.004, roadAt(i));
      for (let j = 0; j < BLOCKS; j++) {
        const mid = roadAt(j) + PITCH / 2;
        for (let k = -4; k <= 4; k++) {
          lines.box(0xf7f3e8, 0.22, 0.02, 2.6, roadAt(i), 0.1, mid + k * 5.2);
          lines.box(0xf7f3e8, 2.6, 0.02, 0.22, mid + k * 5.2, 0.1, roadAt(i));
        }
        for (const end of [-1, 1]) for (let k = -4; k <= 4; k++) {
          const at = mid + end * (BLOCK_HALF - 2.5);
          lines.box(0xf7f3e8, 0.75, 0.02, 2.6, roadAt(i) + k * 1.45, 0.1, at);
          lines.box(0xf7f3e8, 2.6, 0.02, 0.75, at, 0.1, roadAt(i) + k * 1.45);
        }
      }
    }
    for (const [b, material] of [[road, surface('asphalt')], [lines, this.plain]] as const) {
      const m = b.mesh(material, false)!;
      m.position.y = -0.02;
      this.group.add(m);
    }
  }

  private block(b: Block) {
    const flat = new Batch(), ground = new Batch(), lawn = new Batch();
    const S = BLOCK_HALF * 2, top = KERB + 0.08;
    const inner = b.kind === 'r' || b.kind === 'p' || b.kind === 'L' ? GRASS : b.kind === 'Y' ? 0xd2a673 : b.kind === 'F' ? PLAZA : 0xc9c3b8;
    flat.origin(b.x, 0, b.z); ground.origin(b.x, 0, b.z); lawn.origin(b.x, 0, b.z);
    flat.box(0xa9a49a, S, top - 0.02, S);
    ground.wall(PAVING, S - 0.5, top - 0.01, S - 0.5);
    if (inner === GRASS) lawn.wall(inner, S - 7, top, S - 7); else ground.wall(inner, S - 7, top, S - 7);
    this.put(ground.mesh(surface('paving')), false);
    this.put(lawn.mesh(surface('grass')), false);

    if (b.kind === 'p') {
      flat.box(PLAZA, 3.4, 0.01, S - 7, 0, top).box(PLAZA, S - 7, 0.012, 3.4, 0, top);
      flat.cylinder(PLAZA, 8, 8, 0.02, 0, top, 0, 28);
    } else if (b.kind === 'L') {
      flat.cylinder(SAND, LAKE_RADIUS + 1.6, LAKE_RADIUS + 1.6, 0.02, 0, top, 0, 36);
      const pond = new THREE.Mesh(new THREE.CircleGeometry(LAKE_RADIUS, 36), this.water);
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(b.x, top + 0.04, b.z);
      this.group.add(pond);
    } else if (b.kind === 'F') {
      flat.cylinder(0xcfc3ae, 6, 6.2, 1, 0, 0, 0, 28);
      flat.cylinder(0x55c4e4, 5.4, 5.4, 0.05, 0, 0.98, 0, 28);
      flat.cylinder(0xcfc3ae, 0.6, 0.9, 3, 0, 0.8, 0).cylinder(0xcfc3ae, 2.4, 1, 0.5, 0, 3.4, 0, 20);
      this.fountain(b.x, b.z);
    } else if (b.kind === 'H') {
      flat.cylinder(0x8d929c, 8, 8, 0.03, 0, top, 18, 32);
      flat.box(0xffffff, 1.3, 0.03, 7, -2, top + 0.02, 18).box(0xffffff, 1.3, 0.03, 7, 2, top + 0.02, 18).box(0xffffff, 3, 0.03, 1.3, 0, top + 0.02, 18);
    } else if (b.kind === 'S') {
      for (let i = 0; i < 6; i++) flat.box([0xf2645a, 0xf5c542, 0x5ab0f2][i % 3], 1.8, 0.02, 1.8, 20, top, -6 + i * 2);
    }
    this.put(flat.mesh(this.plain, false), false);

    const architect = new Architect();
    for (const building of this.layout.buildings) {
      if (Math.abs(building.x - b.x) < BLOCK_HALF && Math.abs(building.z - b.z) < BLOCK_HALF) architect.build(building);
    }
    for (const mesh of architect.meshes()) {
      this.group.add(mesh);
      // Railings and gutters are thinner than a pixel from far away.
      if (mesh.userData.fine) this.fine.push({ mesh, x: b.x, z: b.z });
    }
  }

  private trees() {
    const round = new Batch(), pine = new Batch();
    round.cylinder(0x8a5a3a, 0.22, 0.34, 2.4, 0, 0, 0, 7).add(new THREE.IcosahedronGeometry(1.9, 1), 0x4f9e48, 0, 3.6, 0);
    round.add(new THREE.IcosahedronGeometry(1.3, 1), 0x66b552, 0.9, 4.5, 0.4).add(new THREE.IcosahedronGeometry(1.2, 1), 0x5cab4e, -0.9, 4.2, -0.5);
    pine.cylinder(0x7a4d33, 0.2, 0.3, 1.4, 0, 0, 0, 7);
    for (let i = 0; i < 3; i++) pine.add(new THREE.ConeGeometry(2 - i * 0.45, 2.3, 9), [0x2f7d4f, 0x388a57, 0x429660][i], 0, 2.2 + i * 1.35, 0);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const [batch, isPine] of [[round, false], [pine, true]] as const) {
      const list = this.layout.trees.filter((t) => t.pine === isPine);
      const mesh = new THREE.InstancedMesh(batch.geometry()!, this.plain, list.length);
      list.forEach((t, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0.1, t.z), q.setFromAxisAngle(up, t.x * 7 + t.z), new THREE.Vector3(t.size, t.size, t.size))));
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  private ramps() {
    const tex = canvasTexture(128, 128, (c) => {
      c.fillStyle = '#ffc93c'; c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#e8562a';
      for (const y of [0, 64]) { c.beginPath(); c.moveTo(0, y + 40); c.lineTo(64, y + 6); c.lineTo(128, y + 40); c.lineTo(128, y + 62); c.lineTo(64, y + 28); c.lineTo(0, y + 62); c.fill(); }
    });
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
    const side = new THREE.MeshStandardMaterial({ color: 0x3f6fb0, roughness: 0.8 });
    for (const r of this.layout.ramps) {
      const s = new THREE.Shape([new THREE.Vector2(-r.l / 2, 0), new THREE.Vector2(r.l / 2, 0), new THREE.Vector2(r.l / 2, r.h)]);
      const g = new THREE.Group();
      const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: r.w, bevelEnabled: false }).translate(0, 0, -r.w / 2), side);
      const slope = Math.hypot(r.l, r.h);
      const deck = new THREE.Mesh(new THREE.PlaneGeometry(r.w, slope), top);
      deck.rotation.set(-Math.PI / 2, 0, -Math.PI / 2, 'YXZ');
      const tilt = new THREE.Group();
      tilt.add(deck);
      tilt.rotation.z = Math.atan2(r.h, r.l);
      tilt.position.y = r.h / 2 + 0.03;
      wedge.castShadow = wedge.receiveShadow = deck.receiveShadow = true;
      g.add(wedge, tilt);
      g.position.set(r.x, 0.05, r.z);
      // The wedge climbs towards +x.
      g.rotation.y = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][r.facing];
      this.group.add(g);
    }
  }

  private fountain(x: number, z: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(140 * 3), 3));
    this.spray = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe2f7ff, size: 0.35, transparent: true, opacity: 0.85 }));
    this.spray.position.set(x, 3.9, z);
    this.spray.frustumCulled = false;
    this.group.add(this.spray);
  }

  update(time: number, camera: THREE.Vector3) {
    for (const f of this.fine) f.mesh.visible = Math.hypot(f.x - camera.x, f.z - camera.z) < 200;
    const p = this.spray.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = (time * 0.7 + i / p.count) % 1.25, a = i * 2.39996, out = 1.1 + (i % 7) * 0.28;
      p.setXYZ(i, Math.cos(a) * out * t * 2, 5.2 * t - 6.2 * t * t, Math.sin(a) * out * t * 2);
    }
    p.needsUpdate = true;
  }
}
