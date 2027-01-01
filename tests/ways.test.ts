import { describe, expect, it } from 'vitest';
import { BLOCKS, doorPath, doorPaths, HONK_CITY, halfAt, land, paintAt, planCountry } from '../src/world/plan';

const { buildings, squares } = planCountry();

describe('the way from a door to the road', () => {
  it('begins in front of the house and ends right at a road', () => {
    const all = doorPaths();
    expect(all.length).toBeGreaterThan(60);
    for (const { from, to } of all) {
      const place = `${from.x.toFixed(0)}, ${from.z.toFixed(0)}`;
      expect(land.roads.near(from.x, from.z), place).toBeUndefined();
      expect(land.roads.near(to.x, to.z), place).toBeDefined();
    }
  });
  it('crosses no other house', () => {
    for (const { from, to, wide } of doorPaths())
      for (let t = 0.05; t < 1; t += 0.05) {
        const x = from.x + (to.x - from.x) * t,
          z = from.z + (to.z - from.z) * t;
        for (const b of buildings) {
          const yaw = (b.facing * Math.PI) / 2 + (b.yaw ?? 0),
            dx = x - b.x,
            dz = z - b.z,
            along = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)),
            out = Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw));
          expect(along < b.w / 2 + wide / 4 && out < b.d / 2 - 0.05, `${b.sign ?? b.kind} at ${b.x}, ${b.z}`).toBe(
            false,
          );
        }
      }
  });
  it('is there for every village shop, and wider there than at a house', () => {
    const signs = [
      'EGGS & LEGS',
      'CABBAGES!',
      'THE WET DUCK',
      'BAIT & CAKE',
      'FLOUR POWER',
      'DUSTY SPOON',
      'YODEL HUT',
    ];
    const wide = (sign: string) => doorPath(buildings.find((b) => b.sign === sign)!, squares)?.wide ?? 0;
    for (const sign of signs) expect(wide(sign), sign).toBeGreaterThan(1);
    expect(wide('EGGS & LEGS')).toBeGreaterThan(2);
  });
  it('opens towards the road', () => {
    const path = doorPaths()[0];
    expect(halfAt(path, 1, 0)).toBeGreaterThan(halfAt(path, 0.5, 2.5) * 1.5);
  });
});

describe('paint on the streets of Honk City', () => {
  it('points ahead only where one can drive on', () => {
    expect(HONK_CITY).toBe(true);
    // In the middle of the city one always can.
    for (const end of [-1, 1] as const) for (const ns of [true, false]) expect(paintAt(ns, 3, 2, end).ahead).toBe(true);
    // At the edge there is the sea, apart from the four bridges.
    const edge = (ns: boolean, end: 1 | -1) =>
      Array.from({ length: BLOCKS + 1 }, (_, road) => road).filter(
        (road) => paintAt(ns, road, end > 0 ? BLOCKS - 1 : 0, end).ahead,
      );
    expect([edge(true, -1), edge(true, 1), edge(false, 1), edge(false, -1)]).toEqual([[5], [3], [1], [5]]);
  });
  it('has no stripes that lead into the meadow', () => {
    for (const ns of [true, false])
      for (const end of [-1, 1] as const) {
        expect(paintAt(ns, 0, 2, end).zebra).toBe(false);
        expect(paintAt(ns, BLOCKS, 2, end).zebra).toBe(false);
        expect(paintAt(ns, 1, 0, end).zebra).toBe(true);
      }
  });
});
