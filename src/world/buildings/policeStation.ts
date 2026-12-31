import * as THREE from 'three';
import type { DrawBuilding } from './architect';
import { css, WHITE } from './colors';

/** The police station. */
export const policeStation: DrawBuilding = (a, b) => {
  const { w, d, h } = b;
  a.get('stucco').wall(b.color, w, h, d);
  a.plain.box(b.accent, w + 0.06, 1, d + 0.06).box(b.accent, w + 0.08, 0.5, d + 0.08, 0, 3.6);
  a.side(b, 0, () => {
    for (const x of [-9.8, 9.8]) a.within(x, 0, 0.02, () => a.storefront(6.6, 3.2, 0x7d8791, 0x4a7396, 'office'));
    a.plain.box(b.accent, 8, 0.4, 3, 0, 3.7, 1.5);
    for (const x of [-3.4, 3.4]) a.metal.cylinder(0xc9cdd1, 0.12, 0.12, 3.7, x, 0, 2.7, 12);
    for (const x of [-1.05, 1.05]) a.door(x, b.accent, 1.7, 2.8);
    a.sign(b.sign!, 9.5, 1.5, css(b.accent), '#ffffff', 5.6, 0.16);
  });
  for (const s of [1, 2, 3] as const)
    a.side(b, s, (len) => {
      for (const x of [-len * 0.28, len * 0.28]) a.window(x, 4.6, 2.2, 1.4, WHITE);
    });
  a.cornice(w, d, h, WHITE);
  a.flatRoof(w, d, h + 0.35, 0xd8dde1);
  // A giant blue light: it can be seen from far away.
  a.plain
    .cylinder(0x33383f, 1.8, 2.1, 0.7, 0, h + 0.4, 0, 24)
    .cylinder(0x2f7bff, 1.35, 1.35, 1.6, 0, h + 1.1, 0, 24)
    .add(new THREE.SphereGeometry(1.35, 24, 10, 0, 6.3, 0, 1.6), 0x2f7bff, 0, h + 2.7, 0);
  a.aircon(9, h + 0.45, -3);
  a.aircon(-9, h + 0.45, -3);
};
