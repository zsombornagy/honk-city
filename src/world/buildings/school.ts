import * as THREE from 'three';
import type { DrawBuilding } from './architect';
import { CONCRETE, css, DARK, STONE, WHITE } from './colors';

/** The school, with a clock and a yard. */
export const school: DrawBuilding = (a, b) => {
  const { w, d, h } = b;
  a.get('brick').wall(0xc07a4c, w, h, d, 0, 0, 0, 0, 3.4);
  a.plain.box(STONE, w + 0.2, 0.6, d + 0.2).box(STONE, w + 0.2, 0.2, d + 0.2, 0, h / 2);
  a.quoins(b, 0.6, h - 0.6, STONE);
  a.gableRoof(b.accent, w, 4, d, h);
  for (const s of [1, -1]) {
    const x = (s * w) / 2;
    a.get('bricks').poly(
      0xc07a4c,
      s > 0
        ? [
            [x, h, d / 2],
            [x, h, -d / 2],
            [x, h + 4, 0],
          ]
        : [
            [x, h, -d / 2],
            [x, h, d / 2],
            [x, h + 4, 0],
          ],
    );
  }
  a.side(b, 0, () => {
    a.get('bricks').wall(0xc07a4c, 9, h + 1.4, 1.6, 0, 0, 0.4);
    a.within(0, 0, 1.2, () => {
      for (const x of [-1.05, 1.05]) a.door(x, b.accent, 1.7, 2.7);
      a.plain.box(CONCRETE, 7, 0.2, 1.6, 0, 0, 0.8);
      for (const x of [-3, 3])
        a.plain.cylinder(WHITE, 0.24, 0.28, 3.4, x, 0.1, 1, 16).box(WHITE, 0.7, 0.2, 0.7, x, 3.5, 1);
      a.plain.box(WHITE, 7.2, 0.4, 1.8, 0, 3.7, 0.7);
      a.sign(b.sign!, 7, 1.15, css(b.accent), undefined, 5.1, 0.1);
    });
    a.plain.box(STONE, 9.3, 0.25, 1.9, 0, h + 1.4, 0.4);
  });
  // Clock tower
  a.within(0, h + 1.5, 0, () => {
    a.get('bricks').wall(0xc07a4c, 4.2, 6, 4.2);
    a.cornice(4.2, 4.2, 6, STONE);
    for (const s of [0, 1, 2, 3] as const)
      a.side({ w: 4.2, d: 4.2 }, s, () => {
        a.plain
          .add(new THREE.CylinderGeometry(1.25, 1.25, 0.08, 32), WHITE, 0, 4.1, 0.04, Math.PI / 2)
          .add(new THREE.TorusGeometry(1.28, 0.09, 8, 36), DARK, 0, 4.1, 0.08);
        for (let i = 0; i < 12; i++) {
          const turn = (i / 12) * Math.PI * 2;
          a.plain.add(
            new THREE.BoxGeometry(0.06, 0.2, 0.03),
            DARK,
            Math.sin(turn) * 1.05,
            4.1 + Math.cos(turn) * 1.05,
            0.1,
            0,
            0,
            -turn,
          );
        }
        a.plain
          .box(DARK, 0.08, 0.9, 0.04, 0, 4.1, 0.12)
          .add(new THREE.BoxGeometry(0.62, 0.09, 0.04), DARK, 0.26, 4.22, 0.12, 0, 0, 0.45);
      });
    a.within(0, 6.4, 0, () => a.hipRoof(b.accent, 4.2, 3.2, 4.2, 0.2, 0.3));
    a.metal.cylinder(0xd8b25a, 0.03, 0.05, 1.6, 0, 9.7, 0, 8);
  });
};
