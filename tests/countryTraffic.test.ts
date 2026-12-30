import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CountryTraffic } from '../src/world/countryTraffic';
import { Driver } from '../src/world/driver';
import { NETWORK, onWay, RAILWAY } from '../src/world/plan';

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

describe('a line in front of a barrier', () => {
  type Inside = { edge: unknown; s: number; way: number; parked: boolean; waiting: number; mesh: unknown };
  /** Three cars on the way to a crossing. */
  const line = () => {
    const traffic = new CountryTraffic(3),
      { road, x, z, y } = RAILWAY!.crossings[4],
      edge = NETWORK.edges.find((e) => e.road === road)!,
      start = edge.points.map((_, i) => (i / (edge.points.length - 1)) * edge.length),
      s = start.reduce((a, b) => {
        const far = (k: number) => Math.hypot(NETWORK.along(edge, k).x - x, NETWORK.along(edge, k).z - z);
        return far(b) < far(a) ? b : a;
      }),
      list = (traffic as unknown as { list: (Inside & { x: number; y: number; z: number; yaw: number })[] }).list;
    (traffic as unknown as { pause: number }).pause = Infinity;
    const right = (k: number) => {
      const { x, z, dx, dz } = NETWORK.along(edge, k);
      return { x: x - dz * edge.lane, z: z + dx * edge.lane, y, yaw: Math.atan2(dx, dz) };
    };
    list.forEach((d, i) => {
      Object.assign(d, { edge, way: 1, s: s - 20 - i * 14, parked: false }, right(s - 20 - i * 14));
    });
    const player = { ...right(s - 90), x: x + 60, vx: 0, vz: 0, r: 1 },
      gaps = () => [1, 2].map((i) => Math.hypot(list[i].x - list[i - 1].x, list[i].z - list[i - 1].z));
    return { traffic, player, barrier: right(s - 5), list, gaps, crossing: { x, z } };
  };
  it('stays a line, however long the train needs, and goes on when the barrier is up', () => {
    const { traffic, player, barrier, list, gaps, crossing } = line();
    for (let t = 0; t < 60; t += 0.05) {
      traffic.update(0.05, t, player, [], 0, [barrier]);
      expect(Math.min(...gaps()), `after ${t} s`).toBeGreaterThan(5);
    }
    expect(Math.hypot(list[0].x - barrier.x, list[0].z - barrier.z)).toBeLessThan(6);
    for (let t = 0; t < 8; t += 0.05) traffic.update(0.05, t, player, [], 0, []);
    expect(Math.hypot(list[0].x - crossing.x, list[0].z - crossing.z)).toBeGreaterThan(20);
  });
  it('is not what it is when two cars only wait for each other', () => {
    const { traffic, player, list } = line();
    for (const d of list) Object.assign(d, { queue: 3 });
    // Nose to nose, and no barrier anywhere
    Object.assign(list[1], { x: list[0].x + Math.sin(list[0].yaw) * 5, z: list[0].z + Math.cos(list[0].yaw) * 5 });
    list[1].yaw = list[0].yaw + Math.PI;
    list[2].parked = true;
    for (let t = 0; t < 2; t += 0.05) traffic.update(0.05, t, player);
    expect(list.slice(0, 2).map((d) => (d as unknown as { queue: number }).queue)).toEqual([0, 0]);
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
