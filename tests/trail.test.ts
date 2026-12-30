import { describe, expect, it } from 'vitest';
import { wrapAngle } from '../src/core/math';
import { LANE, land, NETWORK, onWay, type Point, roadAt, toTheRight, WAYS, Wayfinder } from '../src/world/plan';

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
  it('keep to the lane of a narrow road from its start to its end', () => {
    for (const { name } of WAYS) {
      const from = onWay(name, 0.35),
        to = onWay(name, 0.45),
        { edge } = NETWORK.nearest(from);
      if (NETWORK.nearest(to).edge !== edge) continue;
      const all = lay({ ...from, yaw: from.yaw }, to);
      if (!all.length || gap(all.at(-1)!, to) > 12) continue;
      for (const a of all) expect(NETWORK.nearest(a).d, name).toBeLessThan(edge.lane + 0.3);
    }
  });
  it('that turn around lie still, also when the target drives away', () => {
    const way = new Wayfinder(),
      thief = (k: number) => ({ x: roadAt(2) + LANE, z: roadAt(2) - 20 - k * 3 }),
      car = (k: number) => ({ x: roadAt(2) - LANE, z: roadAt(2) + 30 + k * 0.6, yaw: 0 });
    const first = lay(car(0), thief(0), 0, way);
    for (let k = 1; k < 12; k++) expect(gap(lay(car(k), thief(k), 0, way)[2], first[2])).toBeLessThan(0.01);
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
  it('do not change their mind all the time while somebody turns around and around', () => {
    const way = new Wayfinder(),
      changes: number[] = [];
    let before = '';
    for (let time = 0; time < 30; time += 0.1) {
      // Once around every four seconds, in the middle of a crossing
      const car = { x: roadAt(2), z: roadAt(2), yaw: (time / 4) * Math.PI * 2 };
      way.look(car, far, time);
      // The first arrows begin at the bumper, so look at one that every car would see.
      const [, , , a] = way.arrows(car, bumper(car), 0, time),
        now = a ? Math.abs(wrapAngle(a.yaw)) > Math.PI / 2 || Math.abs(a.x - inLane.x) > 3 : false;
      if (String(now) !== before) changes.push(time);
      before = String(now);
    }
    for (const [i, t] of changes.slice(1).entries()) expect(t - changes[i]).toBeGreaterThan(2.3);
  });
  it('wait a moment before they show another way, but show another target at once', () => {
    const way = new Wayfinder(),
      other = { x: roadAt(4), z: roadAt(2) - LANE };
    way.look(inLane, far, 0);
    const [first] = way.arrows(inLane, bumper(inLane), 0, 0),
      // Suddenly in another street, where the old way is no good
      astray = { x: roadAt(3) - LANE, z: roadAt(1) + 40, yaw: 0 };
    way.look(astray, far, 1);
    expect(way.arrows(astray, bumper(astray), 0, 1).every((a) => Math.abs(a.x - first.x) < 2)).toBe(true);
    way.look(astray, far, 2.6);
    expect(gap(way.arrows(astray, bumper(astray), 0, 2.6)[1], astray)).toBeLessThan(15);
    way.look(astray, other, 2.7);
    expect(gap(way.path.at(-1)!, other)).toBeLessThan(1);
    expect(way.arrows(astray, bumper(astray), 0, 2.7).some((a) => a.x > roadAt(3) + 3)).toBe(true);
  });
  it('turn around at once when a new target lies behind the car', () => {
    const way = new Wayfinder(),
      car = { x: roadAt(2) - LANE, z: roadAt(2) + 30, yaw: 0 },
      behind = { x: roadAt(2) + LANE, z: roadAt(2) + 4 };
    way.look(car, { x: roadAt(2) - LANE, z: roadAt(5) }, 10);
    way.arrows(car, bumper(car), 0, 10);
    way.look(car, behind, 11);
    const arrows = way.arrows(car, bumper(car), 0, 11);
    expect(arrows[0].z).toBeGreaterThan(car.z);
    expect(Math.abs(wrapAngle(arrows.at(-1)!.yaw - Math.PI))).toBeLessThan(0.3);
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
