import { pick } from '../../core/math';
import type { DrawBuilding } from './architect';
import { css, METAL, mix, STONE, WHITE } from './colors';
import { waresOf } from './wares';

/** A shop on the street and flats above it. */
export const shop: DrawBuilding = (a, b) => {
  const { w, d, h } = b,
    rng = a.rng,
    wares = waresOf(b.sign, b.x * 7 + b.z),
    G = 3.9,
    style = pick(['brick', 'plaster', 'plaster'] as const, rng);
  const color = style === 'brick' ? mix(0xb0583f, b.color, 0.3) : b.color,
    frame = pick([0x2f4a3f, 0x3a3f4a, 0x6b3434, 0xe9e4d8, b.accent], rng);
  a.get(style === 'brick' ? 'bricks' : 'stucco').wall(color, w, G, d);
  a.side(b, 0, () => {
    a.storefront(w - 0.6, 3, frame, b.accent, wares);
    a.awning(w - 1.2, 3.05, b.accent);
  });
  a.plain.box(mix(frame, 0, 0.15), w + 0.1, 0.55, d + 0.1);
  for (const s of [1, 2, 3] as const)
    a.side(b, s, (len) => {
      // At a corner the shop window goes around it. The part behind is for deliveries.
      const around = s === b.corner ? (s === 1 ? -1 : 1) : 0;
      for (const x of [-len * 0.3, len * 0.3]) if (x * around <= 0) a.window(x, 1.05, 1.7, 1.9, frame);
      if (around) {
        a.within((around * len) / 4 - around * 0.15, 0, 0, () => {
          a.storefront(len / 2 - 0.3, 3, frame, undefined, wares);
          a.awning(len / 2 - 0.5, 3.05, b.accent);
        });
        return;
      }
      if (s === 2) {
        a.door(0, METAL, 1.1, 2.2);
        a.plain.box(METAL, 1.6, 0.1, 0.9, 0, 2.5, 0.45);
      } else if (rng() < 0.7) {
        a.metal.cylinder(METAL, 0.05, 0.05, G, len * 0.46, 0, 0.12, 8);
        a.plain.box(0x7b8188, 0.6, 0.8, 0.25, 0, 1.2, 0.12);
      }
    });
  a.side(b, 0, () =>
    a.sign(b.sign!, w - 3.6, 0.85, css(mix(frame, 0, frame === 0xe9e4d8 ? 0.75 : 0.1)), undefined, 3.62, 0.22),
  );
  if (h > 5) {
    a.plain.box(STONE, w + 0.3, 0.2, d + 0.3, 0, G);
    a.get(style).wall(color, w, h - G + 0.6, d, 0, G + 0.2, 0, 0, 3.2);
    const floors = Math.max(1, Math.round((h - G + 0.6) / 3.2));
    for (const s of [0, 2] as const)
      a.side(b, s, (len) =>
        a.windowLedges(
          len,
          G + 0.2,
          floors,
          style === 'brick' ? { sill: 0.7, wide: 1.35 } : { sill: 0.56, wide: 1.22, lintel: 2.62 },
          STONE,
          (h - G + 0.6) / floors,
        ),
      );
    if (style === 'plaster' && rng() < 0.7) a.quoins(b, G + 0.25, h - G, WHITE);
    if (rng() < 0.6)
      a.side(b, 0, () => {
        for (const x of h > 9 ? [-w / 5, w / 5] : [0]) a.balcony(x, G + 0.35, 2.7, undefined);
      });
  }
  const top = h > 5 ? h + 0.8 : G;
  if (style === 'plaster') a.brackets(b, top - 0.36, WHITE);
  a.cornice(w, d, top, style === 'brick' ? STONE : WHITE);
  if (h > 9 && rng() < 0.65)
    a.within(0, top + 0.44, 0, () => {
      // Steep attic with dormers, like old town houses
      const c = 0x4b5560,
        x = w / 2,
        z = d / 2,
        i = 1.4,
        r = 2.6,
        t = a.get('tiles');
      for (const s of [1, -1]) {
        t.poly(
          c,
          [
            [-x * s, 0, z * s],
            [x * s, 0, z * s],
            [(x - i) * s, r, (z - i) * s],
            [-(x - i) * s, r, (z - i) * s],
          ],
          5,
        );
        t.poly(
          c,
          [
            [x * s, 0, z * s],
            [x * s, 0, -z * s],
            [(x - i) * s, r, -(z - i) * s],
            [(x - i) * s, r, (z - i) * s],
          ],
          5,
        );
      }
      a.plain.box(0x6a6f76, w - i * 2 + 0.2, 0.12, d - i * 2 + 0.2, 0, r);
      for (const sx of [-w * 0.28, 0, w * 0.28])
        a.within(sx, 0.3, z - 0.9, () => {
          a.plain.box(WHITE, 1.5, 1.8, 1.2).box(c, 1.8, 0.14, 1.5, 0, 1.8);
          a.side({ w: 1.5, d: 1.2 }, 0, () => a.window(0, 0.4, 1, 1.2));
        });
      a.chimney(w * 0.38, r - 1.2, -d * 0.2, 2.6);
    });
  else
    a.within(0, top + 0.44, 0, () => {
      a.flatRoof(w, d, 0, color);
      a.aircon(-w * 0.25, 0.1, -d * 0.15);
      a.aircon(w * 0.2, 0.1, d * 0.1, 0.8);
      a.roofThings(w, d, 0.08);
    });
};
