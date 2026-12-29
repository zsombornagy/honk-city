import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CountryTraffic } from '../src/world/countryTraffic';
import { Driver } from '../src/world/driver';
import { onWay } from '../src/world/plan';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    broken = false;
    damage = 0;
    spec: unknown;
    constructor(spec: unknown) {
      this.spec = spec;
    }
    repair() {}
    update() {}
  },
}));

describe('drivers on the island', () => {
  it('know where they are on their road, also after a junction', () => {
    const traffic = new CountryTraffic(10),
      junctions = new Set<string>();
    for (const place of [onWay('Glass Street', 0.5), onWay('Cabbage Road', 0.7), onWay('Mesa Road', 0.5)]) {
      const player = { ...place, vx: 0, vz: 0, r: 1 },
        before = new Map<unknown, string>();
      for (let t = 0; t < 60; t += 0.05) {
        traffic.update(0.05, t, player);
        for (const car of traffic.cars) {
          const { edge, s } = car as unknown as { edge: { length: number; road: { name: string } }; s: number };
          // They turn off a few metres before the junction, and bends are cut a little.
          expect(s, edge.road.name).toBeGreaterThan(-16);
          expect(s, edge.road.name).toBeLessThan(edge.length + 16);
          if (before.has(car) && before.get(car) !== edge.road.name) junctions.add(edge.road.name);
          before.set(car, edge.road.name);
        }
      }
    }
    expect(junctions.size).toBeGreaterThan(3);
  });
});

describe('a long car', () => {
  /** A bus across the road, 14 m ahead; its middle is `aside` metres beside the lane, and its nose points to the lane. */
  const bus = (aside: number) => ({ x: aside, y: 0, z: 14, vx: 0, vz: 0, r: 1.4, long: { x: -1.9, z: 0 } });
  it('makes others wait when only its nose is in their way', () => {
    const d = new Driver(0);
    d.speed = 9.5;
    expect(d.behind(bus(2.8), 6.5)).toBe(Infinity);
    expect(d.behindAll(bus(2.8), 6.5)).toBeLessThan(9.5);
    expect(d.behindAll(bus(6), 6.5)).toBe(Infinity);
  });
});
