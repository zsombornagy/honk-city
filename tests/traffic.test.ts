import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PoliceCar } from '../src/game/pursuit/policeCar';
import { Colliders } from '../src/world/colliders';
import { Driver } from '../src/world/driver';
import { gapBetween, outlineOf } from '../src/world/motion';
import { roadAt } from '../src/world/plan';
import { Traffic } from '../src/world/traffic';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    body = new Group();
    constructor(readonly spec: unknown) {}
    decorate() {}
    repair() {}
    update() {}
  },
}));

const DT = 1 / 60;
const shape = (d: Driver) => outlineOf(d.mesh.spec, { x: d.x, y: d.y, z: d.z, vx: 0, vz: 0, yaw: d.yaw });
/** How deep any two cars are in each other, in metres. */
const deepest = (cars: readonly Driver[]) => {
  let worst = 0;
  cars.forEach((a, i) => {
    for (const b of cars.slice(i + 1))
      if (Math.hypot(a.x - b.x, a.z - b.z) < 8) worst = Math.max(worst, -gapBetween(shape(a), shape(b)));
  });
  return worst;
};
const nobody = { x: 3000, y: 0, z: 3000, vx: 0, vz: 0, r: 1 };

describe('the traffic of the city', () => {
  it('flows for ten minutes, and nobody drives through anybody', () => {
    const traffic = new Traffic(16);
    let worst = 0,
      metres = 0,
      longest = 0;
    for (let t = 0; t < 600; t += DT) {
      traffic.update(DT, t, nobody);
      worst = Math.max(worst, deepest(traffic.cars));
      for (const c of traffic.cars) {
        metres += (c.speed * DT) / 16;
        longest = Math.max(longest, c.waiting);
      }
    }
    expect(worst).toBeLessThan(0.5);
    expect(metres / 600).toBeGreaterThan(7);
    expect(longest).toBeLessThan(6);
  });
  it('stays apart also when somebody bumps cars around all the time', () => {
    const traffic = new Traffic(16);
    let n = 7,
      worst = 0;
    const chance = () => {
      n = (n * 16807) % 2147483647;
      return n / 2147483647;
    };
    for (let t = 0; t < 200; t += DT) {
      if (chance() < 0.02)
        traffic.cars[Math.floor(chance() * 16)].pushAside([chance() * 16 - 8, chance() * 16 - 8, chance() * 4 - 2]);
      traffic.update(DT, t, nobody);
      worst = Math.max(worst, deepest(traffic.cars));
    }
    expect(worst).toBeLessThan(1);
  });
  it('lets one of two go first at a crossing, and the other one waits', () => {
    const [a, b] = [new Driver(0), new Driver(1)];
    // One comes along z, the other along x, and both are there at the same moment.
    Object.assign(a, { x: 0, z: -14, yaw: 0, speed: 8 });
    Object.assign(b, { x: 14, z: 0, yaw: -Math.PI / 2, speed: 8 });
    const [first, second] = [a.givesWay(b), b.givesWay(a)];
    expect([first, second].filter((v) => v === Infinity)).toHaveLength(1);
    expect(Math.min(first, second)).toBeLessThan(10);
    // Somebody who is through, or on the bridge above, is nobody's business.
    Object.assign(b, { x: -9 });
    expect(a.givesWay(b)).toBe(Infinity);
    Object.assign(b, { x: 14, y: 8 });
    expect(a.givesWay(b)).toBe(Infinity);
  });
  it('is not driven through by the police: they drive around, or push', () => {
    const traffic = new Traffic(16),
      police = new PoliceCar(),
      around = {
        obstacles: new Colliders(),
        ground: { height: () => 0, surface: () => 'road', hilly: () => false } as never,
        traffic: traffic.cars,
      };
    police.place(roadAt(0), roadAt(3), Math.PI / 2);
    let worst = 0,
      metres = 0;
    for (let t = 0; t < 120; t += DT) {
      // From one end of the street to the other and back, in the middle of everybody
      const there = Math.floor(t / 20) % 2 ? roadAt(0) : roadAt(6);
      traffic.update(DT, t, nobody, [police]);
      police.drive({ x: there, z: roadAt(3) + (there > 0 ? 3 : -3) }, 24, DT, around, t);
      metres += police.speed * DT;
      const own = outlineOf(police.spec, { x: police.x, y: 0, z: police.z, vx: 0, vz: 0, yaw: police.yaw });
      for (const d of traffic.cars) worst = Math.max(worst, -gapBetween(own, shape(d)));
    }
    expect(worst).toBeLessThan(0.8);
    expect(metres).toBeGreaterThan(600);
  });
});
