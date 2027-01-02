import { expect, it } from 'vitest';
import { plants } from '../src/world/island';
import { groveSphere } from '../src/world/island/forest';
import { inHideout, land, type Plant, Plants, planCountry } from '../src/world/plan';

/** One number for everything that grows. */
function print(forest: Plants) {
  let sum = 0,
    count = 0;
  for (const [i, j] of Plants.squares())
    for (const p of forest.plot(i, j)) {
      count++;
      const part = Math.round(p.x * 100) * 31 + Math.round(p.y * 100) * 17 + Math.round(p.z * 100) * 13;
      sum = (sum * 33 + part + p.kind.length) % 1_000_000_007;
    }
  return { count, sum };
}
// Players know where the trees stand, and tests drive between them. A faster way to plant has to plant the same.
it('plants the same forest as ever', () => {
  const before = new Plants((x, z) => inHideout(x, z) || planCountry().taken(x, z), planCountry().trees);
  expect(print(before)).toEqual({ count: 24782, sum: -264340608 });
  // Eight of them stood where people sit at the water today. (Seventeen had to go for the larger stadium of 2.26.3, in both numbers.)
  // One rock lay where a crane stands now.
  expect(print(plants)).toEqual({ count: 24773, sum: 950778798 });
});

it('has trees in groups: who stands next to a tall one is mostly tall as well', () => {
  const pines: { x: number; z: number; size: number }[] = [];
  for (const [i, j] of Plants.squares()) for (const p of plants.plot(i, j)) if (p.kind === 'pine') pines.push(p);
  const mean = pines.reduce((sum, p) => sum + p.size, 0) / pines.length;
  let alike = 0,
    all = 0;
  // Neighbours in the list are neighbours in the forest.
  for (let i = 1; i < pines.length; i++) {
    const [a, b] = [pines[i - 1], pines[i]];
    if (Math.hypot(a.x - b.x, a.z - b.z) > 12) continue;
    all += Math.abs((a.size - mean) * (b.size - mean));
    alike += (a.size - mean) * (b.size - mean);
  }
  expect(alike / all).toBeGreaterThan(0.2);
});

it('has no tree beside a road that is bigger than trees there have ever been', () => {
  // The trunk of a tree keeps its distance, so a bigger one would hang over the road.
  const most = { pine: 1.95, broad: 1.75 };
  let beside = 0;
  for (const [i, j] of Plants.squares())
    for (const p of plants.plot(i, j)) {
      if ((p.kind !== 'pine' && p.kind !== 'broad') || planCountry().trees.includes(p)) continue;
      if (!land.roads.near(p.x, p.z, 6)) continue;
      beside++;
      expect(p.size, `${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBeLessThanOrEqual(most[p.kind]);
    }
  expect(beside).toBeGreaterThan(50);
});
it('shows a far grove as long as the top of its tallest tree can be seen', () => {
  const pine = (size: number, x = 0): Plant => ({ kind: 'pine', x, y: 20, z: 0, size, luck: 0.5 });
  for (const trees of [[pine(2.42)], [pine(2.42), pine(0.8, 60)], [pine(0.7, 5), pine(1.9, 90)]]) {
    const { center, radius } = groveSphere(trees);
    for (const { x, y, size } of trees)
      for (const [dx, dy] of [
        [0, 6.2],
        [2.3, 0.5],
        [-2.3, 0.5],
      ])
        expect(Math.hypot(x + dx * size - center.x, y + dy * size - center.y)).toBeLessThanOrEqual(radius);
  }
});
