import { describe, expect, it } from 'vitest';
import { wrapAngle } from '../src/core/math';
import {
  guideTo,
  LANE,
  land,
  layArrows,
  metresLeft,
  onWay,
  type Point,
  roadAt,
  route,
  toTheRight,
  WAYS,
} from '../src/world/plan';

const north = { x: roadAt(2) + LANE, z: roadAt(1) + 12, yaw: 0 };
const way = (from: Point & { yaw: number }, to: Point) =>
  guideTo(route(from, to, { x: Math.sin(from.yaw), z: Math.cos(from.yaw) }));
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

describe('the arrows on the road', () => {
  it('lie in the right lane, one behind the other, and point ahead', () => {
    const arrows = layArrows(way(north, { x: roadAt(2) + LANE, z: roadAt(5) }), north);
    expect(arrows.length).toBeGreaterThan(8);
    for (const [i, a] of arrows.entries()) {
      // The right of somebody who drives along +z is where x gets smaller.
      expect(Math.abs(a.x - (roadAt(2) - LANE))).toBeLessThan(i < 4 ? LANE * 2 + 0.1 : 0.4);
      if (i > 4) expect(Math.abs(a.yaw)).toBeLessThan(0.15);
      if (i) expect(gap(a, arrows[i - 1])).toBeCloseTo(4.5, 0);
    }
  });
  it('stay where they are while the car drives over them', () => {
    const car = { x: roadAt(2) - LANE, z: roadAt(1) + 12, yaw: 0 },
      guide = way(car, { x: roadAt(2) - LANE, z: roadAt(5) }),
      before = layArrows(guide, car);
    for (const metres of [0.13, 1, 2.6, 7.3]) {
      const after = layArrows(guide, { ...car, z: car.z + metres }),
        same = before.flatMap((a) => after.filter((b) => b.id === a.id).map((b) => gap(a, b)));
      expect(same.length).toBeGreaterThan(6);
      expect(Math.max(...same)).toBeLessThan(0.05);
    }
  });
  it('stay where they are when the target drives away', () => {
    const car = { x: roadAt(2) - LANE, z: roadAt(1) + 12, yaw: 0 },
      to = (more: number) => way(car, { x: roadAt(2) - LANE, z: roadAt(4) + 10 + more }),
      before = layArrows(to(0), car);
    for (const more of [1, 3, 20]) {
      const after = layArrows(to(more), car, 0, metresLeft(to(0), car) - metresLeft(to(more), car));
      expect(after.length).toBe(before.length);
      for (const [i, a] of after.entries()) expect(gap(a, before[i])).toBeLessThan(0.05);
    }
  });
  it('go around the next corner', () => {
    const car = { x: roadAt(2) - LANE, z: roadAt(2) - 30, yaw: 0 },
      arrows = layArrows(way(car, { x: roadAt(4), z: roadAt(2) + LANE }), car),
      last = arrows.at(-1)!;
    expect(last.yaw).toBeCloseTo(Math.PI / 2, 1);
    expect(Math.abs(last.z - (roadAt(2) + LANE))).toBeLessThan(0.5);
  });
  it('turn around in front of the car when the way leads back, and do not need more than the road for it', () => {
    const car = { x: roadAt(2) - LANE, z: roadAt(2) + 30, yaw: 0 },
      // Straight behind the car
      arrows = layArrows(way(car, { x: roadAt(2) + LANE, z: roadAt(2) + 4 }), car);
    expect(Math.abs(wrapAngle(arrows.at(-1)!.yaw - Math.PI))).toBeLessThan(0.3);
    expect(arrows[0].z).toBeGreaterThan(car.z);
    for (const a of arrows) expect(Math.abs(a.x - roadAt(2))).toBeLessThan(7);
  });
  it('end before the ring', () => {
    const car = { x: roadAt(2) - LANE, z: roadAt(2) + 10, yaw: 0 },
      to = { x: roadAt(2) - LANE, z: roadAt(2) + 40 },
      arrows = layArrows(way(car, to), car, 6);
    expect(arrows.length).toBeGreaterThan(3);
    for (const a of arrows) expect(gap(a, to)).toBeGreaterThan(5.4);
  });
  it('stay on every road of the island, on its right side', () => {
    for (const { name } of WAYS) {
      const from = onWay(name, 0.3),
        to = onWay(name, 0.7),
        arrows = layArrows(way(from, to), from).slice(3);
      for (const a of arrows) {
        const over = land.roads.overAt(a.x, a.z, 1) ?? land.roads.near(a.x, a.z, 1);
        expect(over, `${name} at ${a.x.toFixed()} ${a.z.toFixed()}`).toBeDefined();
      }
    }
  });
  it('are not there without a way', () => {
    expect(guideTo([])).toEqual([]);
    expect(layArrows([], north)).toEqual([]);
    expect(layArrows(guideTo([north, north]), north, 6)).toEqual([]);
  });
});

describe('a line further to the right', () => {
  it('keeps its distance in a corner', () => {
    const line = toTheRight(
      [
        { x: 0, z: 0 },
        { x: 0, z: 10 },
        { x: 10, z: 10 },
      ],
      2,
    );
    expect(line[1].x).toBeCloseTo(-2);
    expect(line[1].z).toBeCloseTo(12);
    expect(line[2].z).toBeCloseTo(12);
  });
});
