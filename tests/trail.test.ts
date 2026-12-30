import { describe, expect, it } from 'vitest';
import { wrapAngle } from '../src/core/math';
import { LANE, land, onWay, type Point, roadAt, toTheRight, WAYS, Wayfinder } from '../src/world/plan';

type Car = Point & { yaw: number };
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const bumper = (c: Car) => ({ x: c.x + Math.sin(c.yaw) * 5, z: c.z + Math.cos(c.yaw) * 5 });
const lay = (car: Car, to: Point, before = 0, way = new Wayfinder()) => {
  way.look(car, to);
  return way.arrows(car, bumper(car), before);
};
const inLane = { x: roadAt(2) - LANE, z: roadAt(1) + 12, yaw: 0 },
  far = { x: roadAt(2) - LANE, z: roadAt(5) };

describe('the arrows on the road', () => {
  it('lie in the right lane and point ahead', () => {
    const arrows = lay(inLane, far);
    expect(arrows.length).toBeGreaterThan(8);
    for (const [i, a] of arrows.entries()) {
      expect(a.x).toBeCloseTo(roadAt(2) - LANE, 1);
      expect(a.yaw).toBeCloseTo(0, 1);
      if (i) expect(gap(a, arrows[i - 1])).toBeCloseTo(4.5, 1);
    }
  });
  it('lie still, however carelessly somebody drives', () => {
    const way = new Wayfinder(),
      known = new Map<number, Point>();
    let seen = 0;
    for (let k = 0; k < 400; k++) {
      const car = { x: roadAt(2) + Math.sin(k / 20) * 6, z: roadAt(1) + 12 + k * 0.3, yaw: Math.cos(k / 20) * 0.7 };
      if (k % 15 === 0) way.look(car, far);
      for (const a of way.arrows(car, bumper(car), 6)) {
        const old = known.get(a.id);
        if (old) expect(gap(a, old)).toBeLessThan(0.05);
        if (old) seen++;
        known.set(a.id, a);
      }
    }
    expect(seen).toBeGreaterThan(1000);
  });
  it('are not pulled along by a target that drives away', () => {
    const way = new Wayfinder(),
      before = lay(inLane, far, 0, way),
      after = lay(inLane, { ...far, z: far.z + 3 }, 0, way);
    for (const [i, a] of after.entries()) expect(gap(a, before[i])).toBeLessThan(0.05);
  });
  it('turn around in front of a car that looks the wrong way, on the road', () => {
    const car = { x: roadAt(2) - LANE, z: roadAt(2) + 30, yaw: 0 },
      arrows = lay(car, { x: roadAt(2) + LANE, z: roadAt(2) + 4 });
    expect(arrows[0].z).toBeGreaterThan(car.z);
    expect(Math.abs(wrapAngle(arrows.at(-1)!.yaw - Math.PI))).toBeLessThan(0.3);
    for (const a of arrows) expect(Math.abs(a.x - roadAt(2))).toBeLessThan(7);
  });
  it('end before the ring', () => {
    const to = { x: inLane.x, z: inLane.z + 30 };
    for (const a of lay(inLane, to, 6)) expect(gap(a, to)).toBeGreaterThan(5.4);
  });
  it('stay on every road of the island', () => {
    for (const { name } of WAYS)
      for (const a of lay(onWay(name, 0.3), onWay(name, 0.7)))
        expect(land.roads.overAt(a.x, a.z, 1) ?? land.roads.near(a.x, a.z, 1), name).toBeDefined();
  });
  it('are not there without a way', () => {
    expect(new Wayfinder().arrows(inLane, inLane, 0)).toEqual([]);
  });
});

it('a line further to the right keeps its distance in a corner', () => {
  const line = toTheRight(
    [
      { x: 0, z: 0 },
      { x: 0, z: 10 },
      { x: 10, z: 10 },
    ],
    () => 2,
  );
  expect(line[1].x).toBeCloseTo(-2);
  expect(line[1].z).toBeCloseTo(12);
});
