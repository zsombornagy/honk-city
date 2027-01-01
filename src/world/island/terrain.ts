import * as THREE from 'three';
import { coast, GRID, HONK_CITY, inRegion, land, placeWaters, planCountry, SEA, townAt, WORLD } from '../plan';
import { type Hole, makeLandMaterial } from './landMaterial';

/** Side of a square of fine ground, and up to which distance it is laid. */
const TILE = 128,
  FINE = 330;
/** Squares of rough ground for the far view, and the distance of their corners. */
const CHUNK = 512,
  ROUGH = 8;
/** The drawn ground lies so much over what the wheels feel; cars are drawn higher too. */
export const DRAWN = 0.06;
/** Fine ground hangs down at its edge, so that there is no gap to the rough ground. */
const SKIRT = 5;

type Corner = (i: number, j: number) => number;
/** Height of the rough ground at a place, and how it is lit: the x and z of its normal. */
type Coarse = (x: number, z: number) => [y: number, nx: number, nz: number];

/** A square of ground from (x, z) to the south-east with `cells` by `cells` squares. */
function makeSquare(x: number, z: number, cells: number, step: number, corner: Corner, skirt: number, coarse?: Coarse) {
  const n = cells + 1,
    i0 = Math.round(x / step),
    j0 = Math.round(z / step),
    rim = skirt ? cells * 4 : 0,
    position = new Float32Array((n * n + rim) * 3),
    normal = new Float32Array((n * n + rim) * 3),
    kinds = new Uint8Array((n * n + rim) * 4),
    // How it looks from far away. The last number is 0, and 1 where a shape does not have this at all.
    melted = coarse && new Float32Array((n * n + rim) * 4);
  let low = Infinity,
    high = -Infinity;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const at = j * n + i,
        px = (i0 + i) * step,
        pz = (j0 + j) * step,
        y = corner(i0 + i, j0 + j);
      low = Math.min(low, y);
      high = Math.max(high, y);
      position.set([px, y + DRAWN, pz], at * 3);
      const nx = corner(i0 + i - 1, j0 + j) - corner(i0 + i + 1, j0 + j),
        nz = corner(i0 + i, j0 + j - 1) - corner(i0 + i, j0 + j + 1),
        l = 1 / Math.hypot(nx, 2 * step, nz);
      normal.set([nx * l, 2 * step * l, nz * l], at * 3);
      kinds.set(
        [inRegion('desert', px, pz) * 255, inRegion('forest', px, pz) * 255, townAt(px, pz) ? 255 : 0, 0],
        at * 4,
      );
      if (melted && coarse) {
        const [far, fx, fz] = coarse(px, pz);
        melted.set([fx, far + DRAWN, fz, 0], at * 4);
      }
    }
  const index: number[] = [];
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const nw = j * n + i;
      index.push(nw, nw + n, nw + n + 1, nw, nw + n + 1, nw + 1);
    }
  if (skirt) {
    // Once around the edge
    const edge: number[] = [];
    for (let i = 0; i < cells; i++) edge.push(i);
    for (let j = 0; j < cells; j++) edge.push(j * n + cells);
    for (let i = cells; i > 0; i--) edge.push(cells * n + i);
    for (let j = cells; j > 0; j--) edge.push(j * n);
    edge.forEach((top, k) => {
      const at = n * n + k,
        next = (k + 1) % edge.length;
      for (let a = 0; a < 3; a++) {
        position[at * 3 + a] = position[top * 3 + a] - (a === 1 ? skirt : 0);
        normal[at * 3 + a] = normal[top * 3 + a];
      }
      for (let a = 0; a < 4; a++) kinds[at * 4 + a] = kinds[top * 4 + a];
      if (melted) for (let a = 0; a < 4; a++) melted[at * 4 + a] = melted[top * 4 + a] - (a === 1 ? skirt : 0);
      index.push(top, edge[next], n * n + next, top, n * n + next, at);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('kinds', new THREE.BufferAttribute(kinds, 4, true));
  if (melted) g.setAttribute('melted', new THREE.BufferAttribute(melted, 4));
  g.setIndex(index);
  const half = (cells * step) / 2,
    mid = new THREE.Vector3(x + half, (low + high) / 2, z + half);
  g.boundingSphere = new THREE.Sphere(mid, Math.hypot(half, half, (high - low) / 2 + skirt));
  return { geometry: g, low, high };
}

/**
 * Real places have narrow brooks and fields on hills. The rough ground is too coarse for them and would stick out through
 * the water and the crops, so it lies lower there.
 */
function lowered(x: number, z: number, y: number): number {
  if (HONK_CITY) return y;
  const w = placeWaters?.water(x, z);
  if (w && w.off < ROUGH) return Math.min(y, w.level - 1);
  return planCountry().taken(x, z) ? y - 0.9 : y;
}

interface Chunk {
  x: number;
  z: number;
  mesh: THREE.Mesh;
  /** Which of its fine squares are laid. */
  open: Set<number>;
}
const PER_CHUNK = CHUNK / TILE,
  ROUGH_PER_TILE = TILE / ROUGH;

/**
 * The ground of the big island: fine squares around the camera, rough ones everywhere else. Where a fine square lies,
 * the rough one gets a hole.
 */
export class Terrain {
  readonly group = new THREE.Group();
  private readonly material: THREE.Material;
  private readonly chunks: Chunk[] = [];
  private readonly tiles = new Map<string, { mesh: THREE.Mesh; x: number; z: number }>();
  /** Squares of nothing but sea. */
  private readonly sunk = new Set<string>();

  constructor(holes: readonly Hole[]) {
    this.material = makeLandMaterial(holes);
  }
  private readonly known = new Map<number, number>();
  /** Lower under roads than the fine ground: from afar the corners are too far apart to follow a road. */
  private readonly rough: Corner = (i, j) => {
    const k = (i + 1000) * 4000 + j + 1000,
      old = this.known.get(k);
    if (old !== undefined) return old;
    const { y, edge } = land.rough(i * ROUGH, j * ROUGH),
      h = lowered(i * ROUGH, j * ROUGH, y - 1.3 * Math.min(1, Math.max(0, (11 - edge) / 6)));
    this.known.set(k, h);
    return h;
  };
  /** The rough ground between its corners. The corners of the fine ground lie on them, or in the middle between two. */
  private readonly coarse: Coarse = (x, z) => {
    const i = Math.floor(x / ROUGH),
      j = Math.floor(z / ROUGH),
      // Both triangles of a square share the line from the north-west to the south-east.
      ends = [
        [i, j],
        [x > i * ROUGH ? i + 1 : i, z > j * ROUGH ? j + 1 : j],
      ],
      sum: [number, number, number] = [0, 0, 0];
    for (const [a, b] of ends) {
      const nx = this.rough(a - 1, b) - this.rough(a + 1, b),
        nz = this.rough(a, b - 1) - this.rough(a, b + 1),
        l = 1 / Math.hypot(nx, 2 * ROUGH, nz);
      sum[0] += this.rough(a, b) / 2;
      sum[1] += (nx * l) / 2;
      sum[2] += (nz * l) / 2;
    }
    return sum;
  };

  /** The rough ground of the whole island, bit by bit. */
  *build(): Generator<number> {
    const all: [number, number][] = [];
    for (let x = Math.floor(WORLD.west / CHUNK) * CHUNK; x < WORLD.east; x += CHUNK)
      for (let z = Math.floor(WORLD.north / CHUNK) * CHUNK; z < WORLD.south; z += CHUNK) all.push([x, z]);
    for (const [i, [x, z]] of all.entries()) {
      const { geometry, high } = makeSquare(x, z, CHUNK / ROUGH, ROUGH, this.rough, 0);
      if (high > SEA - 6) {
        // Room for all squares; how many of them are drawn changes with the holes.
        geometry.setIndex(new THREE.BufferAttribute(new Uint32Array((CHUNK / ROUGH) ** 2 * 6), 1));
        const mesh = new THREE.Mesh(geometry, this.material);
        mesh.receiveShadow = true;
        const chunk = { x, z, mesh, open: new Set<number>() };
        this.chunks.push(chunk);
        this.cut(chunk);
        this.group.add(mesh);
      }
      if (i % 4 === 3) yield (i + 1) / all.length;
    }
  }

  /** Lays fine ground around a point: one square per call, or all of them when somebody was put there `atOnce`. */
  update(x: number, z: number, atOnce: boolean) {
    const reach = Math.ceil(FINE / TILE),
      ci = Math.floor(x / TILE),
      cj = Math.floor(z / TILE),
      away = (tx: number, tz: number) =>
        Math.hypot(Math.max(tx - x, 0, x - tx - TILE), Math.max(tz - z, 0, z - tz - TILE));
    for (const [key, t] of this.tiles)
      if (away(t.x, t.z) > FINE + 40) {
        this.group.remove(t.mesh);
        t.mesh.geometry.dispose();
        this.tiles.delete(key);
        this.open(t.x, t.z, false);
      }
    const wanted: { key: string; x: number; z: number; d: number }[] = [];
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++) {
        const tx = (ci + i) * TILE,
          tz = (cj + j) * TILE,
          key = `${tx},${tz}`,
          d = away(tx, tz);
        if (d < FINE && !this.tiles.has(key) && !this.sunk.has(key)) wanted.push({ key, x: tx, z: tz, d });
      }
    wanted.sort((a, b) => a.d - b.d);
    for (const t of wanted.slice(0, atOnce ? wanted.length : 1)) this.lay(t.key, t.x, t.z);
  }
  private lay(key: string, x: number, z: number) {
    const half = TILE / 2;
    // Far out at sea there is nothing to see.
    if (coast(x + half, z + half) < -170 && !land.roads.near(x + half, z + half, TILE + 20)) {
      this.sunk.add(key);
      return;
    }
    const { geometry } = makeSquare(x, z, TILE / GRID, GRID, (i, j) => land.corner(i, j), SKIRT, this.coarse),
      mesh = new THREE.Mesh(geometry, this.material);
    mesh.receiveShadow = mesh.castShadow = true;
    this.tiles.set(key, { mesh, x, z });
    this.group.add(mesh);
    this.open(x, z, true);
  }
  /** Cuts the hole for a fine square into the rough ground, or closes it. */
  private open(x: number, z: number, open: boolean) {
    const c = this.chunks.find((c) => x >= c.x && x < c.x + CHUNK && z >= c.z && z < c.z + CHUNK);
    if (!c) return;
    const k = ((z - c.z) / TILE) * PER_CHUNK + (x - c.x) / TILE;
    if (open) c.open.add(k);
    else c.open.delete(k);
    this.cut(c);
  }
  private cut(c: Chunk) {
    const cells = CHUNK / ROUGH,
      n = cells + 1,
      index = c.mesh.geometry.index!,
      list = index.array;
    let at = 0;
    for (let j = 0; j < cells; j++)
      for (let i = 0; i < cells; i++) {
        if (c.open.has(Math.floor(j / ROUGH_PER_TILE) * PER_CHUNK + Math.floor(i / ROUGH_PER_TILE))) continue;
        const nw = j * n + i;
        for (const corner of [nw, nw + n, nw + n + 1, nw, nw + n + 1, nw + 1]) list[at++] = corner;
      }
    index.needsUpdate = true;
    c.mesh.geometry.setDrawRange(0, at);
    c.mesh.visible = at > 0;
  }
}
