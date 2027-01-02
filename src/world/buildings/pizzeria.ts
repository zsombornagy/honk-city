import * as THREE from 'three';
import { makeRng, pick } from '../../core/math';
import type { DrawBuilding } from './architect';
import { css, METAL, STONE, WHITE } from './colors';

/** Pizza Boing, with the big pizza on the roof. */
export const pizzeria: DrawBuilding = (a, b) => {
  const { w, d, h } = b;
  a.get('bricks').wall(0xb5603f, w, h, d);
  a.side(b, 0, () => {
    a.storefront(w - 1, 3.4, 0x2f5a3c, b.accent, 'pizza');
    a.awning(w - 1.4, 3.5, 0x2f8a4a, 0, 2.1);
    a.sign(b.sign!, 13, 1.35, css(b.accent), undefined, 4.75, 0.16);
    // Tables outside, close to the wall
    for (const x of [-8.5, -5.5, 5.5, 8.5]) {
      a.plain
        .cylinder(WHITE, 0.5, 0.5, 0.05, x, 0.74, 2.2, 18)
        .cylinder(METAL, 0.04, 0.05, 0.74, x, 0, 2.2, 8)
        .cylinder(METAL, 0.28, 0.3, 0.04, x, 0, 2.2, 14);
      for (const s of [-1, 1])
        a.plain
          .box(b.accent, 0.42, 0.06, 0.42, x + s * 0.8, 0.45, 2.2)
          .box(b.accent, 0.05, 0.5, 0.42, x + s * 1, 0.5, 2.2)
          .box(METAL, 0.34, 0.45, 0.34, x + s * 0.8, 0, 2.2);
    }
  });
  for (const s of [1, 2, 3] as const)
    a.side(b, s, (len) => {
      for (const x of [-len * 0.3, 0, len * 0.3]) a.window(x, 1.3, 1.5, 1.9, 0x2f5a3c);
    });
  a.quoins(b, 0, h, STONE);
  a.cornice(w, d, h, STONE);
  a.flatRoof(w, d, h + 0.44, 0xb5603f);
  a.aircon(-w * 0.3, h + 0.5, -d * 0.2);
  a.chimney(w * 0.33, h + 0.4, -d * 0.2, 2.6);

  // The pizza on the roof can be seen from far away.
  const tilt = Math.PI / 2 - 0.2,
    rng = makeRng(5);
  a.within(0, h + 6, 0, () => {
    const p = a.plain;
    for (const s of [-1, 1])
      a.metal.add(new THREE.CylinderGeometry(0.1, 0.13, 5.4, 8), METAL, s * 1.6, -3.4, -0.5, 0.08);
    p.add(new THREE.CylinderGeometry(4.2, 4.2, 0.4, 48), 0xe0a050, 0, 0, 0, tilt).add(
      new THREE.TorusGeometry(4.25, 0.42, 12, 48),
      0xc98238,
      0,
      0,
      0.1,
      -0.2,
    );
    p.add(new THREE.CylinderGeometry(4, 4, 0.46, 48), 0xd8452a, 0, 0, 0.02, tilt).add(
      new THREE.CylinderGeometry(3.75, 3.85, 0.56, 40),
      0xffd062,
      0,
      0,
      0.04,
      tilt,
    );
    const on = (r: number, a: number, g: THREE.BufferGeometry, c: number, z = 0.33) => {
      const x = Math.cos(a) * r,
        v = Math.sin(a) * r;
      p.add(g, c, x, v * 0.98 - z * 0.2, z - v * 0.199, tilt, 0, 0);
    };
    for (let i = 0; i < 14; i++)
      on(
        0.5 + ((i * 0.77) % 1) * 2.9,
        i * 2.4,
        new THREE.CylinderGeometry(0.5, 0.52, 0.12, 20),
        pick([0xb8321f, 0xc43d26], rng),
        0.36,
      );
    for (let i = 0; i < 12; i++)
      on(0.9 + rng() * 2.6, i * 1.9 + 1, new THREE.SphereGeometry(0.2, 10, 6).scale(1.7, 0.5, 0.8), 0x3e8a3a, 0.4);
    for (let i = 0; i < 10; i++)
      on(
        0.7 + rng() * 2.8,
        i * 2.9 + 0.5,
        new THREE.TorusGeometry(0.17, 0.07, 6, 14).rotateX(Math.PI / 2),
        0x2a2a2a,
        0.38,
      );
  });
};
