import * as THREE from 'three';
import { pick } from '../../core/math';
import { doorOffset } from '../plan';
import type { DrawBuilding } from './architect';
import { CONCRETE, mix, STONE, WHITE } from './colors';

/** Four styles: wood, brick and two kinds of plaster, with a porch and sometimes a dormer window. */
export const house: DrawBuilding = (a, b) => {
  const { w, d, h } = b,
    two = h > 5,
    rng = a.rng,
    style = Math.floor(rng() * 4);
  const wall = a.get(style === 0 ? 'siding' : style === 1 ? 'bricks' : 'stucco');
  const color = style === 1 ? mix(0xb5654a, b.color, 0.35) : b.color,
    trim = style === 1 ? STONE : WHITE;
  const shutters = rng() < 0.55 ? b.accent : undefined,
    doorAt = doorOffset(b);
  a.plain.box(CONCRETE, w + 0.12, 0.45, d + 0.12);
  wall.wall(color, w, h, d, 0, 0, 0);
  const floors = two ? [0.95, 3.85] : [0.95];

  for (const s of [0, 1, 2, 3] as const)
    a.side(b, s, (len) => {
      for (const y of floors) {
        const spots =
          s === 0 ? [-len * 0.32, len * 0.33] : s === 2 ? [-len * 0.28, len * 0.28] : [-len * 0.22, len * 0.22];
        for (const x of spots) a.window(x, y, s % 2 ? 1 : 1.35, 1.45, trim, shutters);
        if (s === 0 && y > 2) a.window(doorAt, y + 0.15, 0.95, 1.25, trim);
      }
      if (style === 0 || style === 2)
        for (const e of [-1, 1]) a.plain.box(trim, 0.16, h, 0.08, e * (len / 2 - 0.06), 0, 0.01);
      if (two) a.plain.box(trim, len + 0.1, 0.16, 0.1, 0, 3.15, 0.02);
    });
  // Porch: steps, two posts and a little roof
  a.side(b, 0, () => {
    a.door(doorAt, b.accent);
    a.plain.box(CONCRETE, 2.4, 0.16, 1.5, doorAt, 0, 0.75).box(CONCRETE, 2, 0.08, 0.4, doorAt, 0, 1.65);
    for (const s of [-1, 1])
      a.plain
        .box(WHITE, 0.14, 2.5, 0.14, doorAt + s * 1.02, 0.16, 1.32)
        .box(WHITE, 0.24, 0.12, 0.24, doorAt + s * 1.02, 2.5, 1.32);
    a.within(doorAt, 2.65, 0.72, () => {
      a.plain.box(WHITE, 2.4, 0.12, 1.55);
      a.gableRoof(b.accent, 1.55, 0.55, 2.3, 0.1, 0.1);
    });
    a.metal.box(0xd8b25a, 0.12, 0.24, 0.12, doorAt + 0.85, 1.75, 0.08);
  });

  if (style === 3 || (two && style === 1)) a.hipRoof(b.accent, w, 2.5, d, h + 0.2);
  else {
    const rise = 2.9;
    a.gableRoof(b.accent, w, rise, d, h);
    for (const s of [1, -1]) {
      const x = (s * w) / 2;
      wall.poly(
        color,
        s > 0
          ? [
              [x, h, d / 2],
              [x, h, -d / 2],
              [x, h + rise, 0],
            ]
          : [
              [x, h, -d / 2],
              [x, h, d / 2],
              [x, h + rise, 0],
            ],
      );
      a.side(b, s > 0 ? 1 : 3, () => a.window(0, h + 0.55, 0.8, 0.95, trim));
    }
    // Dormer window in the front slope
    if (rng() < 0.6)
      a.within(-doorAt, h + 0.55, d * 0.27, () => {
        wall.wall(color, 1.5, 1.5, 2);
        a.gableRoof(b.accent, 1.5, 0.6, 1.8, 1.5, 0.18);
        a.side({ w: 1.5, d: 2 }, 0, () => a.window(0, 0.4, 0.85, 0.9, trim));
      });
  }
  a.chimney(w * 0.3, h + 0.7, -d * 0.18, 2.6);
  // Antenna on the roof, a mat and a pot of flowers at the door
  if (rng() < 0.6) {
    a.metal.cylinder(0x9aa1a8, 0.02, 0.02, 1.5, w * 0.3, h + 3.4, -d * 0.18, 6);
    for (let i = 0; i < 5; i++)
      a.metal.box(0x9aa1a8, 0.9 - i * 0.12, 0.018, 0.018, w * 0.3, h + 4.1 + i * 0.17, -d * 0.18);
  }
  a.side(b, 0, () => {
    a.plain.box(0x7a5a3c, 0.8, 0.025, 0.5, doorAt, 0.16, 0.5);
    a.within(doorAt - 0.78, 0.16, 0.35, () => {
      a.plain.turned(0xb5653f, [
        [0.1, 0],
        [0.16, 0.28],
        [0.18, 0.3],
        [0.15, 0.3],
      ]);
      for (let i = 0; i < 9; i++)
        a.plain.bead(
          i % 3 ? 0x4b8f3c : pick([0xe8505b, 0xf9d56e, 0xffffff], rng),
          i % 3 ? 0.11 : 0.055,
          Math.cos(i * 2.4) * 0.1,
          0.4 + (i % 3) * 0.08,
          Math.sin(i * 2.4) * 0.1,
        );
    });
  });
  // Flowers under the windows, a downpipe at the corner
  a.side(b, 0, (len) => {
    a.metal.add(new THREE.CylinderGeometry(0.05, 0.05, h, 8), 0x9a9fa5, len / 2 - 0.2, h / 2, 0.12);
    if (rng() < 0.6) for (const x of [-len * 0.32, len * 0.33]) a.flowerBox(x, 0.66, 1.3);
  });
};
