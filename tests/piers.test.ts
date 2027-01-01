import { describe, expect, it } from 'vitest';
import { makeColliders } from '../src/world/colliders';
import { bridgePiers, findBridges, supports } from '../src/world/island/bridges';
import { land, makeLayout } from '../src/world/plan';

describe('what bridges stand on', () => {
  const solid = makeColliders(makeLayout());
  for (const c of bridgePiers()) solid.add(c);
  const places = findBridges()
    .filter((b) => b.style !== 'wood')
    .flatMap((b) => supports(b).map((p) => ({ p, half: b.half, foot: land.open(p.x, p.z) })))
    // Lower than that, no car comes below the deck.
    .filter(({ p, foot }) => p.y - foot > 3);
  it('stops a car that drives below the bridge', () => {
    expect(places.length).toBeGreaterThan(30);
    for (const { p, half, foot } of places)
      for (const r of [-half * 0.9, 0, half * 0.9])
        expect(solid.hit(p.x + p.rx * r, p.z + p.rz * r, 1, foot), `${p.x.toFixed(0)} ${p.z.toFixed(0)}`).toBeDefined();
  });
  it('is not felt on the bridge', () => {
    for (const { p } of places) expect(solid.hit(p.x, p.z, 1, p.y)).toBeUndefined();
  });
  it('stands in no road', () => {
    for (const { points } of land.roads.roads)
      for (const p of points)
        if (!p.over) expect(solid.hit(p.x, p.z, 1, p.y), `${p.x.toFixed(0)} ${p.z.toFixed(0)}`).toBeUndefined();
  });
});
