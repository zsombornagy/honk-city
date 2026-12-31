import { expect, it } from 'vitest';
import { lightOnRoad } from '../src/graphics/lamplight';

it('falls onto the road as long as the wheels are on it, also at the foot of a hill and before an edge', () => {
  for (const above of [-0.6, -0.28, 0, 0.3]) expect(lightOnRoad(above, false)).toBe(1);
});
it('leaves the road in a jump, the more the higher the nose', () => {
  const light = [0, 0.1, 0.2, 0.3, 0.6].map((above) => lightOnRoad(above, true));
  expect(light[0]).toBe(1);
  expect(light).toEqual([...light].sort((a, b) => b - a));
  expect(light.at(-1)).toBeLessThan(0.2);
  expect(light.at(-1)).toBeGreaterThan(0);
});
