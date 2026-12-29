import * as THREE from 'three';
import type { DrawBuilding } from './architect';
import { CONCRETE, DARK, mix, WHITE, WOOD } from './colors';

/** Red boards, a white cross on the big door, and hay behind it. */
export const barn: DrawBuilding = (a, b) => {
  const { w, d, h, color, accent } = b,
    wall = a.get('siding'),
    rise = 3.6;
  a.plain.box(CONCRETE, w + 0.2, 0.35, d + 0.2);
  wall.wall(color, w, h, d);
  a.side({ w: 0, d: 0 }, 1, () => {
    a.gableRoof(accent, d, rise, w, h, 0.6);
    a.gables(wall, color, d, rise, w, h);
  });
  a.side(b, 0, () => {
    const p = a.plain,
      W = 4.6,
      H = 4.2;
    p.box(mix(color, 0, 0.12), W, H, 0.12, 0, 0, 0.03);
    for (const s of [-1, 1]) {
      const x = (s * W) / 4;
      p.box(WHITE, 0.2, H, 0.08, x - W / 4 + 0.1, 0, 0.1)
        .box(WHITE, 0.2, H, 0.08, x + W / 4 - 0.1, 0, 0.1)
        .box(WHITE, W / 2, 0.2, 0.08, x, 0, 0.1)
        .box(WHITE, W / 2, 0.2, 0.08, x, H - 0.2, 0.1);
      for (const t of [-1, 1])
        p.add(
          new THREE.BoxGeometry(0.17, Math.hypot(W / 2, H) * 0.93, 0.06),
          WHITE,
          x,
          H / 2,
          0.1,
          0,
          0,
          t * Math.atan2(W / 2, H),
        );
    }
    // The hatch for the hay
    p.box(DARK, 1.7, 1.7, 0.06, 0, h + 0.4, 0.02)
      .box(WHITE, 2, 0.18, 0.1, 0, h + 0.22, 0.04)
      .box(WHITE, 2, 0.18, 0.1, 0, h + 2.1, 0.04);
    p.box(0xd9b45a, 1.4, 0.8, 0.5, 0, h + 0.4, 0.1).box(WOOD, 0.2, 0.2, 1.5, 0, h + 2.6, 0.5);
  });
  for (const s of [1, 3] as const)
    a.side(b, s, (len) => {
      for (const x of [-len * 0.3, 0, len * 0.3]) a.window(x, 1.7, 1.1, 1.1, WHITE);
    });
  // Bales beside the wall
  for (let i = 0; i < 5; i++)
    a.get('sand').add(
      new THREE.CylinderGeometry(0.75, 0.75, 1.2, 16),
      0xd9b04e,
      w / 2 + 1.2,
      i < 3 ? 0.75 : 2.05,
      -3 + (i % 3) * 1.6 + (i < 3 ? 0 : 0.8),
      0,
      0,
      Math.PI / 2,
    );
};

/** Without its blades: they turn, so they are drawn on their own. */
export const windmill: DrawBuilding = (a, b) => {
  const { w, h, color, accent } = b,
    wall = a.get('stucco'),
    r = w / 2,
    top = r * 0.62;
  a.plain.cylinder(CONCRETE, r + 0.3, r + 0.4, 0.5, 0, 0, 0, 24);
  const tower = new THREE.CylinderGeometry(top, r, h, 24, 1, true),
    uv = tower.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 2);
  wall.add(tower, color, 0, h / 2, 0);
  for (const [s, y] of [
    [0, 5.4],
    [1, 4],
    [2, 7],
    [3, 5],
  ] as const)
    a.side({ w: (r + top) * 0.98, d: (r + top) * 0.98 }, s, () =>
      a.window(0, y, 0.9, 1.1, WHITE, s ? undefined : accent),
    );
  a.side({ w: r * 1.94, d: r * 1.94 }, 0, () => a.door(0, accent, 1.2, 2.2));
  // A walk around the tower, and the cap
  a.plain.cylinder(WOOD, r + 1.1, r + 1.1, 0.14, 0, 3.4, 0, 24);
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * 6.283;
    a.plain.box(WOOD, 0.08, 1, 0.08, Math.sin(t) * (r + 1), 3.5, Math.cos(t) * (r + 1));
  }
  a.plain.add(new THREE.TorusGeometry(r + 1, 0.05, 6, 30), WOOD, 0, 4.5, 0, Math.PI / 2);
  a.get('tiles').add(new THREE.SphereGeometry(top + 0.45, 20, 10, 0, 6.283, 0, Math.PI / 2), accent, 0, h, 0);
  a.plain.cylinder(WHITE, top + 0.5, top + 0.5, 0.25, 0, h - 0.1, 0, 24);
};
/** Where the blades turn: height and distance from the middle. */
export const HUB = { up: 0.9, out: 3.3 };
