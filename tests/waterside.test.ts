import { describe, expect, it } from 'vitest';
import { watersideWalls } from '../src/world/island/waterside';
import {
  atWaterside,
  BAR,
  BEACH,
  BOATS,
  coast,
  doorPath,
  FISHING,
  freshWater,
  land,
  makeLayout,
  planCountry,
  shore,
  waterWays,
} from '../src/world/plan';

const country = planCountry(),
  near = (p: { x: number; z: number }, reach: number) =>
    country.props.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < reach);

describe('the fishing spot at the lake', () => {
  it('is on the bank: dry, but with water right in front of it', () => {
    expect(freshWater(FISHING.x, FISHING.z)).toBeUndefined();
    expect(freshWater(FISHING.x, FISHING.z - 7)).toBeDefined();
    const seat = near(FISHING, 5).find((p) => p.kind === 'angler')!;
    expect(seat.y).toBeCloseTo(land.open(seat.x, seat.z), 3);
  });
  it('has a way that leads to Lake Road', () => {
    const { to } = waterWays()[0].path;
    expect(land.roads.near(to.x, to.z)?.road.name).toBe('Lake Road');
  });
});

describe('the bar at the river', () => {
  const bar = country.buildings.find((b) => b.kind === 'bar')!;
  it('is the last building, so that no other one has a new number', () => {
    expect(country.buildings.at(-1)).toBe(bar);
  });
  it('has a way from River Road to its counter', () => {
    const path = doorPath(bar, country)!;
    expect(land.roads.near(path.to.x, path.to.z)?.road.name).toBe('River Road');
  });
  it('has tables on dry land between it and the water', () => {
    const tables = near(BAR, 25).filter((p) => p.kind === 'table' || p.kind === 'chair');
    expect(tables.length).toBeGreaterThan(4);
    for (const { x, z } of tables) {
      expect(x).toBeGreaterThan(BAR.x + bar.w / 2);
      expect(freshWater(x, z), `${x}, ${z}`).toBeUndefined();
      expect(land.roads.near(x, z, 1) ?? land.roads.overAt(x, z, 1)).toBeUndefined();
    }
    expect(freshWater(BAR.x + 28, BAR.z)).toBeDefined();
  });
});

describe('the beach in the south', () => {
  it('lies on the sand, far from the ramps', () => {
    const things = near(BEACH, 12);
    expect(things.some((p) => p.kind === 'parasol')).toBe(true);
    for (const { x, z, kind } of things) expect(shore(x, z), `${kind} at ${x}, ${z}`).toBeLessThan(-1.5);
    for (const r of makeLayout().ramps) expect(Math.hypot(r.x - BEACH.x, r.z - BEACH.z)).toBeGreaterThan(60);
  });
  it('has a way to the last street that meets no tree', () => {
    const { from, to, wide } = waterWays()[1].path,
      long = Math.hypot(to.x - from.x, to.z - from.z);
    for (const t of makeLayout().trees) {
      const k = Math.max(
          0,
          Math.min(1, ((t.x - from.x) * (to.x - from.x) + (t.z - from.z) * (to.z - from.z)) / long ** 2),
        ),
        d = Math.hypot(t.x - from.x - (to.x - from.x) * k, t.z - from.z - (to.z - from.z) * k);
      expect(d, `tree at ${t.x.toFixed(0)}, ${t.z.toFixed(0)}`).toBeGreaterThan(wide / 2 + 0.3);
    }
  });
});

describe('boats on land', () => {
  it('stop a car, and lie neither in the sea nor in a road', () => {
    expect(watersideWalls().length).toBe(BOATS.length);
    for (const { x, z } of BOATS) {
      expect(land.roads.near(x, z, 2)).toBeUndefined();
      expect(atWaterside(x, z) || shore(x, z) < -1.5, `${x}, ${z}`).toBe(true);
    }
    expect(coast(BOATS[0].x, BOATS[0].z)).toBeGreaterThan(30);
  });
});
