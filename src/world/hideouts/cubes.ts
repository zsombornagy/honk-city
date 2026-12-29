import * as THREE from 'three';
import { makeRng, type Rng } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { plain } from '../materials';
import { HIDEOUTS, land } from '../plan';
import { type Block, type BlockShape, LooseBlocks } from './looseBlocks';

const MEADOW = [0x7fb557, 0x88bf5e, 0x76ab50],
  EARTH = [0x9a6d48, 0x8e633f],
  ROCK = [0x9a9ea6, 0x8d9199],
  BARK = [0x7a5536, 0x6f4c2f],
  LEAVES = [0x4f9a4c, 0x5aa655, 0x468c45],
  BLOSSOM = [0xf5a3c0, 0xf7b4cc, 0xee93b4];
export const GEM = 0x6ff0ff;
/** Clouds are white from below as well. */
const cloud = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 1,
  emissive: 0x9aa4b4,
  emissiveIntensity: 0.55,
});
/** Whoever built this had only cubes. */
const matt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });

const cube: BlockShape = {
  geometry: new Batch().box(0xffffff, 0.98, 0.98, 0.98, 0, -0.49, 0).geometry()!,
  size: { w: 1, h: 1, d: 1 },
};
const { x: MX, z: MZ } = HIDEOUTS.cubes;
const some = (all: number[], rng: Rng) => all[Math.floor(rng() * all.length)];

/** The hill with something in the middle that is not a stone, and the trees. */
function plan(): { blocks: Block[]; gem: Block } {
  const rng = makeRng(31),
    all: Block[] = [];
  const put = (x: number, up: number, z: number, colors: number[], floor: number): Block => {
    const block = { shape: 'cube', color: some(colors, rng), x, y: floor + up, z, yaw: 0 };
    all.push(block);
    return block;
  };
  const hill = (x: number, z: number, layers: number) => {
    const floor = land.drawn(x, z) - 0.1;
    for (let up = 0; up < layers; up++) {
      const r = layers - up - 1;
      for (let i = -r; i <= r; i++)
        for (let j = -r; j <= r; j++) {
          if (Math.abs(i) + Math.abs(j) > r + 1) continue;
          // Grass on top, earth below, and stone inside
          const top = Math.max(Math.abs(i), Math.abs(j), Math.abs(i) + Math.abs(j) - 1) === r;
          put(x + i, up, z + j, top ? (up === layers - 1 || rng() < 0.7 ? MEADOW : EARTH) : ROCK, floor);
        }
    }
    return floor;
  };
  const tree = (x: number, z: number, trunk: number, leaves: number[]) => {
    const floor = land.drawn(x, z) - 0.1;
    for (let up = 0; up < trunk; up++) put(x, up, z, BARK, floor);
    const middle = put(x, trunk, z, leaves, floor);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        if (i || j) put(x + i, trunk, z + j, leaves, floor).heldBy = middle;
        if (!i || !j) put(x + i, trunk + 1, z + j, leaves, floor);
      }
    put(x, trunk + 2, z, leaves, floor);
  };
  hill(MX + 9, MZ - 8, 3);
  hill(MX - 11, MZ + 7, 3);
  const floor = hill(MX, MZ, 4);
  const gem = all.find((b) => b.x === MX && b.z === MZ && Math.abs(b.y - floor - 1) < 0.01)!;
  gem.color = GEM;
  tree(MX - 9, MZ - 9, 3, LEAVES);
  tree(MX - 13, MZ - 3, 2, BLOSSOM);
  tree(MX + 13, MZ + 2, 3, LEAVES);
  tree(MX + 8, MZ + 10, 3, BLOSSOM);
  tree(MX - 3, MZ + 13, 2, LEAVES);
  tree(MX + 3, MZ - 14, 3, LEAVES);
  return { blocks: all, gem };
}

/** Pigs and sheep, if one only has cubes. They look along +z. */
function animal(kind: 'pig' | 'sheep') {
  const b = new Batch(),
    [body, face, leg] = kind === 'pig' ? [0xf2a0a8, 0xf2a0a8, 0xe08a94] : [0xf4f2ea, 0xe6c9a8, 0xe6c9a8];
  const fat = kind === 'pig' ? 0.8 : 1;
  b.box(body, fat, fat * 0.8, 1.3, 0, 0.42, 0);
  b.box(face, 0.62, 0.62, 0.5, 0, 0.72, 0.85);
  if (kind === 'pig') b.box(0xd9707c, 0.32, 0.2, 0.1, 0, 0.84, 1.13);
  else b.box(body, 0.7, 0.26, 0.42, 0, 1.24, 0.8);
  for (const s of [-1, 1]) {
    b.box(0xffffff, 0.14, 0.14, 0.04, s * 0.22, 1.06, 1.1).box(0x26262c, 0.08, 0.14, 0.05, s * 0.18, 1.06, 1.105);
    for (const e of [-1, 1]) b.box(leg, 0.24, 0.44, 0.24, s * (fat / 2 - 0.14), 0, e * 0.45);
  }
  return b.mesh(plain)!;
}

interface Hopper {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  /** Seconds that it still runs away. */
  scared: number;
}

/** A corner of the world that somebody built out of nothing but cubes. */
export class Cubes {
  readonly group = new THREE.Group();
  readonly blocks: LooseBlocks;
  private readonly animals: Hopper[] = [];
  private readonly clouds: THREE.Mesh;
  onGem: () => void = () => {};

  constructor() {
    const { blocks, gem } = plan();
    this.blocks = new LooseBlocks(blocks, { cube }, matt, HIDEOUTS.cubes);
    this.group.add(this.blocks.group);
    const sky = new Batch(),
      rng = makeRng(5);
    for (let n = 0; n < 4; n++) {
      const x = (rng() - 0.5) * 34,
        z = (rng() - 0.5) * 34;
      for (let i = 0; i < 5; i++)
        sky.box(
          0xffffff,
          2 + Math.floor(rng() * 3),
          1,
          2 + Math.floor(rng() * 3),
          x + i * 1.5,
          13 + n + (i % 2),
          z + (i % 3),
        );
    }
    this.clouds = sky.mesh(cloud, false)!;
    this.clouds.position.set(MX, land.drawn(MX, MZ), MZ);
    this.group.add(this.clouds);
    for (let i = 0; i < 6; i++) {
      const mesh = animal(i % 2 ? 'pig' : 'sheep'),
        a = i * 1.1 + 0.4;
      this.group.add(mesh);
      this.animals.push({
        mesh,
        x: MX + Math.sin(a) * 7,
        z: MZ + Math.cos(a) * 7,
        yaw: a * 2,
        phase: i * 1.7,
        scared: 0,
      });
    }
    this.isGem = (b) => b === gem;
    this.animate(0, 0);
  }
  /** Whether this is the block that is not a stone. */
  readonly isGem: (b: Block) => boolean;

  /** Everybody near a horn runs around. */
  honk(x: number, z: number) {
    for (const a of this.animals) if (Math.hypot(a.x - x, a.z - z) < 25) a.scared = 3;
  }
  animate(dt: number, time: number, car?: { x: number; z: number }) {
    this.clouds.position.x = MX + Math.sin(time * 0.05) * 5;
    for (const a of this.animals) {
      a.scared = Math.max(0, a.scared - dt);
      const near = car && Math.hypot(a.x - car.x, a.z - car.z);
      if (car && near !== undefined && near < 5) {
        a.yaw = Math.atan2(a.x - car.x, a.z - car.z);
        a.scared = Math.max(a.scared, 1.2);
      }
      const home = Math.hypot(a.x - MX, a.z - MZ),
        // They stand, look, and go on; in between they turn round before they get lost.
        walks = a.scared > 0 || Math.sin(time * 0.6 + a.phase) > 0.2,
        speed = a.scared > 0 ? 6 : walks ? 0.9 : 0;
      if (home > 17 && !(near !== undefined && near < 5)) a.yaw = Math.atan2(MX - a.x, MZ - a.z);
      else a.yaw += Math.sin(time * 0.37 + a.phase * 3) * dt * 0.6;
      a.x += Math.sin(a.yaw) * speed * dt;
      a.z += Math.cos(a.yaw) * speed * dt;
      const hop = speed
        ? Math.abs(Math.sin(time * (a.scared > 0 ? 11 : 6) + a.phase)) * (a.scared > 0 ? 0.5 : 0.12)
        : 0;
      a.mesh.position.set(a.x, land.drawn(a.x, a.z) + hop, a.z);
      a.mesh.rotation.y = a.yaw;
    }
  }
}
