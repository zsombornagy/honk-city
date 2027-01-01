import { describe, expect, it } from 'vitest';
import { directionOf, land, makeGround, makeLayout, type Point, shore } from '../src/world/plan';
import { HEADLANDS, ISLAND_HALF, inPond, meadowLine, pondEdge, pondLine, shoreLine } from '../src/world/plan/grid';

import { SEA } from '../src/world/plan/island/shape';

const layout = makeLayout(),
  ground = makeGround(layout),
  line = shoreLine(),
  /** Where the bridges begin. */
  BRIDGES = [
    [144, -266],
    [266, -144],
    [-266, 144],
    [0, 292],
  ] as const,
  /** How far out of the old square a place is. */
  out = (p: Point) => Math.max(Math.abs(p.x), Math.abs(p.z)) - ISLAND_HALF;

describe('the coast of Honk City', () => {
  it('is drawn where the wheels get wet', () => {
    for (const p of line) expect(Math.abs(shore(p.x, p.z))).toBeLessThan(0.01);
    // Not where the roads go on over the water
    const bridge = (p: Point) => BRIDGES.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 25);
    for (const p of shoreLine(-3).filter((p) => !bridge(p)))
      expect(ground.surface(p.x, p.z), `${p.x}, ${p.z}`).not.toBe('water');
    // The wet sand is drawn up to five metres out. Behind it one wades, and how far is a matter of the car.
    // Beside the low end of a bridge it is deep.
    for (const [out, kind] of [
      [7, 'ford'],
      [24, 'ford'],
    ] as const)
      for (const p of shoreLine(out).filter((p) => !land.lowBridge(p.x, p.z, SEA) && !bridge(p)))
        expect(ground.surface(p.x, p.z), `${p.x}, ${p.z}`).toBe(kind);
  });
  it('is no square: every side goes in and out', () => {
    const sides: ((p: Point) => boolean)[] = [(p) => p.x > 180, (p) => p.x < -180, (p) => p.z > 180, (p) => p.z < -180];
    for (const side of sides) {
      // Without the corners, which were always round
      const outs = line.filter((p) => side(p) && Math.min(Math.abs(p.x), Math.abs(p.z)) < 170).map(out);
      expect(Math.max(...outs) - Math.min(...outs)).toBeGreaterThan(18);
    }
  });
  it('has no gap or sharp corner', () => {
    line.forEach((p, i) => {
      const q = line[(i + 1) % line.length];
      expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(8);
    });
  });
  it('has a beach all around, never very narrow', () => {
    for (const p of meadowLine()) {
      expect(shore(p.x, p.z)).toBeLessThan(-5);
      expect(shore(p.x, p.z)).toBeGreaterThan(-31);
    }
  });
  it('leaves everything on dry land that stood there before', () => {
    for (const t of layout.trees) expect(shore(t.x, t.z), `tree ${t.x} ${t.z}`).toBeLessThan(-4);
    for (const p of layout.props) expect(shore(p.x, p.z), `${p.kind} ${p.x} ${p.z}`).toBeLessThan(-4);
    for (const s of layout.stars) expect(shore(s.x, s.z), `star ${s.x} ${s.z}`).toBeLessThan(-4);
  });
  it('stays where it was at the bridges', () => {
    for (const [x, z] of BRIDGES) expect(Math.abs(shore(x, z))).toBeLessThan(1);
  });
  it('has trees on its headlands, and none in the way of a jump', () => {
    for (const h of HEADLANDS)
      expect(
        layout.trees.filter((t) => Math.hypot(t.x - h.x, t.z - h.z) < h.reach && out(t) > -3).length,
      ).toBeGreaterThan(2);
    for (const r of layout.ramps) {
      const [dx, dz] = directionOf(r.facing);
      for (const t of layout.trees) {
        const ahead = (t.x - r.x) * dx + (t.z - r.z) * dz,
          beside = Math.abs((t.x - r.x) * dz - (t.z - r.z) * dx);
        if (ahead > -60 && ahead < 60 && Math.abs(out(t)) < 30 && out(t) > -3) expect(beside).toBeGreaterThan(7);
      }
    }
  });
});

describe('the pond', () => {
  const lake = layout.blocks.find((b) => b.kind === 'lake')!;
  it('is wet exactly where it is drawn', () => {
    for (const p of pondLine(-0.3)) expect(ground.surface(lake.x + p.x, lake.z + p.z)).toBe('ford');
    for (const p of pondLine(0.3)) expect(ground.surface(lake.x + p.x, lake.z + p.z)).not.toBe('ford');
    expect(inPond(0, 0)).toBe(true);
  });
  it('is not round', () => {
    const edges = Array.from({ length: 60 }, (_, i) => pondEdge((i / 60) * Math.PI * 2));
    expect(Math.max(...edges) - Math.min(...edges)).toBeGreaterThan(3);
  });
});
