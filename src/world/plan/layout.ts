import { makeRng } from '../../core/math';
import { BLOCK_KINDS } from './blocks';
import { shelters } from './busStops';
import {
  BLOCK_HALF,
  CITY_HALF,
  directionOf,
  type Facing,
  HEADLANDS,
  ISLAND_HALF,
  LANE,
  PITCH,
  type Point,
  roadAt,
  type Spot,
  shore,
} from './grid';
import { allBlocks } from './map';
import type { Block, Building, Landmarks, Layout, Prop, PropKind, Ramp, Star, Tree } from './types';

const STREETS_EW = [
  'Seagull Road',
  'Pickle Street',
  'Banana Boulevard',
  'Noodle Avenue',
  'Sock Lane',
  'Waffle Way',
  'Sandy Toes Road',
];
const STREETS_NS = [
  'Sunset Road',
  'Giggle Street',
  'Bubble Street',
  'Honk Avenue',
  'Meatball Street',
  'Yawning Lane',
  'Sunrise Road',
];
const SHOPS = [
  'SOCK SHOP',
  'HAT PLANET',
  'TOY VOLCANO',
  'CAKE CLOUD',
  'FISH & CHIMPS',
  'MR. BUBBLES',
  'BIKE BANANA',
  'BOOK NOOK',
  'NOODLE BAR',
  'ROBOT REPAIR',
  'PET ROCKS',
  'WIGS 4 DOGS',
  'JELLY LAB',
  'LOST PANTS',
  'KITE KING',
  'DINO DELI',
  'ONE SHOE',
  'MOON CHEESE',
  'GIANT SPOONS',
  'BANANA BANK',
  'SLEEPY BEDS',
  'MAGIC MOPS',
  'FROG HOTEL',
  'SOUP OR HAT',
  'BOUNCY GYM',
  'UFO PARKING',
  'PLANT HUGS',
  'SNAIL MAIL',
  'UMBRELLAS!',
  'CAT CAFE',
];

/** Where a car stops in front of a point at the side of a block, with the address as its label. */
function stopFor(x: number, z: number, facing: Facing, block: Block, name?: string): Spot {
  const [dx, dz] = directionOf(facing),
    out = PITCH / 2 - LANE;
  const stop = { x: dx ? block.x + dx * out : x, z: dz ? block.z + dz * out : z };
  const street = dz ? STREETS_EW[block.row + (dz > 0 ? 1 : 0)] : STREETS_NS[block.column + (dx > 0 ? 1 : 0)];
  const number = Math.round(((dz ? stop.x : stop.z) + CITY_HALF) / 6) * 2 + (dx + dz > 0 ? 1 : 2);
  return { ...stop, label: name ?? `${number} ${street}` };
}

/** Plans the city: block by block, then the beaches, the coast and the stars. Always gives the same city. */
export function honkCityLayout(): Layout {
  const rng = makeRng(42),
    blocks = allBlocks();
  const buildings: Building[] = [],
    ramps: Ramp[] = [],
    props: Prop[] = [],
    trees: Tree[] = [],
    stars: Star[] = [],
    bowlingAlleys: Point[] = [];
  const landmarks: Partial<Landmarks> = {},
    shopNames = [...SHOPS];
  const addProp = (kind: PropKind, x: number, z: number, yaw = rng() * 6.28) => props.push({ kind, x, z, yaw });
  const star = (x: number, z: number, y = 1.3) => stars.push({ x, y, z });

  for (const block of blocks) {
    const { x, z } = block;
    BLOCK_KINDS[block.kind].plan({
      block,
      rng,
      landmarks,
      build(kind, ox, oz, w, d, h, facing, color, accent, sign, label) {
        const b: Building = {
          kind,
          x: x + ox,
          z: z + oz,
          w,
          d,
          h,
          facing,
          color,
          accent,
          sign,
          stop: stopFor(x + ox, z + oz, facing, block, label),
        };
        buildings.push(b);
        return b;
      },
      tree(ox, oz, size = 0.8 + rng() * 0.6, pine = rng() < 0.3) {
        trees.push({ x: x + ox, z: z + oz, size, pine });
      },
      prop(kind, ox, oz, yaw) {
        addProp(kind, x + ox, z + oz, yaw);
      },
      ramp(r) {
        ramps.push({ ...r, x: x + r.x, z: z + r.z });
      },
      stop: (facing, label) => stopFor(x, z, facing, block, label),
      shopName: () => shopNames.splice(Math.floor(rng() * shopNames.length), 1)[0] ?? 'SHOP',
    });
    // One street light per side of the block, standing on the kerb away from the corners. It does not stand in a driveway.
    const beside = block.kind === 'garage' || block.kind === 'fireStation' ? 14 : 12;
    for (const [ox, oz, yaw] of [
      [beside, -BLOCK_HALF + 0.9, Math.PI],
      [-beside, BLOCK_HALF - 0.9, 0],
      [BLOCK_HALF - 0.9, 12, Math.PI / 2],
      [-BLOCK_HALF + 0.9, -12, -Math.PI / 2],
    ]) {
      addProp('lamp', x + ox, z + oz, yaw);
    }
    if (rng() < 0.6) addProp('hydrant', x - 26.5, z - 27);
  }

  // Ramps on the four beaches, with a long straight before and after each.
  const beach = (CITY_HALF + ISLAND_HALF) / 2 + 3;
  ramps.push({ x: beach, z: -10, facing: 0, w: 8, l: 12, h: 3.4 });
  ramps.push({ x: -beach, z: 10, facing: 2, w: 8, l: 12, h: 3.4 });
  ramps.push({ x: -10, z: beach, facing: 3, w: 8, l: 12, h: 3.4 });
  ramps.push({ x: 10, z: -beach, facing: 1, w: 8, l: 12, h: 3.4 });
  for (const r of ramps.slice(2)) {
    const [dx, dz] = directionOf(r.facing);
    star(r.x + dx * 17, r.z + dz * 17, 5.4);
  }

  // Ten pins on two beaches, where a long jump ends.
  for (const [side, dir] of [
    [1, 1],
    [-1, -1],
  ]) {
    const ax = side * beach,
      az = dir * 118;
    bowlingAlleys.push({ x: ax, z: az });
    for (let row = 0; row < 4; row++)
      for (let i = 0; i <= row; i++) addProp('pin', ax + (i - row / 2) * 1.95, az + (row - 1.5) * 1.7 * dir, 0);
  }

  // Trees around the coast, away from the runways.
  for (let i = 0; i < 90; i++) {
    const side = i % 4,
      along = (rng() * 2 - 1) * (CITY_HALF - 6);
    const out = rng() < 0.7 ? CITY_HALF + 12 + rng() * 4 : ISLAND_HALF - 8;
    const [x, z] = [
      [along, out],
      [out, along],
      [along, -out],
      [-out, along],
    ][side];
    trees.push({ x, z, size: 0.8 + rng() * 0.7, pine: rng() < 0.5 });
  }

  // Stars hide behind the houses, in the alleys between towers and in the green.
  const hide: [number, number, number, number][] = [
    [0, 0, 0, 0],
    [3, 0, 0, 0],
    [2, 0, 12, 0],
    [5, 0, 0, 0],
    [1, 1, 24, 24],
    [2, 1, -20, 0],
    [3, 1, 0, 0],
    [5, 1, 24, 0],
    [1, 2, 0, 0],
    [3, 2, 15, 15],
    [4, 2, 0, -14],
    [2, 3, 0, -6],
    [0, 4, 0, 0],
    [1, 4, 0, -5],
    [5, 4, 22, -22],
    [2, 5, 0, 14],
  ];
  for (const [bx, bz, ox, oz] of hide) star(roadAt(bx) + PITCH / 2 + ox, roadAt(bz) + PITCH / 2 + oz);

  // A small wood on every headland. Its own chance, so that nothing else moves when the coast changes.
  const seeds = makeRng(71);
  for (const h of HEADLANDS) {
    const wood = trees.length + 3 + h.out * 0.2;
    for (let i = 0; i < 300 && trees.length < wood; i++) {
      const a = seeds() * Math.PI * 2,
        r = Math.sqrt(seeds()) * h.reach * 0.75,
        x = h.x + Math.sin(a) * r,
        z = h.z + Math.cos(a) * r;
      // Behind the beach, off the track of the ramps, and never two in the same place
      if (shore(x, z) > -13 || Math.max(Math.abs(x), Math.abs(z)) < ISLAND_HALF - 3) continue;
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 5)) continue;
      trees.push({ x, z, size: 0.8 + seeds() * 0.8, pine: seeds() < 0.35 });
    }
  }

  const found = complete(landmarks),
    { stop } = found.pizzeria;
  props.push(...shelters(blocks, { buildings, props, trees }));
  return {
    blocks,
    buildings,
    ramps,
    props,
    trees,
    stars,
    bowlingAlleys,
    homes: buildings.filter((b) => b.kind === 'house' || b.kind === 'shop' || b.kind === 'tower'),
    // The pizzeria is north of its street, and there one drives to the west.
    start: { x: stop.x + 24, y: 0, z: stop.z, yaw: -Math.PI / 2 },
    ...found,
  };
}

const LANDMARKS: (keyof Landmarks)[] = [
  'pizzeria',
  'garage',
  'hospital',
  'school',
  'fireStation',
  'policeStation',
  'taxiStand',
  'duckPark',
];
function complete(found: Partial<Landmarks>): Landmarks {
  const missing = LANDMARKS.filter((name) => !found[name]);
  if (missing.length) throw new Error(`The map has no ${missing.join(', ')}`);
  return found as Landmarks;
}
