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
  const way = land.roads.roads.find((r) => r.name === 'Mole Tunnel')!,
    /** For a car that drives along the road, by its points. */
    lit = way.points.map((p, i) => {
      const q = way.points[Math.min(i + 1, way.points.length - 1)],
        o = way.points[Math.max(i - 1, 0)];
      return underground(p.x, p.y, p.z, Math.atan2(q.x - o.x, q.z - o.z));
    }),
    inside = way.points.map((p) => p.over === 'tunnel');
  it('are on in a tunnel, but not on the mountain above and not in town', () => {
    const { x, y, z, yaw } = onWay('Mole Tunnel', 0.5);
    expect(underground(x, y, z, yaw)).toBe(true);
    expect(underground(x, land.drawn(x, z), z, yaw)).toBe(false);
    expect(underground(0, 0, 0, 0)).toBe(false);
    expect(lit.slice(lit.indexOf(true), lit.lastIndexOf(true) + 1).every(Boolean)).toBe(true);
  });
  it('go on some metres before the tunnel, and off again behind it', () => {
    const at = (list: boolean[], last: boolean) => way.points[last ? list.lastIndexOf(true) : list.indexOf(true)].s,
      before = at(inside, false) - at(lit, false),
      behind = at(lit, true) - at(inside, true);
    for (const metres of [before, behind]) {
      expect(metres).toBeGreaterThan(5);
      expect(metres).toBeLessThan(25);
    }
  });
});
