import { pick, type Rng } from '../../core/math';
import type { Facing, Spot } from './grid';
import type { Block, BlockKind, Building, BuildingKind, Landmarks, PropKind, Ramp } from './types';

/** What a block is planned with. Every position is relative to the middle of the block. */
export interface BlockPlanner {
  readonly block: Block;
  /** Seeded: the city is the same for everybody. The order of the calls matters. */
  readonly rng: Rng;
  build(
    kind: BuildingKind,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    facing: Facing,
    color: number,
    accent: number,
    sign?: string,
    label?: string,
  ): Building;
  tree(x: number, z: number, size?: number, pine?: boolean): void;
  prop(kind: PropKind, x: number, z: number, yaw?: number): void;
  ramp(ramp: Ramp): void;
  /** A place at the side of the road for a block without a building. */
  stop(facing: Facing, label: string): Spot;
  /** Each name is used once. */
  shopName(): string;
  readonly landmarks: Partial<Landmarks>;
}
export interface BlockDefinition {
  /** Grass, which slows most cars down. */
  green?: boolean;
  plan(planner: BlockPlanner): void;
}

const HOUSE_COLORS = [0xffd9a0, 0xf7a8a0, 0xa8dcc8, 0xa9cdf0, 0xf5e08c, 0xd8b8ea, 0xffffff, 0xf2b880];
const ROOF_COLORS = [0xb5483a, 0x7d4a3c, 0x44607c, 0x5d6b4c, 0x8c3f5c];
const TOWER_COLORS = [0xf0c8a0, 0x9fc4d8, 0xd98f7a, 0xc9d4b5, 0xe8dcc4, 0x8fa5c4, 0xd9a7b8];
const HOUSE_PLACES: [number, number, Facing][] = [
  [-19, -18, 2],
  [0, -18, 2],
  [19, -18, 2],
  [-19, 18, 0],
  [0, 18, 0],
  [19, 18, 0],
  [-19, 0, 3],
  [19, 0, 1],
];

/** What stands on each kind of block. */
export const BLOCK_KINDS: Record<BlockKind, BlockDefinition> = {
  houses: {
    green: true,
    plan({ rng, build, tree, prop }) {
      for (const [x, z, facing] of HOUSE_PLACES) {
        build(
          'house',
          x,
          z,
          9 + rng() * 2,
          8 + rng() * 1.5,
          3.4 + (rng() < 0.4 ? 2.8 : 0),
          facing,
          pick(HOUSE_COLORS, rng),
          pick(ROOF_COLORS, rng),
        );
      }
      tree(-6, -5);
      tree(7, 5);
      for (const x of [-9.5, 9.5]) for (const z of [-23, 23]) if (rng() < 0.75) tree(x, z, 0.7);
      prop('mailbox', -25, 25, 0);
      prop('bin', 9, -25);
    },
  },
  shops: {
    plan({ rng, build, prop, shopName }) {
      for (const facing of [0, 2] as Facing[])
        for (const x of [-18.5, 0, 18.5]) {
          const name = shopName();
          const shop = build(
            'shop',
            x,
            facing === 0 ? 17 : -17,
            16,
            13,
            pick([5, 8.5, 12], rng),
            facing,
            pick(HOUSE_COLORS, rng),
            pick(ROOF_COLORS, rng),
            name,
          );
          if (x) shop.corner = x > 0 === (facing === 0) ? 1 : 3;
        }
      for (let i = 0; i < 7; i++) prop('crate', -20 + rng() * 40, -5 + rng() * 10);
      prop('bin', -9.3, 25);
      prop('bin', 9.3, -25);
      prop('bench', -9.3, -25.5, 0);
    },
  },
  towers: {
    plan({ rng, build, prop }) {
      for (const x of [-14.5, 14.5])
        for (const z of [-14.5, 14.5]) {
          build(
            'tower',
            x,
            z,
            17 + rng() * 2,
            17 + rng() * 2,
            15 + Math.floor(rng() * 8) * 3.2,
            z > 0 ? 0 : 2,
            pick(TOWER_COLORS, rng),
            pick(ROOF_COLORS, rng),
          );
        }
      for (let i = 0; i < 4; i++) prop('crate', -2 + rng() * 4, -20 + rng() * 40);
      prop('hydrant', 26.5, 4);
      prop('bench', 0, 26, 0);
    },
  },
  park: {
    green: true,
    plan({ block, rng, tree, prop, stop, landmarks }) {
      // There are two parks; the ducks live in the last one.
      landmarks.duckPark = stop(block.row > 2 ? 2 : 0, 'Duck park');
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2,
          r = 15 + rng() * 11;
        // The paths stay free.
        if (Math.abs(Math.cos(a)) > 0.12 && Math.abs(Math.sin(a)) > 0.12) tree(Math.cos(a) * r, Math.sin(a) * r);
      }
      for (const [x, z, yaw] of [
        [-4, 9, 0],
        [4, -9, Math.PI],
        [9, 4, Math.PI / 2],
      ])
        prop('bench', x, z, yaw);
      for (let i = 0; i < 5; i++) prop('duck', -6 + rng() * 12, -6 + rng() * 12);
    },
  },
  lake: {
    green: true,
    plan({ rng, tree, prop }) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        tree(Math.cos(a) * 25, Math.sin(a) * 25);
      }
      for (let i = 0; i < 6; i++) {
        const a = rng() * 6.28;
        prop('duck', Math.cos(a) * 20, Math.sin(a) * 20);
      }
    },
  },
  stuntYard: {
    plan({ prop, ramp }) {
      ramp({ x: -15, z: -12, facing: 1, w: 7, l: 10, h: 2.6 });
      ramp({ x: 15, z: 12, facing: 3, w: 7, l: 10, h: 2.6 });
      for (let i = 0; i < 8; i++) {
        prop('cone', -21 + i * 6, 0);
        prop('cone', -3 + (i % 4) * 2, -18 + Math.floor(i / 4) * 3);
      }
      for (let i = 0; i < 9; i++) prop('crate', -4 + (i % 3) * 1.4, 10 + Math.floor(i / 3) * 1.4, 0);
    },
  },
  fountainSquare: {
    plan({ tree, prop, stop, landmarks }) {
      landmarks.taxiStand = stop(0, 'Taxi stand');
      for (const x of [-21, 21]) for (const z of [-21, -7, 7, 21]) tree(x, z, 0.9, false);
      for (const [x, z, yaw] of [
        [0, 13, 0],
        [0, -13, Math.PI],
        [13, 0, Math.PI / 2],
        [-13, 0, -Math.PI / 2],
      ])
        prop('bench', x, z, yaw);
    },
  },
  pizzeria: {
    plan({ rng, build, tree, prop, landmarks }) {
      landmarks.pizzeria = build('pizzeria', 0, 16, 24, 15, 6, 0, 0xffe2b8, 0xd8402f, 'PIZZA BOING', 'Pizza Boing');
      for (const x of [-20, 20]) tree(x, 20, 0.8, false);
      for (let i = 0; i < 10; i++) prop('crate', -12 + rng() * 24, -8 + rng() * 10);
      for (const x of [-15, 15]) build('house', x, -18, 10, 9, 6.2, 2, pick(HOUSE_COLORS, rng), pick(ROOF_COLORS, rng));
    },
  },
  garage: {
    plan({ rng, build, prop, landmarks }) {
      landmarks.garage = build('garage', 0, 15, 28, 16, 7, 0, 0x5a8fc8, 0xffc93c, 'GREASY GARAGE', 'Greasy Garage');
      for (let i = 0; i < 8; i++) prop('cone', -21 + i * 6, -14);
      for (let i = 0; i < 6; i++) prop('crate', 17 + rng() * 6, -4 + rng() * 8);
    },
  },
  fireStation: {
    plan({ build, tree, prop, landmarks }) {
      landmarks.fireStation = build(
        'fireStation',
        0,
        -14,
        28,
        16,
        7,
        2,
        0xc8452f,
        0xffd23e,
        'FIRE STATION',
        'Fire station',
      );
      for (const x of [-20, 20]) {
        tree(x, 18, 0.9, false);
        prop('hydrant', x * 1.2, -24);
      }
      for (let i = 0; i < 6; i++) prop('cone', -15 + i * 6, 10);
    },
  },
  policeStation: {
    plan({ build, tree, prop, landmarks }) {
      landmarks.policeStation = build(
        'policeStation',
        0,
        14,
        28,
        16,
        7,
        0,
        0xdfe7ef,
        0x2456b0,
        'POLICE',
        'Police station',
      );
      for (const x of [-20, 20]) tree(x, -18, 0.9, false);
      for (let i = 0; i < 6; i++) prop('cone', -15 + i * 6, -8);
    },
  },
  hospital: {
    plan({ build, tree, landmarks }) {
      landmarks.hospital = build('hospital', 0, -8, 40, 20, 13, 2, 0xf4f7fa, 0xe04848, 'HOSPITAL', 'Hospital');
      for (const x of [-22, -11, 11, 22]) tree(x, 20);
    },
  },
  school: {
    plan({ rng, build, tree, prop, landmarks }) {
      landmarks.school = build('school', -6, 0, 40, 18, 7.5, 3, 0xf0a860, 0x7c3f34, 'SCHOOL', 'School');
      for (const z of [-20, -7, 7, 20]) tree(20, z);
      for (let i = 0; i < 5; i++) prop('duck', 12 + rng() * 5, -8 + rng() * 16);
    },
  },
};
