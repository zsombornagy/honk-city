import { expect, it } from 'vitest';
import { carParts } from '../src/vehicles/carParts';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { lampSpots } from '../src/vehicles/lampSpots';

// A big triangle fan has one corner in the middle that all of its triangles share. It has to weigh as much as they do, or the glow
// sits beside the lamp.
it('finds the middle of the lamps, however their triangles share corners', () => {
  for (const spec of CAR_SPECS) {
    const at = carParts(spec).brakes.toNonIndexed().attributes.position,
      heights: number[] = [];
    for (let i = 0; i < at.count; i++)
      if (at.getZ(i) < -(spec.length / 2) * 0.55 && Math.abs(at.getX(i)) >= 0.2) heights.push(at.getY(i));
    if (heights.length)
      expect(lampSpots(spec).tail.y, spec.id).toBeCloseTo(heights.reduce((a, b) => a + b) / heights.length, 5);
  }
});
