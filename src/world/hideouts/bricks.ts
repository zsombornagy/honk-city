import * as THREE from 'three';
import { makeRng, pick } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { HIDEOUTS, land } from '../plan';
import { type Block, type BlockShape, LooseBlocks } from './looseBlocks';

/** Metres from knob to knob. A toy, but for giants. */
export const KNOB = 0.6;
const HIGH = 0.72;
export const TOY_COLORS = [0xe8402f, 0x2f6fd6, 0xffc928, 0x3aa655, 0xf47b20, 0xf4f4f0];
/** Shiny like something that a child has played with for years. */
export const toy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32 });

/** Knobs on top of something that is `nx` by `nz` knobs large. */
export function knobs(b: Batch, color: number, nx: number, nz: number, x: number, y: number, z: number, pitch = KNOB) {
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++)
      b.cylinder(
        color,
        pitch * 0.3,
        pitch * 0.3,
        pitch * 0.2,
        x + (i - (nx - 1) / 2) * pitch,
        y,
        z + (j - (nz - 1) / 2) * pitch,
        8,
      );
  return b;
}
/** A brick around its middle. White, because each one gets its own colour. */
function brick(nx: number, nz: number): BlockShape {
  const size = { w: nx * KNOB, h: HIGH, d: nz * KNOB },
    b = new Batch().soft(0xffffff, size.w - 0.02, HIGH - 0.02, size.d - 0.02, 0, -HIGH / 2, 0, 0.04);
  return { geometry: knobs(b, 0xffffff, nx, nz, 0, HIGH / 2 - 0.02, 0).geometry()!, size };
}
const LONG = 4 * KNOB;

/** Walls, towers and a gate, as somebody would build them on the floor of a big room. */
function plan(): Block[] {
  const rng = makeRng(77),
    all: Block[] = [],
    { x: mx, z: mz } = HIDEOUTS.bricks;
  const wall = (x: number, z: number, yaw: number, bricks: number, rows: number, colors = TOY_COLORS) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    // The ground is not quite flat: the lowest row stands where it is lowest.
    const floor = Math.min(
      ...[-0.5, 0, 0.5].map((k) => land.drawn(x + c * LONG * bricks * k, z - s * LONG * bricks * k)),
    );
    for (let row = 0; row < rows; row++) {
      // Every second row is moved by half a brick and has half bricks at its ends.
      const odd = row % 2;
      for (let i = 0; i < bricks + odd; i++) {
        const half = odd && (i === 0 || i === bricks),
          along = half ? (i ? 1 : -1) * (LONG * bricks * 0.5 - LONG / 4) : (i - (bricks - 1 + odd) / 2) * LONG;
        all.push({
          shape: half ? 'small' : 'long',
          color: pick(colors, rng),
          x: x + c * along,
          y: floor + row * HIGH,
          z: z - s * along,
          yaw,
        });
      }
    }
  };
  const tower = (x: number, z: number, rows: number, color: number) => {
    const floor = land.drawn(x, z);
    for (let row = 0; row < rows; row++)
      for (const side of [-1, 1]) {
        const turned = row % 2 === 1;
        all.push({
          shape: 'long',
          color: row === rows - 1 ? 0xffc928 : color,
          x: x + (turned ? side * KNOB : 0),
          y: floor + row * HIGH,
          z: z + (turned ? 0 : side * KNOB),
          yaw: turned ? Math.PI / 2 : 0,
        });
      }
  };
  // Straight ahead when one comes from the town
  wall(mx, mz - 9, 0, 4, 5);
  wall(mx - 11, mz + 1, Math.PI / 2, 4, 4);
  wall(mx + 11, mz + 2, Math.PI / 2, 4, 4);
  wall(mx - 1, mz + 5, 0.35, 3, 6);
  tower(mx - 8, mz - 11, 9, 0xe8402f);
  tower(mx + 8, mz - 11, 9, 0x2f6fd6);
  tower(mx + 6, mz + 13, 7, 0x3aa655);
  tower(mx - 7, mz + 13, 6, 0xf47b20);
  return all;
}
export const makeBricks = () =>
  new LooseBlocks(plan(), { long: brick(4, 2), small: brick(2, 2) }, toy, HIDEOUTS.bricks);
