import * as THREE from 'three';
import type { Batch } from '../graphics/batch';
import { type Block, type BlockKind, LAKE_RADIUS } from './plan';

export const PAVING = 0xd9d2c5;
const PLAZA = 0xe8d9bd,
  SAND = 0xf3dfa8,
  CONCRETE = 0xc9c3b8;

export interface GroundTools {
  /** Flat coloured shapes, relative to the middle of the block. */
  flat: Batch;
  /** Height of the ground. */
  top: number;
  /** Side of the area inside the pavement. */
  size: number;
  water: THREE.Material;
  add(object: THREE.Object3D): void;
  fountain(x: number, z: number): void;
}
export interface BlockGround {
  /** Colour inside the pavement. Blocks with grass have none: they get a lawn. */
  color?: number;
  draw?(block: Block, tools: GroundTools): void;
}

/** What lies on the ground of each kind of block, before anything is built on it. */
export const BLOCK_GROUNDS: Record<BlockKind, BlockGround> = {
  houses: {},
  shops: { color: CONCRETE },
  towers: { color: CONCRETE },
  pizzeria: { color: CONCRETE },
  garage: { color: CONCRETE },
  fireStation: { color: CONCRETE },
  policeStation: { color: CONCRETE },
  stuntYard: { color: 0xd2a673 },
  park: {
    draw(_, { flat, top, size }) {
      flat.box(PLAZA, 3.4, 0.01, size, 0, top).box(PLAZA, size, 0.012, 3.4, 0, top);
      flat.cylinder(PLAZA, 8, 8, 0.02, 0, top, 0, 28);
    },
  },
  lake: {
    draw(b, { flat, top, water, add }) {
      flat.cylinder(SAND, LAKE_RADIUS + 1.6, LAKE_RADIUS + 1.6, 0.02, 0, top, 0, 36);
      const pond = new THREE.Mesh(new THREE.CircleGeometry(LAKE_RADIUS, 36), water);
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(b.x, top + 0.04, b.z);
      add(pond);
    },
  },
  fountainSquare: {
    color: PLAZA,
    draw(b, { flat, fountain }) {
      flat.cylinder(0xcfc3ae, 6, 6.2, 1, 0, 0, 0, 28);
      flat.cylinder(0x55c4e4, 5.4, 5.4, 0.05, 0, 0.98, 0, 28);
      flat.cylinder(0xcfc3ae, 0.6, 0.9, 3, 0, 0.8, 0).cylinder(0xcfc3ae, 2.4, 1, 0.5, 0, 3.4, 0, 20);
      fountain(b.x, b.z);
    },
  },
  hospital: {
    color: CONCRETE,
    // A place for a helicopter to land.
    draw(_, { flat, top }) {
      flat.cylinder(0x8d929c, 8, 8, 0.03, 0, top, 18, 32);
      flat
        .box(0xffffff, 1.3, 0.03, 7, -2, top + 0.02, 18)
        .box(0xffffff, 1.3, 0.03, 7, 2, top + 0.02, 18)
        .box(0xffffff, 3, 0.03, 1.3, 0, top + 0.02, 18);
    },
  },
  school: {
    color: CONCRETE,
    draw(_, { flat, top }) {
      for (let i = 0; i < 6; i++) flat.box([0xf2645a, 0xf5c542, 0x5ab0f2][i % 3], 1.8, 0.02, 1.8, 20, top, -6 + i * 2);
    },
  },
};
