import { describe, expect, it } from 'vitest';
import {
  BLOCKS,
  doorPath,
  doorPaths,
  HONK_CITY,
  halfAt,
  land,
  makeLayout,
  paintAt,
  planCountry,
  townAt,
  trodden,
} from '../src/world/plan';
import { nearestOn } from '../src/world/plan/island/curve';
import { GRID } from '../src/world/plan/island/land';

const { buildings, squares, props } = planCountry();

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
  it('has no lamp and nothing else standing in it', () => {
    for (const { from, to, wide } of doorPaths())
      for (const p of props)
        expect(
          nearestOn(from.x, from.z, to.x, to.z, p.x, p.z).d,
          `${p.kind} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`,
        ).toBeGreaterThan(wide / 2);
  });
  it('is not in the two towns, where there is pavement', () => {
    for (const { from } of doorPaths()) expect(['oldTown', 'newCity']).not.toContain(townAt(from.x, from.z)?.id);
  });
  it('has no tall grass in it, although the map of the meadow is coarse', () => {
    const all = doorPaths();
    for (const { from, to } of all)
      for (let t = 0.1; t < 1; t += 0.1) {
        const u = (from.x + (to.x - from.x) * t) / GRID,
          v = (from.z + (to.z - from.z) * t) / GRID,
          i = Math.floor(u),
          j = Math.floor(v),
          grows = (a: number, b: number) => (trodden(all, a * GRID, b * GRID) ? 0 : 1),
          [a, b] = [u - i, v - j],
          grass =
            (grows(i, j) * (1 - a) + grows(i + 1, j) * a) * (1 - b) +
            (grows(i, j + 1) * (1 - a) + grows(i + 1, j + 1) * a) * b;
        expect(grass, `${from.x.toFixed(0)}, ${from.z.toFixed(0)}`).toBeLessThan(0.3);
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
    const wide = (sign: string) => doorPath(buildings.find((b) => b.sign === sign)!, { squares, props })?.wide ?? 0;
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

describe('the driveways of the garage and the fire station', () => {
  it('have no lamp in front of a door', () => {
    const layout = makeLayout();
    for (const kind of ['garage', 'fireStation'] as const) {
      const b = layout[kind],
        out = b.facing === 0 ? 1 : -1;
      const lamps = layout.props.filter(
        (p) => p.kind === 'lamp' && Math.abs(p.x - b.x) < 12.8 && (p.z - b.z) * out > 0 && Math.abs(p.z - b.z) < 15,
      );
      expect(lamps, kind).toEqual([]);
    }
  });
});
