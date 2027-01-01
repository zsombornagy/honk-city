import * as THREE from 'three';
import type { Batch } from '../../graphics/batch';
import { CAR_CATALOG, type CarSpec } from '../catalog';
import type { Surface } from './surface';

const STEEL = 0xc4c9ce;
/** The middle of the bonnet, and how long it is. In a limousine it is further in front. */
export function bonnetOf({ id, stretch = 0 }: CarSpec) {
  const [from, to] = CAR_CATALOG[id].panels.bonnet;
  return { z: (from + to) / 2 + stretch / 2, long: to - from };
}
/** An engine that one sees: it did not fit under the bonnet, or nobody wanted to hide it. */
export function engineOn(b: Batch, kind: string, y: number, spec: CarSpec) {
  const { z, long } = bonnetOf(spec),
    w = spec.width;
  if (kind === 'big') {
    const deep = Math.min(0.62, Math.max(0.36, long * 0.85));
    b.soft(0x3c4046, w * 0.34, 0.2, deep, 0, y, z, 0.03).soft(STEEL, w * 0.24, 0.13, deep * 0.9, 0, y + 0.19, z, 0.03);
    // The scoop, open to the front
    b.soft(0xc8392b, w * 0.2, 0.13, deep * 0.5, 0, y + 0.31, z + 0.02, 0.04);
    b.box(0x17181b, w * 0.16, 0.08, 0.02, 0, y + 0.335, z + 0.02 + deep * 0.25);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const pz = z - deep * 0.38 + (i * deep * 0.76) / 3;
        b.add(
          new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8),
          STEEL,
          s * (w * 0.17 + 0.07),
          y + 0.12,
          pz,
          0,
          0,
          -s * 0.9,
        );
        b.add(new THREE.TorusGeometry(0.03, 0.009, 5, 10), 0x2a2c30, s * (w * 0.17 + 0.17), y + 0.2, pz, 0, s * 1.2, 0);
      }
  } else if (kind === 'electric') {
    b.soft(0x22252b, w * 0.4, 0.2, 0.36, 0, y, z, 0.03).soft(0xffc93c, w * 0.41, 0.06, 0.37, 0, y + 0.1, z, 0.02);
    for (const s of [-1, 1]) b.cylinder(s > 0 ? 0xd23a2c : 0x2f8fd0, 0.035, 0.035, 0.06, s * w * 0.12, y + 0.2, z, 10);
    // A lightning on top, as everybody knows it from a fuse box
    b.box(0xffe27a, 0.05, 0.015, 0.14, 0.02, y + 0.2, z + 0.05, 0.5).box(
      0xffe27a,
      0.05,
      0.015,
      0.14,
      -0.02,
      y + 0.2,
      z - 0.05,
      0.5,
    );
  } else if (kind === 'small') {
    b.soft(0x4f9a66, w * 0.15, 0.13, 0.2, 0, y, z, 0.03).cylinder(STEEL, 0.03, 0.03, 0.05, 0.06, y + 0.12, z + 0.04, 8);
    // A chimney, and the wheel that one turns to start it
    b.cylinder(0x2a2c30, 0.02, 0.02, 0.28, -0.06, y + 0.1, z - 0.04, 8).cylinder(
      0xd23a2c,
      0.034,
      0.026,
      0.04,
      -0.06,
      y + 0.37,
      z - 0.04,
      8,
    );
    b.add(new THREE.TorusGeometry(0.1, 0.017, 6, 18), 0xe0b23e, w * 0.075 + 0.05, y + 0.1, z, 0, Math.PI / 2, 0);
    for (let i = 0; i < 2; i++)
      b.add(new THREE.BoxGeometry(0.014, 0.19, 0.018), 0xe0b23e, w * 0.075 + 0.05, y + 0.1, z, (i * Math.PI) / 2);
  }
}
/** From the battery to a plug that hangs down behind. */
export function cableOn(b: Batch, at: Surface, spec: CarSpec) {
  const { z } = bonnetOf(spec),
    w = spec.width;
  // The cable lies along the car, beside the windows, and its plug hangs down behind
  // Some cars have wheels that stand beside the body, and there is nothing below a cable.
  let side = w * 0.43;
  while (side > 0.2 && [z - 0.2, 0, -spec.length * 0.36].some((cz) => at(side, cz) === undefined)) side -= 0.03;
  let last: [number, number] | undefined;
  for (let k = 0; k <= 30; k++) {
    const cz = z - 0.15 - ((z - 0.15 + spec.length / 2 - 0.12) * k) / 30,
      cy = at(side, cz);
    if (cy === undefined) continue;
    if (last) {
      const [pz, py] = last,
        dz = cz - pz,
        dy = cy - py;
      b.add(
        new THREE.CylinderGeometry(0.022, 0.022, Math.hypot(dz, dy) + 0.02, 6),
        0x2a8f4f,
        side,
        (cy + py) / 2 + 0.02,
        (cz + pz) / 2,
        Math.atan2(dz, dy),
      );
    }
    last = [cz, cy];
  }
  if (last) b.soft(0xf4f1e8, 0.09, 0.14, 0.07, side, last[1] - 0.16, last[0] - 0.05, 0.02);
}
