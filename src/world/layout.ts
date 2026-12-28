import { clamp, makeRng, pick } from '../core/math';

/**
 * The plan of Honk City as plain data: 6 × 6 blocks on a round-cornered island, wide roads between
 * them. No Three.js here, so the plan can be tested.
 */
export const BLOCKS = 6;
export const PITCH = 72;
export const ROAD_HALF = 7;
export const BLOCK_HALF = PITCH / 2 - ROAD_HALF;
export const CITY_HALF = (BLOCKS * PITCH) / 2;
export const ISLAND_HALF = 266;
export const ISLAND_CORNER = 80;
export const KERB = 0.12;
/** Everybody drives on the right, this far from the middle of the road. */
export const LANE = 3.4;

/** Position of road number i (0..BLOCKS), the same for both directions. */
export const roadAt = (i: number) => i * PITCH - CITY_HALF;

// r houses, s shops, t towers, p park, L lake, Y stunt yard, F fountain square,
// P pizzeria, G garage, H hospital, S school, B fire brigade, C police
const PLAN = [
  'rrsrCp',
  'rYstrS',
  'sttFtr',
  'rtPtsr',
  'pGstrL',
  'rrHrBr',
];
export type BlockKind = 'r' | 's' | 't' | 'p' | 'L' | 'Y' | 'F' | 'P' | 'G' | 'H' | 'S' | 'B' | 'C';
export type BuildingKind = 'house' | 'shop' | 'tower' | 'pizzeria' | 'garage' | 'hospital' | 'school' | 'fire' | 'police';
/** 0 faces +z (south), 1 +x (east), 2 -z (north), 3 -x (west) */
export type Facing = 0 | 1 | 2 | 3;

export interface Spot { x: number; z: number; label: string }
export interface Building {
  kind: BuildingKind;
  x: number; z: number;
  /** Width along the street and depth away from it. */
  w: number; d: number; h: number;
  facing: Facing;
  color: number;
  accent: number;
  sign?: string;
  /** Where a car stops for this building. */
  stop: Spot;
}
export interface Ramp { x: number; z: number; facing: Facing; w: number; l: number; h: number }
export type PropKind = 'cone' | 'bin' | 'hydrant' | 'lamp' | 'mailbox' | 'bench' | 'crate' | 'duck' | 'pin';
export interface Prop { kind: PropKind; x: number; z: number; yaw: number }
export interface Tree { x: number; z: number; size: number; pine: boolean }
export interface Block { kind: BlockKind; x: number; z: number; bx: number; bz: number }
export interface Star { x: number; y: number; z: number }

const STREETS_EW = ['Seagull Road', 'Pickle Street', 'Banana Boulevard', 'Noodle Avenue', 'Sock Lane', 'Waffle Way', 'Sandy Toes Road'];
const STREETS_NS = ['Sunset Road', 'Giggle Street', 'Bubble Street', 'Honk Avenue', 'Meatball Street', 'Yawning Lane', 'Sunrise Road'];
const SHOPS = [
  'SOCK SHOP', 'HAT PLANET', 'TOY VOLCANO', 'CAKE CLOUD', 'FISH & CHIMPS', 'MR. BUBBLES', 'BIKE BANANA', 'BOOK NOOK',
  'NOODLE BAR', 'ROBOT REPAIR', 'PET ROCKS', 'WIGS 4 DOGS', 'JELLY LAB', 'LOST PANTS', 'KITE KING', 'DINO DELI',
  'ONE SHOE', 'MOON CHEESE', 'GIANT SPOONS', 'BANANA BANK', 'SLEEPY BEDS', 'MAGIC MOPS', 'FROG HOTEL', 'SOUP OR HAT',
  'BOUNCY GYM', 'UFO PARKING', 'PLANT HUGS', 'SNAIL MAIL', 'UMBRELLAS!', 'CAT CAFE',
];
const HOUSE_COLORS = [0xffd9a0, 0xf7a8a0, 0xa8dcc8, 0xa9cdf0, 0xf5e08c, 0xd8b8ea, 0xffffff, 0xf2b880];
const ROOF_COLORS = [0xb5483a, 0x7d4a3c, 0x44607c, 0x5d6b4c, 0x8c3f5c];
const TOWER_COLORS = [0xf0c8a0, 0x9fc4d8, 0xd98f7a, 0xc9d4b5, 0xe8dcc4, 0x8fa5c4, 0xd9a7b8];

export const dirOf = (f: Facing) => [[0, 1], [1, 0], [0, -1], [-1, 0]][f] as [number, number];

export interface Layout {
  blocks: Block[];
  buildings: Building[];
  ramps: Ramp[];
  props: Prop[];
  trees: Tree[];
  stars: Star[];
  pizzeria: Building;
  garage: Building;
  taxiStand: Spot;
  hospital: Building;
  school: Building;
  fire: Building;
  police: Building;
  park: Spot;
  /** The middle of each set of ten pins. */
  alleys: Point[];
}

function stopFor(bx: number, bz: number, facing: Facing, block: Block, name?: string): Spot {
  const [dx, dz] = dirOf(facing);
  const out = PITCH / 2 - LANE;
  const x = dx ? block.x + dx * out : bx;
  const z = dz ? block.z + dz * out : bz;
  const road = dz ? STREETS_EW[block.bz + (dz > 0 ? 1 : 0)] : STREETS_NS[block.bx + (dx > 0 ? 1 : 0)];
  const along = dz ? x : z;
  const number = Math.round((along + CITY_HALF) / 6) * 2 + (dx + dz > 0 ? 1 : 2);
  return { x, z, label: name ?? `${number} ${road}` };
}

export function makeLayout(): Layout {
  const rng = makeRng(42);
  const blocks: Block[] = [];
  const buildings: Building[] = [];
  const ramps: Ramp[] = [];
  const props: Prop[] = [];
  const trees: Tree[] = [];
  const stars: Star[] = [];
  const shopNames = [...SHOPS];
  let taxiStand: Spot = { x: 0, z: 0, label: 'Taxi stand' };

  const build = (block: Block, kind: BuildingKind, ox: number, oz: number, w: number, d: number, h: number, facing: Facing, color: number, accent: number, sign?: string, label?: string) => {
    const x = block.x + ox, z = block.z + oz;
    const b: Building = { kind, x, z, w, d, h, facing, color, accent, sign, stop: stopFor(x, z, facing, block, label) };
    buildings.push(b);
    return b;
  };
  const tree = (block: Block, ox: number, oz: number, size = 0.8 + rng() * 0.6, pine = rng() < 0.3) =>
    trees.push({ x: block.x + ox, z: block.z + oz, size, pine });
  const prop = (kind: PropKind, x: number, z: number, yaw = rng() * 6.28) => props.push({ kind, x, z, yaw });
  const star = (x: number, z: number, y = 1.3) => stars.push({ x, y, z });

  let pizzeria!: Building, garage!: Building, hospital!: Building, school!: Building, fire!: Building, police!: Building, park!: Spot;
  const alleys: Point[] = [];

  for (let bz = 0; bz < BLOCKS; bz++) {
    for (let bx = 0; bx < BLOCKS; bx++) {
      const kind = PLAN[bz][bx] as BlockKind;
      const block: Block = { kind, bx, bz, x: roadAt(bx) + PITCH / 2, z: roadAt(bz) + PITCH / 2 };
      blocks.push(block);
      const { x, z } = block;

      switch (kind) {
        case 'r':
          for (const [ox, oz, f] of [[-19, -18, 2], [0, -18, 2], [19, -18, 2], [-19, 18, 0], [0, 18, 0], [19, 18, 0], [-19, 0, 3], [19, 0, 1]] as [number, number, Facing][]) {
            build(block, 'house', ox, oz, 9 + rng() * 2, 8 + rng() * 1.5, 3.4 + (rng() < 0.4 ? 2.8 : 0), f, pick(HOUSE_COLORS, rng), pick(ROOF_COLORS, rng));
          }
          tree(block, -6, -5); tree(block, 7, 5);
          for (const ox of [-9.5, 9.5]) for (const oz of [-23, 23]) if (rng() < 0.75) tree(block, ox, oz, 0.7);
          prop('mailbox', x - 25, z + 25, 0);
          prop('bin', x + 9, z - 25);
          break;
        case 's':
          for (const f of [0, 2] as Facing[]) for (const ox of [-18.5, 0, 18.5]) {
            const name = shopNames.splice(Math.floor(rng() * shopNames.length), 1)[0] ?? 'SHOP';
            build(block, 'shop', ox, f === 0 ? 17 : -17, 16, 13, pick([5, 8.5, 12], rng), f, pick(HOUSE_COLORS, rng), pick(ROOF_COLORS, rng), name);
          }
          for (let i = 0; i < 7; i++) prop('crate', x - 20 + rng() * 40, z - 5 + rng() * 10);
          prop('bin', x - 9.3, z + 25); prop('bin', x + 9.3, z - 25);
          prop('bench', x - 9.3, z - 25.5, 0);
          break;
        case 't':
          for (const ox of [-14.5, 14.5]) for (const oz of [-14.5, 14.5]) {
            build(block, 'tower', ox, oz, 17 + rng() * 2, 17 + rng() * 2, 15 + Math.floor(rng() * 8) * 3.2, oz > 0 ? 0 : 2, pick(TOWER_COLORS, rng), pick(ROOF_COLORS, rng));
          }
          for (let i = 0; i < 4; i++) prop('crate', x - 2 + rng() * 4, z - 20 + rng() * 40);
          prop('hydrant', x + 26.5, z + 4); prop('bench', x, z + 26, 0);
          break;
        case 'p':
          park = stopFor(x, z, bz > 2 ? 2 : 0, block, 'Duck park');
          for (let i = 0; i < 20; i++) {
            const a = (i / 20) * Math.PI * 2, r = 15 + rng() * 11;
            if (Math.abs(Math.cos(a)) > 0.12 && Math.abs(Math.sin(a)) > 0.12) tree(block, Math.cos(a) * r, Math.sin(a) * r);
          }
          for (const [ox, oz, yaw] of [[-4, 9, 0], [4, -9, Math.PI], [9, 4, Math.PI / 2]]) prop('bench', x + ox, z + oz, yaw);
          for (let i = 0; i < 5; i++) prop('duck', x - 6 + rng() * 12, z - 6 + rng() * 12);
          break;
        case 'L':
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            tree(block, Math.cos(a) * 25, Math.sin(a) * 25);
          }
          for (let i = 0; i < 6; i++) { const a = rng() * 6.28; prop('duck', x + Math.cos(a) * 20, z + Math.sin(a) * 20); }
          break;
        case 'Y':
          ramps.push({ x: x - 15, z: z - 12, facing: 1, w: 7, l: 10, h: 2.6 });
          ramps.push({ x: x + 15, z: z + 12, facing: 3, w: 7, l: 10, h: 2.6 });
          for (let i = 0; i < 8; i++) { prop('cone', x - 21 + i * 6, z); prop('cone', x - 3 + (i % 4) * 2, z - 18 + Math.floor(i / 4) * 3); }
          for (let i = 0; i < 9; i++) prop('crate', x - 4 + (i % 3) * 1.4, z + 10 + Math.floor(i / 3) * 1.4, 0);
          break;
        case 'F':
          taxiStand = stopFor(x, z, 0, block, 'Taxi stand');
          for (const ox of [-21, 21]) for (const oz of [-21, -7, 7, 21]) tree(block, ox, oz, 0.9, false);
          for (const [ox, oz, yaw] of [[0, 13, 0], [0, -13, Math.PI], [13, 0, Math.PI / 2], [-13, 0, -Math.PI / 2]]) prop('bench', x + ox, z + oz, yaw);
          break;
        case 'P':
          pizzeria = build(block, 'pizzeria', 0, 16, 24, 15, 6, 0, 0xffe2b8, 0xd8402f, 'PIZZA BOING', 'Pizza Boing');
          for (const ox of [-20, 20]) tree(block, ox, 20, 0.8, false);
          for (let i = 0; i < 10; i++) prop('crate', x - 12 + rng() * 24, z - 8 + rng() * 10);
          for (const ox of [-15, 15]) build(block, 'house', ox, -18, 10, 9, 6.2, 2, pick(HOUSE_COLORS, rng), pick(ROOF_COLORS, rng));
          break;
        case 'G':
          garage = build(block, 'garage', 0, 15, 28, 16, 7, 0, 0x5a8fc8, 0xffc93c, 'GREASY GARAGE', 'Greasy Garage');
          for (let i = 0; i < 8; i++) prop('cone', x - 21 + i * 6, z - 14);
          for (let i = 0; i < 6; i++) prop('crate', x + 17 + rng() * 6, z - 4 + rng() * 8);
          break;
        case 'B':
          fire = build(block, 'fire', 0, -14, 28, 16, 7, 2, 0xc8452f, 0xffd23e, 'FIRE STATION', 'Fire station');
          for (const ox of [-20, 20]) { tree(block, ox, 18, 0.9, false); prop('hydrant', x + ox * 1.2, z - 24); }
          for (let i = 0; i < 6; i++) prop('cone', x - 15 + i * 6, z + 10);
          break;
        case 'C':
          police = build(block, 'police', 0, 14, 28, 16, 7, 0, 0xdfe7ef, 0x2456b0, 'POLICE', 'Police station');
          for (const ox of [-20, 20]) tree(block, ox, -18, 0.9, false);
          for (let i = 0; i < 6; i++) prop('cone', x - 15 + i * 6, z - 8);
          break;
        case 'H':
          hospital = build(block, 'hospital', 0, -8, 40, 20, 13, 2, 0xf4f7fa, 0xe04848, 'HOSPITAL', 'Hospital');
          for (const ox of [-22, -11, 11, 22]) tree(block, ox, 20);
          break;
        case 'S':
          school = build(block, 'school', -6, 0, 40, 18, 7.5, 3, 0xf0a860, 0x7c3f34, 'SCHOOL', 'School');
          for (const oz of [-20, -7, 7, 20]) tree(block, 20, oz);
          for (let i = 0; i < 5; i++) prop('duck', x + 12 + rng() * 5, z - 8 + rng() * 16);
          break;
      }

      // One street light per side of the block, standing on the kerb away from the corners.
      for (const [ox, oz, yaw] of [[12, -BLOCK_HALF + 0.9, Math.PI], [-12, BLOCK_HALF - 0.9, 0], [BLOCK_HALF - 0.9, 12, Math.PI / 2], [-BLOCK_HALF + 0.9, -12, -Math.PI / 2]]) {
        prop('lamp', x + ox, z + oz, yaw);
      }
      if (rng() < 0.6) prop('hydrant', x - 26.5, z - 27);
    }
  }

  // Ramps on the four beaches, with a long straight before and after each.
  const beach = (CITY_HALF + ISLAND_HALF) / 2 + 3;
  ramps.push({ x: beach, z: -10, facing: 0, w: 8, l: 12, h: 3.4 });
  ramps.push({ x: -beach, z: 10, facing: 2, w: 8, l: 12, h: 3.4 });
  ramps.push({ x: -10, z: beach, facing: 3, w: 8, l: 12, h: 3.4 });
  ramps.push({ x: 10, z: -beach, facing: 1, w: 8, l: 12, h: 3.4 });
  for (const r of ramps.slice(2)) {
    const [dx, dz] = dirOf(r.facing);
    star(r.x + dx * 17, r.z + dz * 17, 5.4);
  }

  // Ten pins on two beaches, where a long jump ends.
  for (const [side, dir] of [[1, 1], [-1, -1]]) {
    const ax = side * beach, az = dir * 118;
    alleys.push({ x: ax, z: az });
    for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) prop('pin', ax + (i - row / 2) * 1.95, az + (row - 1.5) * 1.7 * dir, 0);
  }

  // Trees around the coast, away from the runways.
  for (let i = 0; i < 90; i++) {
    const side = i % 4, along = (rng() * 2 - 1) * (CITY_HALF - 6);
    const out = rng() < 0.7 ? CITY_HALF + 12 + rng() * 4 : ISLAND_HALF - 8;
    const [x, z] = [[along, out], [out, along], [along, -out], [-out, along]][side];
    trees.push({ x, z, size: 0.8 + rng() * 0.7, pine: rng() < 0.5 });
  }

  // Stars hide behind the houses, in the alleys between towers and in the green.
  const hide: [number, number, number, number][] = [
    [0, 0, 0, 0], [3, 0, 0, 0], [2, 0, 12, 0], [5, 0, 0, 0], [1, 1, 24, 24], [2, 1, -20, 0], [3, 1, 0, 0], [5, 1, 24, 0],
    [1, 2, 0, 0], [3, 2, 15, 15], [4, 2, 0, -14], [2, 3, 0, -6], [0, 4, 0, 0], [1, 4, 0, -5], [5, 4, 22, -22], [2, 5, 0, 14],
  ];
  for (const [bx, bz, ox, oz] of hide) star(roadAt(bx) + PITCH / 2 + ox, roadAt(bz) + PITCH / 2 + oz);

  return { blocks, buildings, ramps, props, trees, stars, pizzeria, garage, taxiStand, hospital, school, fire, police, park, alleys };
}

/** Distance to the shore: negative on land. */
export function shore(x: number, z: number): number {
  const qx = Math.abs(x) - (ISLAND_HALF - ISLAND_CORNER), qz = Math.abs(z) - (ISLAND_HALF - ISLAND_CORNER);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - ISLAND_CORNER;
}

export const LAKE_RADIUS = 17;
const nearestRoad = (v: number) => roadAt(clamp(Math.round((v + CITY_HALF) / PITCH), 0, BLOCKS));
export function onRoad(x: number, z: number): boolean {
  const edge = CITY_HALF + ROAD_HALF;
  if (Math.abs(x) > edge || Math.abs(z) > edge) return false;
  return Math.abs(x - nearestRoad(x)) <= ROAD_HALF || Math.abs(z - nearestRoad(z)) <= ROAD_HALF;
}
export function blockAt(x: number, z: number): BlockKind | undefined {
  return PLAN[Math.floor((z + CITY_HALF) / PITCH)]?.[Math.floor((x + CITY_HALF) / PITCH)] as BlockKind | undefined;
}

export function rampHeight(r: Ramp, x: number, z: number): number {
  const [dx, dz] = dirOf(r.facing);
  const along = (x - r.x) * dx + (z - r.z) * dz + r.l / 2;
  const across = Math.abs((x - r.x) * dz - (z - r.z) * dx);
  return along < 0 || along > r.l || across > r.w / 2 ? 0 : (along / r.l) * r.h;
}

export function makeGround(layout: Layout) {
  const lake = layout.blocks.find((b) => b.kind === 'L')!;
  return {
    height(x: number, z: number) {
      let h = onRoad(x, z) ? 0 : KERB;
      for (const r of layout.ramps) h = Math.max(h, rampHeight(r, x, z));
      return h;
    },
    surface(x: number, z: number): 'road' | 'grass' | 'water' {
      if (onRoad(x, z)) return 'road';
      if (shore(x, z) > 0 || Math.hypot(x - lake.x, z - lake.z) < LAKE_RADIUS) return 'water';
      const kind = blockAt(x, z);
      return kind && !'rpL'.includes(kind) ? 'road' : 'grass';
    },
  };
}

export interface Point { x: number; z: number }
/**
 * The way to drive, along the roads. The road grid has no gaps, so the shortest way between two
 * crossings always has at most one corner.
 */
export function route(from: Point, to: Point, heading?: Point): Point[] {
  const ends = (p: Point) => {
    const rx = nearestRoad(p.x), rz = nearestRoad(p.z);
    const vertical = Math.abs(p.x - rx) < Math.abs(p.z - rz);
    const c = clamp(vertical ? p.z : p.x, -CITY_HALF, CITY_HALF);
    const i = clamp(Math.floor((c + CITY_HALF) / PITCH), 0, BLOCKS - 1);
    const at = (v: number): Point => (vertical ? { x: rx, z: v } : { x: v, z: rz });
    return { snap: at(c), nodes: [at(roadAt(i)), at(roadAt(i + 1))], vertical, line: vertical ? rx : rz, i };
  };
  const a = ends(from), b = ends(to);
  if (a.vertical === b.vertical && a.line === b.line && a.i === b.i) return [from, to];
  let best: Point[] = [], cost = Infinity;
  for (const p of a.nodes) for (const q of b.nodes) {
    const start = Math.hypot(p.x - a.snap.x, p.z - a.snap.z);
    let c = start + Math.abs(p.x - q.x) + Math.abs(p.z - q.z) + Math.hypot(q.x - b.snap.x, q.z - b.snap.z);
    // Prefer going on ahead to turning around.
    if (heading && start > 8 && (p.x - a.snap.x) * heading.x + (p.z - a.snap.z) * heading.z < 0) c += 50;
    if (c >= cost) continue;
    cost = c;
    const corner = a.vertical ? { x: p.x, z: q.z } : { x: q.x, z: p.z };
    best = [from, p, corner, q, to];
  }
  return best.filter((p, i) => i === 0 || Math.hypot(p.x - best[i - 1].x, p.z - best[i - 1].z) > 0.5);
}
export const pathLength = (path: Point[]) =>
  path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.z - path[i].z), 0);
