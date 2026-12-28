import * as THREE from 'three';
import type { DrawBuilding } from './architect';
import { CHROME, css, DARK, METAL } from './colors';

/** Greasy Garage: roller doors, tyres and a petrol pump. */
export const garage: DrawBuilding = (a, b) => {
  const { w, d, h } = b;
  a.get('stucco').wall(0xe4e7ea, w, h, d);
  a.plain.box(b.color, w + 0.06, 1.1, d + 0.06, 0, 0).box(b.accent, w + 0.08, 0.18, d + 0.08, 0, 1.1);
  a.side(b, 0, () => {
    for (const x of [-8.7, 0, 8.7]) {
      a.plain.box(DARK, 7.4, 4.5, 0.1, x, 0, 0.01);
      const open = x === 0 ? 2.6 : 0;
      for (let i = 0; i < 12 - open * 3; i++)
        a.metal.box(i % 2 ? 0xc3cad0 : 0xd7dde2, 7, 0.36, 0.12, x, open + i * 0.36, 0.05);
      for (const s of [-1, 1]) a.plain.box(b.accent, 0.22, 4.5, 0.24, x + s * 3.6, 0, 0.08);
      a.plain.box(b.accent, 7.4, 0.26, 0.24, x, 4.4, 0.08);
    }
    // Tool chest and tyres next to the open door
    a.plain.box(0xc0392b, 1, 1.1, 0.5, 4.35, 0, 0.6);
    for (let i = 0; i < 4; i++) {
      a.metal.box(CHROME, 0.8, 0.03, 0.04, 4.35, 0.2 + i * 0.25, 0.87);
      a.plain.add(new THREE.TorusGeometry(0.34, 0.14, 10, 20), DARK, -4.35, 0.14 + i * 0.27, 0.6, Math.PI / 2);
    }
    a.sign(b.sign!, 15, 1.4, '#22314a', css(b.accent), 5.85, 0.16);
  });
  for (const s of [1, 3] as const)
    a.side(b, s, (len) => {
      for (const x of [-len * 0.28, len * 0.28]) a.window(x, 2, 2.4, 1.6, METAL);
    });
  a.plain.box(b.accent, w + 0.4, 0.35, d + 0.4, 0, h);
  a.flatRoof(w, d, h + 0.35, 0xd8dde1);
  a.aircon(9, h + 0.45, -3);
  a.aircon(5.5, h + 0.45, -3);
  for (let i = 0; i < 3; i++)
    a.plain
      .add(new THREE.TorusGeometry(1.35, 0.5, 14, 32), DARK, -9 + i * 0.25, h + 0.95 + i * 0.95, 0, Math.PI / 2)
      .add(new THREE.TorusGeometry(1.0, 0.12, 8, 28), CHROME, -9 + i * 0.25, h + 0.95 + i * 0.95, 0, Math.PI / 2);
};
