import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Debris, isInside } from '../src/effects/debris';
import type { WorldGround } from '../src/world/plan';

describe('splinters of a crash', () => {
  const ground = { hilly: () => false, height: () => 0 } as unknown as WorldGround,
    // Turned a quarter: its length lies along x.
    cabin = { x: 10, y: 1, z: 5, yaw: Math.PI / 2, wide: 0.8, high: 0.5, long: 1.2 };
  /** How many of them one sees inside of the cabin while they fly. */
  const within = (debris: Debris) => {
    const m = new THREE.Matrix4(),
      at = new THREE.Vector3();
    let seen = 0;
    for (let t = 0; t < 2; t += 0.02) {
      debris.update(0.02);
      for (let i = 0; i < debris.mesh.count; i++) {
        debris.mesh.getMatrixAt(i, m);
        at.setFromMatrixPosition(m);
        const [a, b, c] = m.elements;
        if (Math.hypot(a, b, c) > 0.01 && isInside(at, cabin)) seen++;
      }
    }
    return seen;
  };
  it('know which way the car is turned', () => {
    expect(isInside({ x: 11.1, y: 1, z: 5 }, cabin)).toBe(true);
    expect(isInside({ x: 10, y: 1, z: 6.1 }, cabin)).toBe(false);
    expect(isInside({ x: 10, y: 1.6, z: 5 }, cabin)).toBe(false);
  });
  it('do not fly through the cabin of the driver', () => {
    for (const closed of [false, true]) {
      const debris = new Debris(ground);
      if (closed) debris.cabin = cabin;
      // From the bonnet, back over the car
      for (let i = 0; i < 6; i++) debris.burst(12, 0.8, 5, -12, 0, 12, 0xff0000);
      if (closed) expect(within(debris)).toBe(0);
      else expect(within(debris)).toBeGreaterThan(5);
    }
  });
});
