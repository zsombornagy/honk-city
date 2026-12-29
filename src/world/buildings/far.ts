import * as THREE from 'three';

import type { Building, BuildingKind } from '../plan';
import type { Architect } from './architect';
import { mix } from './colors';

/** Far versions are a little smaller, so that they disappear inside of the real house when that is built. */
const INSET = 0.3;

const hut = (a: Architect, b: Building, rise: number, ridgeToTheRoad = false) => {
  const w = b.w - INSET,
    d = b.d - INSET,
    h = b.h - 0.1,
    wall = a.get('stucco');
  wall.wall(b.color, w, h, d);
  const draw = (W: number, D: number) => {
    a.gables(wall, b.color, W, rise, D, h);
    const t = a.get('tiles'),
      out = 0.25;
    for (const s of [1, -1])
      t.poly(
        b.accent,
        [
          [(-s * W) / 2, h - 0.05, s * (D / 2 + out)],
          [(s * W) / 2, h - 0.05, s * (D / 2 + out)],
          [(s * W) / 2, h + rise, 0],
          [(-s * W) / 2, h + rise, 0],
        ],
        5,
      );
  };
  if (ridgeToTheRoad) a.side({ w: 0, d: 0 }, 1, () => draw(d, w));
  else draw(w, d);
  // Rows of dark windows are enough to make a box a house.
  a.side({ w, d }, 0, (len) => {
    const n = Math.max(2, Math.round(len / 2.6));
    for (let y = 0.9; y + 1.3 < h; y += 2.85)
      for (let i = 0; i < n; i++) a.plain.box(0x3d4a55, 0.95, 1.2, 0.08, -len / 2 + ((i + 0.5) * len) / n, y, 0);
  });
};
/** A house whose roof slopes on all four sides: it fits inside of every kind of roof that a house can have. */
function hipped(a: Architect, b: Building) {
  const w = b.w - INSET,
    d = b.d - INSET;
  a.get('stucco').wall(b.color, w, b.h - 0.1, d);
  a.hipRoof(b.accent, w, 2, d, b.h - 0.1, -0.1);
  for (const s of [0, 2] as const)
    a.side({ w, d }, s, (len) => {
      for (let y = 0.95; y + 1.3 < b.h; y += 2.9)
        for (const x of [-len * 0.32, len * 0.32]) a.plain.box(0x3d4a55, 1.2, 1.3, 0.08, x, y, 0);
    });
}
const block = (a: Architect, b: Building, kind: 'office' | 'plaster', from = 0) => {
  const w = b.w - 1.6,
    d = b.d - 1.6;
  a.plain.box(mix(b.accent, 0x808080, 0.5), w, from + 0.1, d);
  a.get(kind).wall(b.color, w, b.h - from, d, 0, from, 0, 0, 3.2);
  a.plain.box(0x77736d, w - 0.3, 0.3, d - 0.3, 0, b.h);
};

/** What one sees of a building from another town: a shape with the right colours. */
export const FAR: Partial<Record<BuildingKind, (a: Architect, b: Building) => void>> = {
  house: hipped,
  timber: (a, b) => hut(a, b, b.d * 0.5),
  chalet: (a, b) => hut(a, b, b.w * 0.24, true),
  barn: (a, b) => hut(a, b, 3.1, true),
  shop: (a, b) => block(a, b, 'plaster', 3.8),
  tower: (a, b) => block(a, b, 'plaster', 4),
  shed: (a, b) => hut(a, b, 1),
  diner: (a, b) => a.plain.box(0xc4ccd2, b.w - INSET, b.h - INSET, b.d - INSET),
  fuel: (a, b) => a.plain.box(b.color, b.w - INSET, 0.5, b.d * 0.6, 0, b.h + 0.1, b.d * 0.2),
  church(a, b) {
    const T = b.w * 0.52,
      tall = b.h * 2.1;
    hut(a, { ...b, w: b.w - 0.2, d: b.d - T }, b.w * 0.55, true);
    a.within(0, 0, b.d / 2 - T / 2, () => {
      a.get('stucco').wall(b.color, T - INSET, tall, T - INSET);
      a.spire(b.accent, T - INSET, tall * 0.58, tall + 0.4, 0);
    });
  },
  townHall(a, b) {
    hut(a, b, 3.6);
    a.get('stucco').wall(b.color, 2.9, b.h + 7.6, 2.9);
    a.spire(b.accent, 2.9, 4, b.h + 8, 0);
  },
  skyscraper(a, b) {
    if (b.h < 140) {
      block(a, { ...b, w: b.w * 0.72, d: b.d * 0.6, h: b.h * 0.72 }, 'office', 5);
      return;
    }
    const g = new THREE.CylinderGeometry(b.w * 0.2, b.w * 0.44, b.h * 0.9, 8, 1, true).toNonIndexed(),
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 16, uv.getY(i) * 24);
    a.get('office').add(g, b.color, 0, b.h * 0.45, 0);
  },
};
export function drawFar(a: Architect, b: Building) {
  const draw = FAR[b.kind];
  if (draw) a.build(b, draw);
  return !!draw;
}
