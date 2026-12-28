import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import { surface, TILE } from '../graphics/textures';
import { BLOCK_GROUNDS, PAVING } from './blockGrounds';
import { BUILDINGS } from './buildings';
import { Architect } from './buildings/architect';
import { plain } from './materials';
import {
  BLOCK_HALF,
  BLOCKS,
  type Block,
  CITY_HALF,
  ISLAND_CORNER,
  ISLAND_HALF,
  KERB,
  type Layout,
  PITCH,
  ROAD_HALF,
  roadAt,
} from './plan';
import { makeRamps, makeTrees } from './scenery';

const GRASS = 0x7cc25a,
  SAND = 0xf3dfa8;

function islandShape(grow: number): THREE.Shape {
  const h = ISLAND_HALF + grow,
    r = ISLAND_CORNER + grow,
    s = new THREE.Shape();
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h);
  s.absarc(h - r, -h + r, r, -Math.PI / 2, 0, false);
  s.lineTo(h, h - r);
  s.absarc(h - r, h - r, r, 0, Math.PI / 2, false);
  s.lineTo(-h + r, h);
  s.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-h, -h + r);
  s.absarc(-h + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Beach and meadow: the shape's own coordinates are metres, so the picture is scaled instead. */
function slabMaterial(hex: number) {
  const grass = surface('grass'),
    map = grass.map!.clone(),
    normalMap = grass.normalMap!.clone();
  map.repeat.set(1 / TILE, 1 / TILE);
  normalMap.repeat.copy(map.repeat);
  return new THREE.MeshStandardMaterial({ color: hex, roughness: 1, map, normalMap });
}

/** Draws the plan: sea, island, roads, and block by block what stands on them. */
export class City {
  readonly group = new THREE.Group();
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
    this.group.add(...makeTrees(this.layout), ...makeRamps(this.layout));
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
    const road = new Batch(),
      lines = new Batch();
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
        for (const end of [-1, 1])
          for (let k = -4; k <= 4; k++) {
            const at = mid + end * (BLOCK_HALF - 2.5);
            lines.box(0xf7f3e8, 0.75, 0.02, 2.6, roadAt(i) + k * 1.45, 0.1, at);
            lines.box(0xf7f3e8, 2.6, 0.02, 0.75, at, 0.1, roadAt(i) + k * 1.45);
          }
      }
    }
    for (const [b, material] of [
      [road, surface('asphalt')],
      [lines, plain],
    ] as const) {
      const m = b.mesh(material, false)!;
      m.position.y = -0.02;
      this.group.add(m);
    }
  }

  private block(b: Block) {
    const flat = new Batch(),
      ground = new Batch(),
      lawn = new Batch(),
      { color = GRASS, draw } = BLOCK_GROUNDS[b.kind];
    const size = BLOCK_HALF * 2,
      top = KERB + 0.08;
    flat.origin(b.x, 0, b.z);
    ground.origin(b.x, 0, b.z);
    lawn.origin(b.x, 0, b.z);
    flat.box(0xa9a49a, size, top - 0.02, size);
    ground.wall(PAVING, size - 0.5, top - 0.01, size - 0.5);
    (color === GRASS ? lawn : ground).wall(color, size - 7, top, size - 7);
    this.put(ground.mesh(surface('paving')), false);
    this.put(lawn.mesh(surface('grass')), false);
    draw?.(b, {
      flat,
      top,
      size: size - 7,
      water: this.water,
      add: (o) => this.group.add(o),
      fountain: (x, z) => this.fountain(x, z),
    });
    this.put(flat.mesh(plain, false), false);

    const architect = new Architect();
    for (const building of this.layout.buildings) {
      if (Math.abs(building.x - b.x) < BLOCK_HALF && Math.abs(building.z - b.z) < BLOCK_HALF)
        architect.build(building, BUILDINGS[building.kind]);
    }
    for (const mesh of architect.meshes()) {
      this.group.add(mesh);
      // Railings and gutters are thinner than a pixel from far away.
      if (mesh.userData.fine) this.fine.push({ mesh, x: b.x, z: b.z });
    }
  }

  private fountain(x: number, z: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(140 * 3), 3));
    this.spray = new THREE.Points(
      g,
      new THREE.PointsMaterial({ color: 0xe2f7ff, size: 0.35, transparent: true, opacity: 0.85 }),
    );
    this.spray.position.set(x, 3.9, z);
    this.spray.frustumCulled = false;
    this.group.add(this.spray);
  }

  update(time: number, camera: THREE.Vector3) {
    for (const f of this.fine) f.mesh.visible = Math.hypot(f.x - camera.x, f.z - camera.z) < 200;
    const p = this.spray.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = (time * 0.7 + i / p.count) % 1.25,
        a = i * 2.39996,
        out = 1.1 + (i % 7) * 0.28;
      p.setXYZ(i, Math.cos(a) * out * t * 2, 5.2 * t - 6.2 * t * t, Math.sin(a) * out * t * 2);
    }
    p.needsUpdate = true;
  }
}
