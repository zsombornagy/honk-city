import { describe, expect, it } from 'vitest';
import { land, TOWN_WALL } from '../src/world/plan';
import { countryWalks, slabAt } from '../src/world/walks';

const steps = countryWalks().flatMap((w) => Array.from({ length: 40 }, (_, i) => w.at((i / 40) * w.length)));

describe('where people walk on the island', () => {
  it('is never under a pavement', () => {
    const under = steps.map(({ x, y, z }) => (slabAt(x, z) ?? y) - y);
    expect(Math.max(...under)).toBeLessThan(0.05);
  });
  it('is higher than the ground on the pavements of Tootopolis and on the market', () => {
    const above = (list: typeof steps) => list.map(({ x, z }) => (slabAt(x, z) ?? -9) - land.drawn(x, z));
    const city = steps.filter((s) => s.z > -400 && slabAt(s.x, s.z) !== undefined);
    expect(city.length).toBeGreaterThan(1000);
    expect(Math.min(...above(city))).toBeGreaterThan(0.1);
    expect(slabAt(TOWN_WALL.x + 20, TOWN_WALL.z)! - land.drawn(TOWN_WALL.x + 20, TOWN_WALL.z)).toBeCloseTo(0.13);
  });
  it('has no slab in the wild', () => {
    expect(slabAt(-560, -250)).toBeUndefined();
  });
});
