import { describe, expect, it } from 'vitest';
import { type Building, directionOf, freshWater, land, type Point, planCountry, TOWNS } from '../src/world/plan';

const { buildings, props, trees } = planCountry();

/** The four corners of a house on the ground. */
function corners(b: Building, shrink = 0): Point[] {
  const yaw = Math.atan2(...(directionOf(b.facing) as [number, number])) + (b.yaw ?? 0),
    s = Math.sin(yaw),
    c = Math.cos(yaw),
    w = b.w / 2 - shrink,
    d = b.d / 2 - shrink;
  return [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ].map(([x, z]) => ({ x: b.x + x * c + z * s, z: b.z + z * c - x * s }));
}
/** Two houses overlap when no side of one of them has the whole other house in front of it. */
function overlap(a: Point[], b: Point[]): boolean {
  for (const [p, q] of [
    [a, b],
    [b, a],
  ])
    for (let i = 0; i < 4; i++) {
      const u = p[i],
        v = p[(i + 1) % 4],
        nx = v.z - u.z,
        nz = u.x - v.x,
        inside = Math.sign((p[(i + 2) % 4].x - u.x) * nx + (p[(i + 2) % 4].z - u.z) * nz);
      if (q.every((o) => ((o.x - u.x) * nx + (o.z - u.z) * nz) * inside <= 0)) return false;
    }
  return true;
}
const name = (b: Building) => `${b.kind} at ${Math.round(b.x)}, ${Math.round(b.z)}`;

describe('the towns of the island', () => {
  it('all have houses', () => {
    const counts = TOWNS.map(({ at, half }) => [
      buildings.filter((b) => Math.abs(b.x - at[0]) < half[0] + 40 && Math.abs(b.z - at[1]) < half[1] + 40).length,
    ]);
    expect(Math.min(...counts.flat())).toBeGreaterThan(5);
    expect(buildings.length).toBeLessThan(700);
  });
  it('have everything that was wished for', () => {
    const signs = buildings.map((b) => b.sign);
    for (const sign of ['CABBAGES!', 'EGGS & LEGS', 'THE WET DUCK', 'BAIT & CAKE', 'FLOUR POWER', 'DUSTY SPOON'])
      expect(signs).toContain(sign);
    for (const sign of ['GLUG GLUG', 'YODEL HUT']) expect(signs).toContain(sign);
    const count = (kind: string) => buildings.filter((b) => b.kind === kind).length;
    expect([count('church'), count('barn'), count('windmill'), count('townHall'), count('statue')]).toEqual([
      2, 4, 3, 1, 1,
    ]);
  });
  it('have no house on a road', () => {
    const bad = buildings.filter((b) =>
      [...corners(b), { x: b.x, z: b.z }].some((p) => {
        const place = land.roads.near(p.x, p.z, 0);
        // Stations stand on the edge of their own yard.
        return place && place.d < place.road.half && b.kind !== 'station';
      }),
    );
    expect(bad.map(name)).toEqual([]);
  });
  it('have no house in the water, and none that floats', () => {
    const wet = buildings.filter((b) =>
        corners(b).some((p) => freshWater(p.x, p.z) !== undefined || land.height(p.x, p.z) < 0.5),
      ),
      floating = buildings.filter((b) => corners(b).some((p) => (b.y ?? 0) - land.height(p.x, p.z) > 1.2));
    expect(wet.map(name)).toEqual([]);
    expect(floating.map(name)).toEqual([]);
  });
  it('have no two houses in the same place', () => {
    const bad: string[] = [];
    buildings.forEach((a, i) => {
      for (const b of buildings.slice(i + 1))
        if (Math.hypot(a.x - b.x, a.z - b.z) < 60 && overlap(corners(a, 0.15), corners(b, 0.15)))
          bad.push(`${name(a)} and ${name(b)}`);
    });
    expect(bad).toEqual([]);
  });
  it('have no lamp and no tree on the road', () => {
    const onRoad = [...props.filter((p) => p.kind === 'lamp'), ...trees].filter((p) => {
      const place = land.roads.near(p.x, p.z, 0);
      return place && place.d < place.road.half;
    });
    expect(onRoad.map((p) => [Math.round(p.x), Math.round(p.z)])).toEqual([]);
  });
});
