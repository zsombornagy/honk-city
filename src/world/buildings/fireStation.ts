import * as THREE from 'three';
import type { DrawBuilding } from './architect';
import { css, STONE, WHITE } from './colors';

/** The fire station. */
export const fireStation: DrawBuilding = (a, b) => {
  const { w, d, h } = b;
  a.get('bricks').wall(b.color, w, h, d);
  a.plain.box(STONE, w + 0.1, 0.5, d + 0.1).box(STONE, w + 0.14, 0.25, d + 0.14, 0, 4.9);
  a.side(b, 0, () => {
    for (const x of [-8.7, 0, 8.7]) {
      a.plain.box(WHITE, 7.5, 4.8, 0.12, x, 0, 0.01);
      for (let i = 0; i < 4; i++) a.plain.box(0xb5261c, 6.7, 1.02, 0.14, x, 0.1 + i * 1.1, 0.05);
      for (let i = 0; i < 4; i++) a.metal.box(0x2b3b48, 1.35, 0.7, 0.05, x - 2.4 + i * 1.6, 2.45, 0.11);
      a.plain.add(new THREE.CylinderGeometry(0.16, 0.16, 0.18, 14), 0xff5a3c, x, 5.05, 0.3, Math.PI / 2);
    }
    a.sign(b.sign!, 13, 1.35, '#ffffff', css(b.color), 6, 0.16);
  });
  for (const s of [1, 3] as const)
    a.side(b, s, (len) => {
      for (const x of [-len * 0.28, len * 0.28]) a.window(x, 2, 1.6, 2, WHITE);
    });
  a.cornice(w, d, h, STONE);
  a.flatRoof(w, d, h + 0.35, 0xd8dde1);
  // The tower where the hoses hang to dry
  a.within(-w / 2 + 3, h, -d / 2 + 3, () => {
    a.get('bricks').wall(b.color, 4, 8, 4);
    for (const s of [0, 1, 2, 3] as const)
      a.side({ w: 4, d: 4 }, s, () => {
        a.plain.box(0x2b3b48, 1.2, 2.2, 0.06, 0, 4.6, 0.02);
        a.plain.box(WHITE, 1.6, 0.2, 0.2, 0, 4.4, 0.06);
      });
    a.cornice(4, 4, 8, STONE);
    a.within(0, 8.3, 0, () => a.hipRoof(0x8c2f26, 4, 2.6, 4, 0.2, 0.3));
  });
  a.aircon(8, h + 0.45, -3);
};
