import * as THREE from 'three';
import type { Batch } from '../graphics/batch';
import type { SurfaceKind } from '../graphics/textures';
import type { DecalKind } from './decals';
import { BLOCK_HALF, type Block, type BlockKind, type Point, pondLine } from './plan';

export const PAVING = 0xd9d2c5;
const PLAZA = 0xe8d9bd,
  SAND = 0xf3dfa8,
  CONCRETE = 0xc9c3b8,
  /** Stones on which everybody walks. */
  WORN = 0xbcae97;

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
  /** A flat picture on the ground, such as tracks of tyres. */
  mark(kind: DecalKind, x: number, z: number, w: number, d: number, yaw?: number): void;
  add(object: THREE.Object3D): void;
  fountain(x: number, z: number): void;
}
export interface BlockGround {
  /** Colour inside the pavement. Blocks with grass have none: they get a lawn. */
  color?: number;
  draw?(block: Block, tools: GroundTools): void;
}

/** Smooth concrete from the three doors of a garage down to the road, where the kerb is cut. `front` is the wall, `out` the way to the road. */
function apron({ on, top }: GroundTools, front: number, out: 1 | -1) {
  const long = BLOCK_HALF - Math.abs(front);
  for (const x of [-8.7, 0, 8.7]) {
    on('asphalt').wall(0xd6d2c8, 7.6, 0.02, long, x, top - 0.006, front + (out * long) / 2);
    // Joints on both sides, and the edge where it comes down to the road
    for (const s of [-1, 1])
      on('asphalt').wall(0x8f8b83, 0.12, 0.02, long, x + s * 3.8, top - 0.003, front + (out * long) / 2);
    on('asphalt').wall(0xb9b4a9, 7.6, 0.02, 0.5, x, top - 0.003, out * (BLOCK_HALF - 0.25));
  }
}

/** What lies on the ground of each kind of block, before anything is built on it. */
export const BLOCK_GROUNDS: Record<BlockKind, BlockGround> = {
  houses: {},
  shops: { color: CONCRETE },
  towers: { color: CONCRETE },
  pizzeria: { color: CONCRETE },
  garage: {
    color: CONCRETE,
    draw(_, tools) {
      apron(tools, 23, 1);
      const { mark } = tools;
      // Only the door in the middle is open. Whoever comes out turns to the right.
      mark('skid', 0.1, 25.6, 6.4, 3.5, Math.PI / 2 + 0.1);
      mark('skid', -0.5, 26.2, 5.4, 3.5, Math.PI / 2 - 0.22);
      mark('stain', 0.6, 24.3, 2.6, 2.2);
      mark('stain', -1.2, 26.8, 1.6, 1.8, 2);
    },
  },
  // The same, but swept every day: no tracks, and one long drain across all doors
  fireStation: {
    color: CONCRETE,
    draw(_, tools) {
      apron(tools, -22, -1);
      for (let x = -11.5; x <= 11.6; x += 1.15) tools.mark('drain', x, -24.2, 1.15, 0.62);
    },
  },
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
    draw(b, { on, top, mark, fountain, water, add }) {
      // A darker way from the taxi stand leads around the fountain. The middle stays free.
      const way = new THREE.RingGeometry(7.4, 9.6, 48).rotateX(-Math.PI / 2);
      on('paving')
        .ground(WORN, way, 0, top + 0.012, 0)
        .wall(WORN, 3.2, 0.02, 16.1, 0, top - 0.006, 17.4);
      for (const x of [-1.75, 1.75]) on('paving').wall(0x9d9384, 0.18, 0.02, 15.6, x, top - 0.003, 17.7);
      // Where people wait for a taxi, and where the wind throws the water of the fountain
      mark('stain', -2.6, 23.4, 3.4, 2.4);
      mark('stain', 2.2, 24, 3, 2, 1.3);
      mark('drain', 0, 10.2, 0.9, 0.9);
      mark('leaves', -6.9, -6.4, 2, 2.6, 0.7);
      mark('leaves', 15.5, 5.5, 2.2, 3, 2.1);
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
    draw(_, { on, flat, top, mark }) {
      const line = (x: number, z: number, w: number, d: number, color = 0xf7f3e8) =>
        flat.box(color, w, 0.02, d, x, top, z);
      for (let i = 0; i < 6; i++) line(20, -6 + i * 2, 1.8, 1.8, [0xf2645a, 0xf5c542, 0x5ab0f2][i % 3]);
      // The way from the street to the door
      on('paving').wall(WORN, 10.6, 0.02, 3.4, -20.2, top - 0.006, 0);
      // A court for games, with a circle in the middle and two goals. The south of the yard stays empty, for running.
      flat.box(0x7fae8a, 11, 0.012, 15, 11.5, top, -15.2);
      for (const s of [-1, 1]) {
        line(11.5 + s * 5.4, -15.2, 0.12, 14.9);
        line(11.5, -15.2 + s * 7.4, 10.9, 0.12);
        line(11.5, -15.2 + s * 5.6, 4.4, 0.12);
        for (const e of [-1, 1]) line(11.5 + e * 2.2, -15.2 + s * 6.5, 0.12, 1.8);
      }
      line(11.5, -15.2, 10.8, 0.12);
      flat.ground(0xf7f3e8, new THREE.RingGeometry(1.5, 1.62, 32).rotateX(-Math.PI / 2), 11.5, top + 0.022, -15.2);
      // Hopscotch. On the third square everybody lands, so its chalk is nearly gone.
      const squares = [[0], [0], [-0.5, 0.5], [0], [-0.5, 0.5], [0]];
      squares.forEach((row, i) => {
        for (const x of row) {
          const chalk = i === 2 && x > 0 ? 0xcfc9bd : 0xfdfdf8;
          for (const s of [-1, 1]) {
            line(8 + x, 10 + i + s * 0.46, 0.96, 0.06, chalk);
            line(8 + x + s * 0.46, 10 + i, 0.06, 0.92, chalk);
          }
        }
      });
      mark('leaves', 23, 21, 2.4, 3, 0.5);
    },
  },
};
