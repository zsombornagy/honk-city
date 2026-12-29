import * as THREE from 'three';
import type { DrawBuilding } from './architect';
import { CHROME, css, DARK, METAL, mix, STONE, WHITE, WOOD } from './colors';

/** All of wood, with a wide roof against the snow and flowers on the balcony. */
export const chalet: DrawBuilding = (a, b) => {
  const { w, d, h, color, accent } = b,
    wall = a.get('siding'),
    base = 2.5,
    rise = w * 0.3;
  a.get('stucco').wall(0xe9e2d4, w, base, d);
  wall.wall(color, w + 0.3, h - base, d + 0.3, 0, base);
  // The ridge points at the road.
  a.side({ w: 0, d: 0 }, 1, () => {
    a.gableRoof(accent, d, rise, w, h, 1.3);
    a.gables(wall, color, d + 0.3, rise, w + 0.3, h);
  });
  // Snow stays on the roof up here.
  const slope = Math.atan2(rise, w / 2);
  for (const s of [-1, 1])
    a.plain.add(
      new THREE.BoxGeometry(w * 0.6, 0.22, d + 2.2),
      0xf4f7fb,
      s * w * 0.3,
      h + rise * 0.42 + 0.32,
      0,
      0,
      0,
      -s * slope,
    );
  a.side({ w, d: d + 0.3 }, 0, () => {
    a.door(-w * 0.28, 0x5a3a26);
    for (const x of [w * 0.05, w * 0.32]) a.window(x, 0.75, 1.3, 1.25, WHITE, accent);
    a.balcony(0, base + 0.1, w * 0.86, undefined);
    for (const x of [-w * 0.3, 0, w * 0.3]) {
      a.window(x, base + 0.95, 1.2, 1.4, WHITE, 0x4b7f4a);
      a.within(0, 0, 1.0, () => a.flowerBox(x, base + 0.75, 1.9));
    }
    a.window(0, h + 0.5, 0.9, 0.9, WHITE);
    if (b.sign) a.within(0, 0, 1.1, () => a.sign(b.sign!, 6, 0.8, css(0x4a2f20), '#ffe9b8', base + 0.05, 0.12));
  });
  for (const s of [1, 2, 3] as const)
    a.side({ w: w + 0.3, d: d + 0.3 }, s, (len) => {
      for (const x of [-len * 0.25, len * 0.25]) a.window(x, base + 0.9, 1.1, 1.3, WHITE, 0x4b7f4a);
    });
  a.chimney(w * 0.18, h + 0.5, -d * 0.2, 3);
  // Firewood
  for (let i = 0; i < 24; i++)
    a.plain.add(
      new THREE.CylinderGeometry(0.13, 0.13, 0.9, 7),
      i % 3 ? 0xb98a5c : WOOD,
      w / 2 + 0.55,
      0.15 + Math.floor(i / 8) * 0.26,
      -1 + (i % 8) * 0.28,
      0,
      0,
      Math.PI / 2,
    );
};

/** Chrome, red stripes and a spoon as big as a tree. */
export const diner: DrawBuilding = (a, b) => {
  const { w, d, h, accent } = b;
  a.metal.box(CHROME, w, h, d);
  for (const s of [0, 1, 2, 3] as const)
    a.side(b, s, (len) => {
      for (const y of [0.35, 0.75, h - 0.9, h - 0.5]) a.plain.box(accent, len + 0.08, 0.2, 0.08, 0, y, 0.02);
      const n = Math.max(2, Math.round(len / 2.4));
      if (s === 2) return;
      for (let i = 0; i < n; i++) {
        const x = -len / 2 + ((i + 0.5) * len) / n;
        if (s === 0 && i === Math.floor(n / 2)) a.door(x, accent, 1.3, 2.4);
        else a.window(x, 1.25, len / n - 0.25, 1.75, CHROME);
      }
    });
  a.plain.box(0xe9e6de, w + 0.6, 0.3, d + 0.6, 0, h).box(accent, w + 0.7, 0.12, d + 0.7, 0, h + 0.1);
  a.side(b, 0, () => {
    a.awning(w * 0.96, h - 0.95, accent, 0, 1.5);
    a.sign(b.sign!, 11, 1.5, '#16323f', '#ffd9a0', h + 1.35, 0.1);
  });
  a.aircon(-w * 0.3, h + 0.3, -d * 0.2);
  // The spoon
  a.within(w / 2 + 3, 0, d / 2 - 2, () => {
    a.metal.cylinder(METAL, 0.16, 0.22, 6, 0, 0, 0, 10);
    a.metal.add(new THREE.CylinderGeometry(0.16, 0.24, 4.4, 10), CHROME, 0, 8, 0);
    const bowl = new THREE.SphereGeometry(1.25, 20, 14).scale(0.85, 1.25, 0.35);
    a.metal.add(bowl, 0xe6eaee, 0, 11.4, 0);
    a.plain.box(accent, 3.2, 0.9, 0.2, 0, 5.4, 0);
  });
};

/** Pumps under a big roof, and a kiosk behind them. */
export const fuel: DrawBuilding = (a, b) => {
  const { w, d, h, color, accent } = b,
    p = a.plain;
  a.within(0, 0, -d / 2 + 2, () => {
    const kiosk = { w: w * 0.7, d: 4 };
    a.get('stucco').wall(color, kiosk.w, 3.2, 4);
    a.side(kiosk, 0, () => a.storefront(kiosk.w - 0.4, 2.8, accent, 0x3a3f4a), 0.02);
    p.box(accent, kiosk.w + 0.4, 0.5, 4.4, 0, 3.1);
  });
  for (const s of [-1, 1]) a.metal.cylinder(CHROME, 0.18, 0.2, h, s * w * 0.32, 0, d * 0.2, 12);
  p.box(WHITE, w, 0.7, d * 0.62, 0, h, d * 0.2).box(accent, w + 0.06, 0.3, d * 0.62 + 0.06, 0, h + 0.2, d * 0.2);
  a.within(0, 0, d * 0.51, () => a.sign(b.sign!, 7, 1.1, css(accent), '#fff', h + 1.4, 0.1));
  for (const s of [-1, 1]) {
    const x = s * w * 0.18;
    p.box(STONE, 1.5, 0.2, 3, x, 0, d * 0.2)
      .box(accent, 0.75, 1.7, 0.6, x, 0.2, d * 0.2)
      .box(WHITE, 0.77, 0.5, 0.62, x, 1.2, d * 0.2);
    p.box(DARK, 0.5, 0.35, 0.64, x, 1.3, d * 0.2);
    a.metal.add(new THREE.TorusGeometry(0.35, 0.04, 6, 14, 4), DARK, x + 0.45, 1, d * 0.2);
    // An old round lamp on top
    p.ball(mix(WHITE, accent, 0.2), 0.34, x, 2.2, d * 0.2, 12);
  }
};
