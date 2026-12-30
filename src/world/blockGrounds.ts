import * as THREE from 'three';
import type { Batch } from '../graphics/batch';
import type { SurfaceKind } from '../graphics/textures';
import { type Block, type BlockKind, type Point, pondLine } from './plan';

export const PAVING = 0xd9d2c5;
const PLAZA = 0xe8d9bd,
  SAND = 0xf3dfa8,
  CONCRETE = 0xc9c3b8;

const shapeOf = (points: Point[]) =>
  new THREE.ShapeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(p.x, -p.z))));

export interface GroundTools {
  /** Flat coloured shapes, relative to the middle of the block. */
  flat: Batch;
  /** The same, with the surface of paving, sand and so on. */
  on(kind: SurfaceKind): Batch;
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
    draw(_, { on, top, size }) {
      on('paving')
        .wall(PLAZA, 3.4, 0.01, size, 0, top)
        .wall(PLAZA, size, 0.012, 3.4, 0, top)
        .ground(PLAZA, new THREE.CylinderGeometry(8, 8, 0.02, 40), 0, top + 0.01, 0);
    },
  },
  lake: {
    draw(b, { on, top, water, add }) {
      on('sand').ground(SAND, shapeOf(pondLine(1.6)).rotateX(-Math.PI / 2), 0, top + 0.02, 0);
      const pond = new THREE.Mesh(shapeOf(pondLine()), water);
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(b.x, top + 0.04, b.z);
      add(pond);
    },
  },
  fountainSquare: {
    color: PLAZA,
    draw(b, { on, fountain, water, add }) {
      const turned = (points: [number, number][]) =>
        new THREE.LatheGeometry(
          points.map(([x, y]) => new THREE.Vector2(x, y)),
          48,
        );
      const rim: [number, number][] = [
        [6.25, 0.1],
        [6.25, 0.3],
        [6.02, 0.36],
        [5.98, 0.82],
        [6.2, 0.9],
        [6.2, 1.02],
        [5.4, 1.02],
        [5.35, 0.4],
      ];
      const foot: [number, number][] = [
        [1.25, 0.3],
        [1.2, 1.1],
        [0.75, 1.3],
        [0.5, 1.9],
        [0.62, 2.6],
        [0.45, 3.2],
        [1.2, 3.5],
        [2.45, 3.75],
        [2.5, 3.9],
        [2.35, 3.9],
        [0.4, 3.55],
        [0.3, 4.3],
        [0.0, 4.4],
      ];
      on('stucco').add(turned(rim), 0xd6c9b2).add(turned(foot), 0xd6c9b2);
      for (const [r, y] of [
        [5.42, 0.8],
        [2.3, 3.82],
      ]) {
        const pool = new THREE.Mesh(new THREE.CircleGeometry(r, 40), water);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(b.x, y, b.z);
        add(pool);
      }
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
