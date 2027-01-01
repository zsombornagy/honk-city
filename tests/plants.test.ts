import { expect, it } from 'vitest';
import { plants } from '../src/world/island';
import { inHideout, Plants, planCountry } from '../src/world/plan';

/** One number for everything that grows. */
function print(forest: Plants) {
  let sum = 0,
    count = 0;
  for (const [i, j] of Plants.squares())
    for (const p of forest.plot(i, j)) {
      count++;
      const part = Math.round(p.x * 100) * 31 + Math.round(p.y * 100) * 17 + Math.round(p.z * 100) * 13;
      sum = (sum * 33 + part + Math.round(p.size * 1000) * 7 + p.kind.length) % 1_000_000_007;
    }
  return { count, sum };
}
// Players know where the trees stand, and tests drive between them. A faster way to plant has to plant the same.
it('plants the same forest as ever', () => {
  const before = new Plants((x, z) => inHideout(x, z) || planCountry().taken(x, z), planCountry().trees);
  expect(print(before)).toEqual({ count: 24809, sum: -988460731 });
  // Eight of them stood where people sit at the water today.
  expect(print(plants)).toEqual({ count: 24801, sum: -15343660 });
});
