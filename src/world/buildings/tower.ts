import * as THREE from 'three';
import { pick } from '../../core/math';
import type { Architect, DrawBuilding } from './architect';
import { CONCRETE, METAL, mix, STONE, WHITE } from './colors';

function fireEscape(a: Architect, from: number, floors: number) {
  const x = -1.6,
    w = 3.4;
  for (let f = 0; f < floors; f++) {
    const y = from + f * 3.2 + 0.35;
    a.metal.box(METAL, w, 0.07, 1.1, x, y, 0.58);
    a.railing(w, 1.1, y, 0.95, x);
    if (f < floors - 1) {
      const dir = f % 2 ? 1 : -1;
      for (const z of [0.42, 0.85])
        a.metal.add(new THREE.BoxGeometry(4.1, 0.1, 0.05), METAL, x, y + 1.6, z, 0, 0, dir * 0.9);
      for (let i = 0; i < 9; i++)
        a.metal.box(METAL, 0.24, 0.03, 0.42, x + dir * (-1.15 + i * 0.29), y + 0.25 + i * 0.345, 0.63);
    }
  }
}

/** Tall houses: brick with fire escapes, or glass and balconies. */
export const tower: DrawBuilding = (a, b) => {
  const { w, d } = b,
    rng = a.rng,
    floors = Math.round(b.h / 3.2),
    G = 4.2;
  const style = pick(
    floors >= 9
      ? (['office', 'office', 'panel', 'brick'] as const)
      : (['brick', 'plaster', 'panel', 'office'] as const),
    rng,
  );
  const color = style === 'brick' ? mix(pick([0xa8543c, 0x8f4a3a, 0xc08a5e], rng), b.color, 0.2) : b.color;
  const stone = style === 'office' ? 0x6d747c : style === 'brick' ? STONE : WHITE;

  // Ground floor: lobby and shops behind glass on all four sides
  a.plain.box(mix(stone, 0x808080, 0.25), w, G, d);
  for (const s of [0, 1, 2, 3] as const)
    a.side(b, s, (len) => a.storefront(len - 0.8, 3.5, mix(stone, 0, 0.45), 0x3a3f4a, 'lobby'), 0.02);
  a.side(b, 0, () => {
    a.lobby(4.3, 3.1, style === 'office' ? 0xb08d57 : mix(stone, color, 0.5));
    a.plain.box(METAL, 5, 0.22, 2.4, 0, 3.35, 1.2);
    a.glass.box(0x7ea6b8, 4.7, 0.05, 2.1, 0, 3.58, 1.2);
    for (const s of [-1, 1]) a.metal.cylinder(METAL, 0.07, 0.07, 3.35, s * 2.2, 0, 2.1, 10);
  });
  a.plain.box(stone, w + 0.5, 0.35, d + 0.5, 0, G - 0.1);

  // The upper floors, tall ones step back near the top
  const step = floors >= 8 && style !== 'panel' ? 2 + Math.floor(rng() * 2) : 0,
    main = (floors - step) * 3.2,
    wall = a.get(style);
  wall.wall(color, w, main, d, 0, G, 0, 0, 3.2);
  let y = G + main,
    tw = w,
    td = d;
  if (step) {
    a.cornice(w, d, y - 0.2, stone);
    a.flatRoof(w, d, y + 0.24, stone);
    tw = w - 3.2;
    td = d - 3.2;
    wall.wall(color, tw, step * 3.2, td, 0, y + 0.24, 0, 0, 3.2);
    y += step * 3.2 + 0.24;
  }
  if (style === 'office') {
    for (const s of [0, 1, 2, 3] as const)
      a.side(b, s, (len) => {
        const n = Math.round(len / 3.2);
        for (let i = 0; i <= n; i++) a.metal.box(0x9aa3ab, 0.16, main, 0.34, -len / 2 + (len * i) / n, G, 0.12);
      });
    a.plain.box(0x59616a, tw + 0.2, 1.1, td + 0.2, 0, y - 0.1);
    a.flatRoof(tw, td, y + 0.6, 0x59616a);
  } else {
    if (style !== 'panel') {
      a.brackets({ w: tw, d: td }, y - 0.36, stone);
      a.cornice(tw, td, y, stone, 1.3);
      a.quoins(b, G + 0.3, main, stone);
    }
    a.flatRoof(tw, td, y + (style === 'panel' ? 0 : 0.56), style === 'panel' ? 0xd6d2c9 : color);
    if (style !== 'panel' && main > 10) a.plain.box(stone, w + 0.24, 0.2, d + 0.24, 0, G + 6.3);
  }
  if (style !== 'office')
    for (const s of [0, 1, 2, 3] as const)
      if (style !== 'brick' || s !== 1)
        a.side(b, s, (len) =>
          a.windowLedges(
            len,
            G,
            Math.min(4, Math.round(main / 3.2)),
            style === 'brick'
              ? { sill: 0.7, wide: 1.35 }
              : style === 'plaster'
                ? { sill: 0.56, wide: 1.22 }
                : { sill: 1.0, wide: 2.2 },
            stone,
          ),
        );
  if (style === 'panel') {
    const n = Math.round(w / 3.2),
      bay = w / n,
      tint = pick([0x9fd0dc, 0xe0a070, 0xa8c890], rng);
    for (const s of [0, 2] as const)
      a.side(b, s, () => {
        for (let f = 0; f < floors; f++)
          for (const i of [1, n - 2]) a.balcony(-w / 2 + (i + 0.5) * bay, G + f * 3.2 + 0.05, bay - 0.3, tint);
      });
  }
  if (style === 'brick') a.side(b, 1, () => fireEscape(a, G, Math.floor(main / 3.2)));

  // Life on the roof
  const r = y + 0.7;
  a.plain.box(CONCRETE, 3.6, 2.6, 3, -tw * 0.18, r, -td * 0.1).box(METAL, 4, 0.16, 3.4, -tw * 0.18, r + 2.6, -td * 0.1);
  a.aircon(tw * 0.24, r, td * 0.22);
  a.aircon(tw * 0.24, r, td * 0.22 - 2.2);
  if (style === 'brick') a.waterTank(tw * 0.2, r, -td * 0.24);
  a.roofThings(tw, td, r - 0.6);
  if (floors >= 9) {
    a.metal.cylinder(0xd5d9dd, 0.05, 0.12, 8, -tw * 0.18, r + 2.7, -td * 0.1, 8);
    for (let i = 0; i < 4; i++)
      a.metal.box(0xd5d9dd, 1.1 - i * 0.2, 0.05, 0.05, -tw * 0.18, r + 6.5 + i * 0.8, -td * 0.1);
    a.plain.ball(0xff3b30, 0.18, -tw * 0.18, r + 10.8, -td * 0.1, 10);
  }
};
