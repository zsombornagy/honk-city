import { describe, expect, it } from 'vitest';
import { findBridges, supports } from '../src/world/island/bridges';
import { land } from '../src/world/plan';

describe('what a bridge stands on', () => {
  const all = findBridges();
  it('is never on a road below, and neither is anything between two legs', () => {
    for (const bridge of all)
      for (const p of supports(bridge)) {
        const high = p.y - land.open(p.x, p.z),
          // The legs of a wooden bridge stand wider at their feet.
          reach = bridge.half + 0.45 + (bridge.style === 'wood' ? high * 0.12 : 0);
        for (let r = -reach; r <= reach; r += 0.5) {
          const road = land.roads.near(p.x + p.rx * r, p.z + p.rz * r, 1);
          expect(road && road.y < p.y - 3 ? road.road.name : undefined, `at ${p.x.toFixed()},${p.z.toFixed()}`).toBe(
            undefined,
          );
        }
      }
  });
  it('is still there: a road below only moves it aside', () => {
    const most = { stone: 34, wood: 28, arch: 58, cables: 58, towers: 58 };
    for (const bridge of all) {
      const { line, style } = bridge,
        places = [line[0].s, ...supports(bridge).map((p) => p.s), line[line.length - 1].s];
      for (let i = 1; i < places.length; i++) {
        expect(places[i]).toBeGreaterThanOrEqual(places[i - 1]);
        expect(
          places[i] - places[i - 1],
          `${style} bridge at ${line[0].x.toFixed()},${line[0].z.toFixed()}`,
        ).toBeLessThan(most[style]);
      }
    }
  });
});
