import type { DrawBuilding } from './architect';
import { css, DARK, mix, WHITE, WOOD } from './colors';

/** A wooden stand with a counter to the front, open on three sides above it. The Wet Duck runs it in summer. */
export const bar: DrawBuilding = (a, b) => {
  const { w, d, h, color, accent } = b,
    p = a.plain;
  p.box(mix(WOOD, 0, 0.3), w, 0.12, d);
  // The back wall with its shelves, and half walls around the rest
  p.box(color, w, h, 0.12, 0, 0, -d / 2 + 0.06);
  for (const s of [-1, 1]) p.box(color, 0.12, 1.05, d, s * (w / 2 - 0.06), 0, 0);
  for (let i = 0; i < 12; i++)
    p.box(i % 2 ? color : mix(color, 0, 0.12), w / 12, 1.05, 0.1, -w / 2 + ((i + 0.5) * w) / 12, 0, d / 2 - 0.05);
  p.box(WOOD, w + 0.3, 0.09, 0.62, 0, 1.05, d / 2 - 0.1);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) p.box(mix(WOOD, 0, 0.35), 0.14, h, 0.14, sx * (w / 2 - 0.07), 0, sz * (d / 2 - 0.07));
  for (const [row, y] of [1.25, 1.75].entries()) {
    p.box(WOOD, w - 0.5, 0.05, 0.28, 0, y, -d / 2 + 0.26);
    for (let i = 0; i < 16; i++) {
      const x = -w / 2 + 0.55 + (i * (w - 1.1)) / 15,
        tint = [0x4f9a5a, 0xd9a03a, 0xc4523f, 0x5a8fc8, 0xe9dfc6][Math.floor(a.rng() * 5)];
      p.cylinder(tint, 0.05, 0.06, 0.24 + row * 0.04, x, y + 0.05, -d / 2 + 0.26, 7);
    }
  }
  // Mugs that nobody has collected, and a barrel
  for (let i = 0; i < 5; i++)
    p.cylinder(WHITE, 0.055, 0.045, 0.1, w / 2 - 0.5 - (i % 3) * 0.13, 1.14 + Math.floor(i / 3) * 0.1, d / 2 - 0.1, 8);
  p.cylinder(WOOD, 0.34, 0.34, 0.85, -w / 2 - 0.55, 0, d / 2 - 0.5, 14);
  for (const y of [0.16, 0.6]) a.metal.cylinder(DARK, 0.355, 0.355, 0.05, -w / 2 - 0.55, y, d / 2 - 0.5, 14);
  p.box(mix(accent, 0, 0.25), w + 0.5, 0.14, d + 0.5, 0, h);
  a.side(b, 0, () => a.awning(w + 0.4, h - 0.02, accent));
  a.sign(b.sign!, w - 1, 0.7, css(mix(accent, 0, 0.35)), undefined, h + 0.62, d / 2 + 0.1);
};
