import * as THREE from 'three';
import type { DrawBuilding } from './architect';
import { CONCRETE, DARK, STONE } from './colors';

/** A nave with a tower at the front, a clock and a rooster on the top. */
export const church: DrawBuilding = (a, b) => {
  const { w, d, h, color, accent } = b,
    T = w * 0.52,
    tall = h * 2.1,
    wall = a.get('stucco'),
    nave = d - T;
  a.plain.box(CONCRETE, w + 0.4, 0.4, d + 0.4);
  a.within(0, 0, -T / 2, () => {
    wall.wall(color, w, h, nave);
    // The ridge runs away from the front.
    a.side({ w: 0, d: 0 }, 1, () => {
      a.gableRoof(accent, nave, w * 0.62, w, h, 0.5);
      a.gables(wall, color, nave, w * 0.62, w, h);
    });
    for (const s of [1, 3] as const)
      a.side({ w, d: nave }, s, (len) => {
        const n = Math.max(3, Math.round(len / 3.4));
        for (let i = 0; i < n; i++) {
          const x = -len / 2 + ((i + 0.5) * len) / n;
          a.window(x, h * 0.28, 1.05, h * 0.42, STONE);
          a.glass.add(new THREE.CircleGeometry(0.52, 14, 0, Math.PI), 0x6a88b0, x, h * 0.7 + 0.16, 0.05);
          a.plain.box(STONE, 0.6, h * 0.86, 0.9, -len / 2 + (i * len) / n, 0, 0.3);
        }
      });
  });
  a.within(0, 0, d / 2 - T / 2, () => {
    const b2 = { w: T, d: T };
    wall.wall(color, T, tall, T);
    a.quoins(b2, 0.4, tall - 0.6, STONE);
    a.side(b2, 0, () => {
      a.door(0, 0x6b3f2a, T * 0.42, 2.8);
      a.plain.box(CONCRETE, T * 0.8, 0.18, 1.4, 0, 0, 0.7);
      a.window(0, tall * 0.42, 1, 1.9, STONE);
    });
    for (const s of [0, 1, 2, 3] as const)
      a.side(b2, s, () => {
        // Clock, and the opening of the bells
        a.plain.add(
          new THREE.CylinderGeometry(T * 0.24, T * 0.24, 0.12, 24),
          0xf6f1e2,
          0,
          tall * 0.68,
          0.04,
          Math.PI / 2,
        );
        a.metal
          .add(new THREE.TorusGeometry(T * 0.24, 0.06, 6, 24), 0xd8b25a, 0, tall * 0.68, 0.1)
          .add(new THREE.BoxGeometry(0.07, T * 0.18, 0.03), DARK, 0, tall * 0.68 + T * 0.08, 0.13)
          .add(new THREE.BoxGeometry(0.07, T * 0.14, 0.03), DARK, T * 0.05, tall * 0.68 - T * 0.02, 0.13, 0, 0, 1.9);
        a.plain.box(DARK, T * 0.36, T * 0.42, 0.05, 0, tall * 0.8, 0.01);
        for (let i = 0; i < 5; i++) a.plain.box(STONE, T * 0.36, 0.08, 0.14, 0, tall * 0.8 + 0.2 + i * T * 0.08, 0.05);
      });
    a.cornice(T, T, tall, STONE);
    a.spire(accent, T, tall * 0.62, tall + 0.62, 0.35);
    a.metal
      .cylinder(0xd8b25a, 0.04, 0.05, 1.5, 0, tall * 1.62 + 0.5, 0, 6)
      .ball(0xd8b25a, 0.18, 0, tall * 1.62 + 0.7, 0, 8)
      .box(0xd8b25a, 0.7, 0.35, 0.05, 0.05, tall * 1.62 + 1.7, 0)
      .box(0xd8b25a, 0.2, 0.3, 0.05, -0.3, tall * 1.62 + 1.95, 0);
  });
};

/** Stands on the market square: arcades on the ground, a balcony, and a turret with a clock. */
export const townHall: DrawBuilding = (a, b) => {
  const { w, d, h, color, accent } = b,
    wall = a.get('stucco'),
    G = 3.8;
  a.plain.box(CONCRETE, w + 0.8, 0.3, d + 0.8);
  wall.wall(color, w, h, d);
  a.quoins(b, 0.3, h - 0.4, STONE);
  a.side(b, 0, () => {
    const n = 5,
      bay = (w - 1) / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.5 + (i + 0.5) * bay;
      if (i === 2) a.door(x, 0x6b3f2a, 1.9, 2.9);
      else a.window(x, 0.9, 1.5, 2, STONE);
      a.window(x, G + 1, 1.3, 2.2, STONE, i % 2 ? undefined : accent);
      a.plain.box(STONE, 0.5, G, 0.35, x - bay / 2, 0, 0.15);
    }
    a.plain.box(STONE, w + 0.2, 0.3, 0.5, 0, G, 0.2);
    a.balcony(0, G + 0.3, 4.6, undefined);
    // Flags
    for (const [x, c] of [
      [-1.6, 0xd9413a],
      [1.6, 0x3f77c0],
    ]) {
      a.metal.add(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), 0xd5dade, x, G + 2.2, 1.7, 0.9);
      a.plain.box(c, 0.05, 1.1, 1.4, x, G + 1.5, 2.1);
    }
  });
  for (const s of [1, 2, 3] as const)
    a.side(b, s, (len) => {
      const n = Math.round(len / 3);
      for (let i = 0; i < n; i++)
        for (const y of [0.9, G + 1]) a.window(-len / 2 + ((i + 0.5) * len) / n, y, 1.2, 1.9, STONE);
    });
  a.brackets(b, h - 0.36, STONE);
  a.cornice(w, d, h, STONE, 1.2);
  a.hipRoof(accent, w, 4.6, d, h + 0.6);
  a.within(0, h + 3.6, 0, () => {
    const t = { w: 3.2, d: 3.2 };
    wall.wall(color, 3.2, 4.2, 3.2);
    for (const s of [0, 1, 2, 3] as const)
      a.side(t, s, () => {
        a.plain.add(new THREE.CylinderGeometry(1.05, 1.05, 0.12, 24), 0xf6f1e2, 0, 2.7, 0.04, Math.PI / 2);
        a.metal
          .add(new THREE.TorusGeometry(1.05, 0.06, 6, 24), 0xd8b25a, 0, 2.7, 0.1)
          .add(new THREE.BoxGeometry(0.08, 0.8, 0.03), DARK, 0, 3.05, 0.13)
          .add(new THREE.BoxGeometry(0.08, 0.6, 0.03), DARK, 0.25, 2.65, 0.13, 0, 0, 1.7);
      });
    a.cornice(3.2, 3.2, 4.2, STONE, 0.7);
    a.spire(accent, 3.2, 4.4, 4.7, 0.3);
    a.metal.cylinder(0xd8b25a, 0.03, 0.05, 1.6, 0, 8.9, 0, 6).ball(0xd8b25a, 0.2, 0, 9.6, 0, 8);
  });
};
