import type { DrawBuilding } from './architect';
import { CONCRETE, DARK, METAL, mix, WHITE } from './colors';

/** Garages, sheds and workshops behind the houses of a village; the big ones are halls with several gates. */
export const shed: DrawBuilding = (a, b) => {
  const { w, d, h, color, accent } = b,
    big = h > 5,
    rng = a.rng,
    wall = a.get(big ? 'panel' : rng() < 0.5 ? 'siding' : 'stucco'),
    rise = big ? 1.6 : Math.min(1.6, d * 0.2);
  a.plain.box(CONCRETE, w + 0.1, 0.25, d + 0.1);
  wall.wall(color, w, h, d);
  a.gableRoof(accent, w, rise, d, h, 0.25);
  a.gables(wall, color, w, rise, d, h);
  a.side(b, 0, () => {
    const gate = big ? 4 : Math.min(2.6, w - 1),
      high = big ? 4.2 : 2.15,
      count = Math.max(1, Math.min(6, Math.floor((w - 0.6) / (big ? 9 : 3.4))));
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count - 0.5) * w;
      a.plain.box(DARK, gate + 0.2, high + 0.1, 0.06, x, 0, 0.01);
      for (let y = 0; y + 0.3 < high; y += 0.36)
        a.metal.box(i % 2 ? METAL : 0xd4d8da, gate, 0.33, 0.06, x, y + 0.03, 0.04);
    }
  });
  for (const s of [1, 3] as const)
    a.side(b, s, (len) => {
      if (len < 4) return;
      const n = Math.max(1, Math.min(6, Math.floor(len / 7)));
      for (let i = 0; i < n; i++) a.window(((i + 0.5) / n - 0.5) * len, h * 0.45, 0.9, 0.7, mix(accent, WHITE, 0.6));
    });
};
