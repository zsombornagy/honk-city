import * as THREE from 'three';
import { makeRng, type Rng } from '../core/math';
import { Batch } from '../graphics/batch';

const WOOD = 0xb07c4a,
  DARK_WOOD = 0x7d5430,
  ROPE = 0xd8c08a;
/** How much room a load has on the waggon, in metres: across, and along the train. */
export const LOAD = { wide: 2.3, long: 3.4 };

/** A flat bed of planks with feet, so that a hook and a fork find something to hold. */
function pallet(b: Batch) {
  for (const x of [-0.95, 0, 0.95]) b.box(DARK_WOOD, 0.16, 0.14, LOAD.long, x, 0, 0);
  for (let i = 0; i < 9; i++) b.box(i % 3 ? WOOD : 0xa06f42, LOAD.wide, 0.05, 0.34, 0, 0.14, (i - 4) * 0.38);
}
/** A box without a lid, from planks with gaps. */
function crate(b: Batch, h: number) {
  const { wide, long } = LOAD,
    planks = Math.round(h / 0.24);
  for (let i = 0; i < planks; i++)
    for (const s of [-1, 1]) {
      const color = (i + (s > 0 ? 1 : 0)) % 2 ? WOOD : 0xbd8a56;
      b.box(color, 0.06, 0.2, long, s * (wide / 2 - 0.03), 0.2 + i * 0.24, 0);
      b.box(color, wide, 0.2, 0.06, 0, 0.2 + i * 0.24, s * (long / 2 - 0.03));
    }
  for (const x of [-1, 1])
    for (const z of [-1, 0, 1]) b.box(DARK_WOOD, 0.1, h + 0.1, 0.12, x * (wide / 2 + 0.02), 0.14, z * (long / 2 - 0.1));
}

/** What each kind of goods looks like, in the order of `GOODS`. It stands on y = 0, its long side along z. */
const DRAW: ((b: Batch, rng: Rng) => void)[] = [
  // Giant eggs in straw
  (b, rng) => {
    pallet(b);
    crate(b, 0.75);
    b.box(0xd9b65a, LOAD.wide - 0.15, 0.5, LOAD.long - 0.15, 0, 0.2, 0);
    for (let i = 0; i < 70; i++)
      b.add(
        new THREE.BoxGeometry(0.5, 0.025, 0.05),
        rng() < 0.5 ? 0xe8cc78 : 0xc79f45,
        (rng() - 0.5) * 1.7,
        0.72 + rng() * 0.1,
        (rng() - 0.5) * 2.8,
        rng() * 0.5,
        rng() * 6,
        rng() * 0.5,
      );
    for (let i = 0; i < 12; i++) {
      const egg = new THREE.SphereGeometry(0.3, 18, 14).scale(1, 1.32, 1);
      b.add(
        egg,
        [0xfdf6e6, 0xf3dcc0, 0xe9c9a6][i % 3],
        ((i % 3) - 1) * 0.68,
        0.95,
        (Math.floor(i / 3) - 1.5) * 0.78,
        (rng() - 0.5) * 0.5,
        0,
        (rng() - 0.5) * 0.5,
      );
    }
  },
  // Rubber rings in piles
  (b, rng) => {
    pallet(b);
    const colors = [0xe2453c, 0x2f8fd0, 0xf0b92e, 0x3fa66a];
    for (const [x, z, high] of [
      [-0.57, -1.1, 5],
      [0.57, -1.1, 4],
      [-0.57, 0, 4],
      [0.57, 0, 5],
      [-0.57, 1.1, 5],
      [0.57, 1.1, 3],
    ])
      for (let i = 0; i < high; i++) {
        const color = colors[Math.floor(rng() * colors.length)],
          turn = rng() * 2;
        for (let part = 0; part < 8; part++)
          b.add(
            new THREE.TorusGeometry(0.38, 0.15, 8, 5, Math.PI / 4)
              .rotateX(Math.PI / 2)
              .rotateY(turn + (part * Math.PI) / 4),
            part % 2 ? 0xf7f3ea : color,
            x + (rng() - 0.5) * 0.05,
            0.34 + i * 0.28,
            z,
          );
      }
  },
  // Blocks for a castle
  (b, rng) => {
    pallet(b);
    for (const [x, y, z, long] of [
      [-0.56, 0, -0.85, 1.6],
      [0.56, 0, -0.85, 1.6],
      [-0.56, 0, 0.85, 1.6],
      [0.56, 0, 0.85, 1.6],
      [-0.5, 0.72, 0, 1.7],
      [0.58, 0.72, 0.1, 1.6],
    ])
      b.soft(
        [0x9a968c, 0xa8a296, 0x8b887f][Math.floor(rng() * 3)],
        1.06,
        0.7,
        long,
        x,
        0.2 + y,
        z,
        0.06,
        (rng() - 0.5) * 0.06,
      );
  },
  // Cactuses in pots
  (b, rng) => {
    pallet(b);
    for (const [x, z, h] of [
      [-0.6, -1.1, 1.5],
      [0.55, -1, 1.1],
      [0, 0, 1.9],
      [-0.65, 1, 1],
      [0.6, 1.1, 1.6],
    ]) {
      b.cylinder(0xb5603a, 0.36, 0.27, 0.5, x, 0.19, z, 18).cylinder(0xc46d45, 0.4, 0.4, 0.1, x, 0.62, z, 18);
      const green = rng() < 0.5 ? 0x3f8a4f : 0x4c9a58,
        r = 0.15 + h * 0.05;
      b.cylinder(green, r, r, h * 0.8, x, 0.66, z, 12).ball(green, r, x, 0.66 + h * 0.8, z, 12);
      if (h < 1.4) b.ball(0xee6aa5, 0.11, x, 0.72 + h * 0.8 + r, z, 8);
      else
        for (const s of [-1, 1]) {
          const y = 0.66 + h * (s > 0 ? 0.42 : 0.3);
          b.add(
            new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.34, 10),
            green,
            x + s * (r + 0.08),
            y,
            z,
            0,
            0,
            Math.PI / 2,
          )
            .cylinder(green, r * 0.6, r * 0.6, h * 0.28, x + s * (r + 0.24), y, z, 10)
            .ball(green, r * 0.6, x + s * (r + 0.24), y + h * 0.28, z, 10)
            .ball(green, r * 0.6, x + s * (r + 0.24), y, z, 10);
        }
    }
  },
  // Ice from the lake
  (b, rng) => {
    pallet(b);
    for (let i = 0; i < 10; i++) {
      const top = i >= 6,
        k = top ? i - 6 : i;
      b.soft(
        [0xbfe6f5, 0xa9d9ef, 0xd6f1fa][i % 3],
        0.98,
        0.66,
        0.94,
        ((k % 2) - 0.5) * 1.04,
        0.2 + (top ? 0.68 : 0),
        top ? (Math.floor(k / 2) - 0.5) * 1.05 : (Math.floor(k / 2) - 1) * 1.02,
        0.09,
        (rng() - 0.5) * (top ? 0.3 : 0.06),
      );
    }
  },
  // Cabbages
  (b, rng) => {
    pallet(b);
    crate(b, 1);
    b.box(0x4f7f3a, LOAD.wide - 0.15, 0.7, LOAD.long - 0.15, 0, 0.2, 0);
    for (let i = 0; i < 24; i++) {
      const x = ((i % 4) - 1.5) * 0.52 + (rng() - 0.5) * 0.08,
        z = (Math.floor(i / 4) - 2.5) * 0.53 + (rng() - 0.5) * 0.08,
        y = 1.02 + rng() * 0.16;
      b.ball([0x8fc25a, 0xa6d070, 0x79b04c][i % 3], 0.27, x, y, z, 12);
      // Leaves that stand away from it
      for (let leaf = 0; leaf < 3; leaf++)
        b.add(
          new THREE.SphereGeometry(0.3, 8, 5, 0, 1.5, 0.5, 1.2),
          [0x5f9a3c, 0x6aa945, 0x86bd58][leaf],
          x,
          y - 0.02,
          z,
          0,
          leaf * 2.1 + i,
          0,
        );
    }
  },
];

/** The ropes on which a load hangs: from its corners to the hook, so many metres over its floor. */
export const HOOK_OVER = 3.3;
export function slingShape() {
  const b = new Batch(),
    { wide, long } = LOAD,
    up = new THREE.Vector3(0, 1, 0);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const way = new THREE.Vector3((-x * wide) / 2, HOOK_OVER - 0.15, (-z * long) / 2),
        g = new THREE.CylinderGeometry(0.02, 0.02, way.length(), 5)
          .translate(0, way.length() / 2, 0)
          .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, way.clone().normalize()));
      b.add(g, ROPE, (x * wide) / 2, 0.15, (z * long) / 2);
    }
  return b.geometry()!;
}

const shapes: (THREE.BufferGeometry | undefined)[] = [];
/** The goods with this number. All that look the same share one shape. */
export function freightMesh(goods: number, material: THREE.Material): THREE.Mesh {
  let shape = shapes[goods];
  if (!shape) {
    const b = new Batch();
    DRAW[goods](b, makeRng(goods * 31 + 7));
    shape = shapes[goods] = b.geometry()!;
  }
  const mesh = new THREE.Mesh(shape, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
