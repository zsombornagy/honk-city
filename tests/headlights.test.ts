import { describe, expect, it } from 'vitest';
import { underground } from '../src/game/nightLights';
import { lightOnRoad } from '../src/graphics/lamplight';
import { land, onWay } from '../src/world/plan';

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

describe('the headlights by day', () => {
  it('are on in a tunnel, and a little before it, but not on the mountain above and not in town', () => {
    const { x, y, z } = onWay('Mole Tunnel', 0.5);
    expect(underground(x, y, z)).toBe(true);
    expect(underground(x, land.drawn(x, z), z)).toBe(false);
    expect(underground(0, 0, 0)).toBe(false);
    const way = land.roads.roads.find((r) => r.name === 'Mole Tunnel')!,
      lit = way.points.map((p) => underground(p.x, p.y, p.z));
    // One stretch of light, and no gap in it
    const first = lit.indexOf(true),
      last = lit.lastIndexOf(true);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(lit.slice(first, last + 1).every(Boolean)).toBe(true);
  });
});
