import type { DrawBuilding } from './architect';
import { css, WHITE } from './colors';

/** The hospital. */
export const hospital: DrawBuilding = (a, b) => {
  const { w, d, h } = b;
  a.plain.box(0xdfe4e8, w, 3.4, d);
  for (const s of [0, 1, 2, 3] as const)
    a.side(b, s, (len) => a.storefront(len - 0.6, 3.1, 0x7d8791, 0x5a8fb0, 'office'), 0.02);
  a.get('panel').wall(0xf4f7fa, w, h - 3.4, d, 0, 3.4, 0, 0, 3.2);
  for (const y of [3.3, h - 0.1]) a.plain.box(b.accent, w + 0.2, 0.3, d + 0.2, 0, y);
  // A glass stairwell and the entrance for ambulances
  a.get('office').wall(0xd6e4ea, 6.4, h + 1.6, 2, -w * 0.32, 0, d / 2 + 0.2, 0, 3.2);
  a.side(b, 0, () => {
    a.plain.box(b.accent, 10, 0.4, 5, 4, 3.5, 2.5).box(WHITE, 10.1, 0.14, 5.1, 4, 3.62, 2.5);
    for (const x of [-0.6, 8.6]) a.metal.cylinder(0xc9cdd1, 0.14, 0.14, 3.5, x, 0, 4.6, 12);
    a.within(4, 0, 0, () => a.sign(b.sign!, 9.5, 1.3, '#ffffff', css(b.accent), 5.2, 0.24));
  });
  a.flatRoof(w, d, h + 0.2, 0xe6eaed);
  a.plain.box(b.accent, 1.3, 4.6, 0.7, 6, h + 0.9, 0).box(b.accent, 4.6, 1.3, 0.72, 6, h + 2.55, 0);
  for (const x of [-14, -10.5, 14]) a.aircon(x, h + 0.3, -4, 1.2);
};
