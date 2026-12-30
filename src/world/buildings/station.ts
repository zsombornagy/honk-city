import type { DrawBuilding } from './architect';
import { CONCRETE, css, mix, STONE, WHITE } from './colors';

/** A small railway station. Its front looks at the yard, and its back at the platform. */
export const station: DrawBuilding = (a, b) => {
  const { w, d, h, color, accent } = b,
    wall = a.get('stucco'),
    green = 0x3f6f57;
  a.plain.box(CONCRETE, w + 0.4, 0.35, d + 0.3);
  a.get('bricks').wall(0xb5694a, w + 0.06, 0.95, d + 0.06);
  wall.wall(color, w, h, d);
  a.quoins(b, 0.95, h - 1, STONE);
  a.cornice(w, d, h, STONE, 0.7);
  a.gableRoof(accent, w, 2.1, d, h + 0.2, 0.5);
  a.gables(wall, color, w, 2.1, d, h + 0.2);
  // One pointed roof over the door, on both sides
  for (const s of [0, 2] as const)
    a.side(b, s, () => {
      a.door(0, green, 1.7, 2.35);
      for (const x of [-4.3, -2.3, 2.3, 4.3]) a.window(x, 1, 1.15, 1.6, WHITE, undefined);
      wall.wall(color, 3.6, 1.5, 0.5, 0, h, -0.2);
      wall.poly(color, [
        [-1.8, h + 1.5, 0.05],
        [1.8, h + 1.5, 0.05],
        [0, h + 2.7, 0.05],
      ]);
      a.plain.box(mix(accent, WHITE, 0.3), 3.8, 0.12, 0.6, 0, h + 1.44, -0.16);
    });
  a.side(b, 0, () => {
    a.sign(b.sign!, 5.6, 0.72, css(green), '#fff3d0', h - 0.1, 0.16);
    a.awning(3, 2.95, green, 0, 1.2);
    for (const x of [-3.3, 3.3]) a.flowerBox(x, 0.72, 2.6);
  });
  for (const s of [1, 3] as const)
    a.side(b, s, () => {
      a.window(0, 1, 1.2, 1.6, WHITE);
    });
  a.chimney(w * 0.3, h + 1.4, -0.7, 1.9);
};
