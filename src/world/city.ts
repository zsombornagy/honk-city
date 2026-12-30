import * as THREE from 'three';
import { Batch, paint } from '../graphics/batch';
import { type SurfaceKind, surface, TILE } from '../graphics/textures';
import { BLOCK_GROUNDS, PAVING } from './blockGrounds';
import { BUILDINGS } from './buildings';
import { Architect } from './buildings/architect';
import { Decals } from './decals';
import { CITY_LAWNS, GrassField, grassMap } from './grassField';
import { makeGreenery, moveLeaves } from './greenery';
import { Island } from './island';
import type { Owner } from './looseThings';
import { plain } from './materials';
import { BLOCK_HALF, type Block, HONK_CITY, ISLAND_CORNER, ISLAND_HALF, KERB, type Layout, planGardens } from './plan';
import { makeRoads } from './roads';
import { makeRamps, makeRocks } from './scenery';
import { dropMaterial, makeWater, moveWater } from './water';

const GRASS = 0x83ab5c,
  SAND = 0xeed9a4,
  PATH = 0xcabfae;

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

/** The meadow ends where the wind lets it, not along a ruler. */
function wavy(shape: THREE.Shape): THREE.Shape {
  const points = shape.getSpacedPoints(700);
  return new THREE.Shape(
    points.map((p, i) => {
      const a = (i / 700) * Math.PI * 2,
        out = Math.sin(a * 41) * 0.5 + Math.sin(a * 97 + 2) * 0.45 + Math.sin(a * 17 + 1) * 0.7;
      return p.clone().multiplyScalar(1 + out / p.length());
    }),
  );
}

/** Draws the plan: sea, island, roads, and block by block what stands on them. */
export class City {
  readonly group = new THREE.Group();
  private readonly pond = makeWater('pond');
  private readonly decals = new Decals();
  private readonly gardens;
  /** The lawns of Honk City. */
  private readonly grass?: GrassField;
  readonly island = new Island();
  /** Whoever draws what a car can knock away. */
  readonly loose: Owner[] = [...this.island.loose];
  private spray?: THREE.Points;
  private readonly fine: { mesh: THREE.Object3D; x: number; z: number }[] = [];

  constructor(readonly layout: Layout) {
    this.gardens = planGardens(layout);
    if (HONK_CITY) this.grass = new GrassField(grassMap(layout, this.gardens), CITY_LAWNS);
  }

  /** Builds the city bit by bit and reports how far it is, so that the loading screen can move. */
  *build(): Generator<number> {
    this.sea();
    if (!HONK_CITY) {
      yield* this.island.build();
      this.group.add(this.island.group);
      return;
    }
    this.terrain();
    this.group.add(...makeRoads(this.decals));
    yield 0;
    for (const [i, b] of this.layout.blocks.entries()) {
      this.block(b);
      if (i % 3 === 2) yield ((i + 1) / this.layout.blocks.length) * 0.6;
    }
    for (const done of this.island.build()) yield 0.6 + done * 0.4;
    this.group.add(this.island.group);
    this.put(this.decals.mesh(), false);
    if (this.grass) this.group.add(this.grass.mesh);
    const { meshes, trees } = makeGreenery(this.layout, this.gardens);
    this.loose.push(trees);
    this.group.add(...meshes, ...makeRamps(this.layout), makeRocks());
  }

  private put(mesh: THREE.Mesh | undefined, shadow = true) {
    if (!mesh) return;
    mesh.castShadow = shadow;
    this.group.add(mesh);
  }
  private slab(shape: THREE.Shape, y: number, hex: number, kind: SurfaceKind) {
    const g = paint(new THREE.ShapeGeometry(shape, 24), hex),
      uv = g.attributes.uv;
    // The shape's own coordinates are metres.
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE, uv.getY(i) / TILE);
    const m = new THREE.Mesh(g, surface(kind));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.receiveShadow = true;
    this.group.add(m);
  }

  private sea() {
    const sea = new THREE.Mesh(new THREE.CircleGeometry(6000, 64), makeWater('sea'));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.9;
    this.group.add(sea);
  }
  private terrain() {
    this.slab(islandShape(5), -0.55, 0xc9b27c, 'sand');
    this.slab(islandShape(0), 0.02, SAND, 'sand');
    this.slab(wavy(islandShape(-12)), 0.06, GRASS, 'grass');
  }

  private block(b: Block) {
    const flat = new Batch().origin(b.x, 0, b.z),
      grounds = new Map<SurfaceKind, Batch>(),
      { color = GRASS, draw } = BLOCK_GROUNDS[b.kind];
    const size = BLOCK_HALF * 2,
      top = KERB + 0.08;
    const on = (kind: SurfaceKind) => {
      const known = grounds.get(kind) ?? new Batch().origin(b.x, 0, b.z);
      grounds.set(kind, known);
      return known;
    };
    on('paving').wall(0xa39e94, size, top - 0.02, size);
    on('paving').wall(PAVING, size - 0.5, top - 0.01, size - 0.5);
    on(color === GRASS ? 'grass' : 'paving').wall(color, size - 7, top, size - 7);
    draw?.(b, {
      flat,
      on,
      top,
      size: size - 7,
      water: this.pond,
      add: (o) => this.group.add(o),
      fountain: (x, z) => this.fountain(x, z),
    });
    for (const p of this.gardens.paths)
      if (Math.abs(p.x - b.x) < BLOCK_HALF && Math.abs(p.z - b.z) < BLOCK_HALF)
        on('paving').wall(PATH, p.w, 0.02, p.d, p.x - b.x, top - 0.005, p.z - b.z, 3.2);
    for (const [kind, batch] of grounds) this.put(batch.mesh(surface(kind)), false);
    this.put(flat.mesh(plain, false), false);

    const architect = new Architect();
    for (const building of this.layout.buildings) {
      if (Math.abs(building.x - b.x) < BLOCK_HALF && Math.abs(building.z - b.z) < BLOCK_HALF) {
        architect.build(building, BUILDINGS[building.kind]);
        this.decals.shade(
          building.x,
          top + 0.008,
          building.z,
          building.w,
          building.d,
          1.7,
          (building.facing * Math.PI) / 2,
        );
      }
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
    this.spray = new THREE.Points(g, dropMaterial(0.26));
    this.spray.position.set(x, 3.9, z);
    this.spray.frustumCulled = false;
    this.group.add(this.spray);
  }

  update(time: number, camera: THREE.Vector3, car: { x: number; y: number; z: number; yaw: number }) {
    moveWater(time);
    moveLeaves(time, car);
    this.grass?.update(time, camera);
    this.island.update(camera, time);
    for (const f of this.fine) f.mesh.visible = Math.hypot(f.x - camera.x, f.z - camera.z) < 200;
    if (!this.spray) return;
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
