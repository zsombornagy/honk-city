import { describe, expect, it } from 'vitest';
import { DriftSystem } from '../src/game/driftSystem';
import { BREATH, Drifts, driftCoins, MOST_TIMES, slideOf, WORTH_IT } from '../src/rules/drift';
import { keepSlides, SLIDES, slideMedal } from '../src/rules/jobs';
import { newSave } from '../src/rules/save';
import { CarPhysics } from '../src/vehicles/carPhysics';
import { CAR_SPECS, carSpec } from '../src/vehicles/catalog';
import { makeGround, makeLayout, type Point, route } from '../src/world/plan';

const DT = 1 / 120,
  ROAD = { height: () => 0, surface: () => 'road' as const };
const slide = (angle: number, speed = 20) => ({ angle, speed, grounded: true });
/** What a chain of slides brings, each so many seconds long and to one side or to the other. */
function chain(drifts: Drifts, ...angles: number[]) {
  let won = 0;
  for (const angle of angles) for (let t = 0; t < 1; t += DT) won += drifts.update(DT, slide(angle));
  return won;
}
const rest = (drifts: Drifts, seconds: number) => {
  let won = 0;
  for (let t = 0; t < seconds; t += DT) won += drifts.update(DT, slide(0));
  return won;
};

describe('points for drifting', () => {
  it('grow with the angle and with the speed, and come when the chain has ended well', () => {
    const of = (angle: number, speed: number) => {
      const drifts = new Drifts();
      for (let t = 0; t < 1; t += DT) expect(drifts.update(DT, slide(angle, speed))).toBe(0);
      return rest(drifts, BREATH + 0.1);
    };
    expect(of(0.6, 20)).toBeGreaterThan(of(0.3, 20) * 1.5);
    expect(of(0.6, 20)).toBeGreaterThan(of(0.6, 10) * 1.5);
    // Nothing for a bend, for creeping, and for a car that has spun around
    expect([of(0.1, 20), of(0.6, 5), of(2.5, 20)]).toEqual([0, 0, 0]);
  });
  it('are multiplied with each bend to the other side', () => {
    const once = chain(new Drifts(), 0.6) + 0,
      same = new Drifts(),
      other = new Drifts(),
      many = new Drifts();
    expect(once).toBe(0);
    chain(same, 0.6, 0.6);
    chain(other, 0.6, -0.6);
    expect([same.times, other.times]).toEqual([1, 2]);
    expect(other.worth).toBeCloseTo(same.worth * 2, -2);
    chain(many, ...Array.from({ length: 12 }, (_, i) => (i % 2 ? 0.6 : -0.6)));
    expect(many.times).toBe(MOST_TIMES);
  });
  it('are not multiplied, and not kept alive, by slides that do not count', () => {
    const drifts = new Drifts();
    chain(drifts, 0.6);
    const { points } = drifts;
    let won = 0;
    for (let t = 0; t < 8; t += DT) won += drifts.update(DT, slide(Math.floor(t) % 2 ? 0.6 : -0.6), false);
    expect(won).toBe(Math.round(points));
    expect(drifts.running).toBe(false);
  });
  it('do not multiply for somebody who only trembles', () => {
    const drifts = new Drifts();
    for (let i = 0; i < 60; i++) drifts.update(0.05, slide(i % 2 ? 0.5 : -0.5));
    expect(drifts.times).toBe(1);
  });
  it('wait a moment for the next bend, and in the air they wait as long as it takes', () => {
    const drifts = new Drifts();
    chain(drifts, 0.6);
    expect(rest(drifts, BREATH - 0.2)).toBe(0);
    chain(drifts, -0.6);
    expect(drifts.times).toBe(2);
    for (let t = 0; t < 5; t += DT) drifts.update(DT, { angle: 0, speed: 20, grounded: false });
    expect(drifts.running).toBe(true);
  });
  it('are lost in a crash, all of them', () => {
    const drifts = new Drifts();
    chain(drifts, 0.6, -0.6);
    const { worth } = drifts;
    expect(worth).toBeGreaterThan(300);
    expect(drifts.crash()).toBe(worth);
    expect([drifts.worth, drifts.times, rest(drifts, 5)]).toEqual([0, 1, 0]);
  });
  it('pay a little everywhere, and nothing for an accident', () => {
    expect([driftCoins(WORTH_IT * 2), driftCoins(1000), driftCoins(1e6)]).toEqual([0, 4, 10]);
  });
  it('need the handbrake in every car, and every car can do it', () => {
    for (const spec of CAR_SPECS) {
      const drive = (handbrake: boolean) => {
        const car = new CarPhysics(spec, ROAD),
          drifts = new Drifts();
        car.place(0, 0, 0);
        car.vz = 16;
        let won = 0;
        for (let t = 0; t < 8; t += DT) {
          const input = {
            steer: t < 3 ? 1 : 0,
            gas: 1,
            brake: 0,
            handbrake: handbrake && t < 0.8,
            clutch: 0,
            shiftUp: false,
            shiftDown: false,
          };
          car.step(input, DT);
          won += drifts.update(DT, slideOf(car));
        }
        return won;
      };
      expect(drive(false), spec.id).toBe(0);
      expect(drive(true), spec.id).toBeGreaterThan(40);
    }
  });
});

describe('the courses for drifting', () => {
  it('keep the chain that goes on through the last gate, also for the record', () => {
    const job = { points: 500, sliding: 1500 },
      { stats } = newSave();
    expect([keepSlides(job, stats), job.points, job.sliding, stats.bestDrift]).toEqual([2000, 2000, 0, 1500]);
  });
  const ground = makeGround(makeLayout()),
    STEP = 1 / 60;
  /** Drives along a course at 15 m/s, and pulls the handbrake for so many seconds in each bend, or from side to side all the time. */
  function robot(course: (typeof SLIDES)[number], pulls: number, dances = false) {
    const line: Point[] = [course.start],
      way: Point[] = [];
    for (const gate of course.gates) line.push(...route(line[line.length - 1], gate).slice(1));
    line.slice(1).forEach((b, i) => {
      const a = line[i],
        n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 2));
      for (let k = 0; k < n; k++) way.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
    });
    const car = new CarPhysics(carSpec('bean'), ground),
      drifts = new Drifts(),
      yaw = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z),
      far = (q: Point) => Math.hypot(q.x - car.x, q.z - car.z),
      wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    car.place(way[0].x, way[0].z, yaw(way[0], way[3]));
    let at = 0,
      won = 0,
      pause = 0,
      pull = 0,
      side = 0;
    for (let t = 0; t < 300 && at < way.length - 20; t += STEP) {
      for (let k = at; k < at + 15; k++) if (far(way[k]) < far(way[at])) at = k;
      const bend = wrap(yaw(way[at + 5], way[at + 14]) - yaw(way[at], way[at + 5])),
        v = Math.hypot(car.vx, car.vz);
      pause -= STEP;
      pull -= STEP;
      if (pulls && pause <= 0 && v > 9 && (dances || Math.abs(bend) > 0.3)) {
        pause = dances ? 0.9 : 1.1;
        pull = pulls;
        side = dances ? (side > 0 ? -0.8 : 0.8) : Math.sign(-bend);
      }
      const steer = pull > 0 ? side : Math.max(-1, Math.min(1, -wrap(yaw(car, way[at + 5]) - car.yaw) * 2.5)),
        want = Math.abs(bend) > 0.4 ? 13 : dances ? 18 : 15;
      for (let k = 0; k < 2; k++)
        car.step(
          {
            ...{ steer, gas: v < want ? 1 : 0, brake: v > want + 3 ? 0.6 : 0, handbrake: pull > 0 },
            ...{ clutch: 0, shiftUp: false, shiftDown: false },
          },
          STEP / 2,
        );
      won += drifts.update(STEP, slideOf(car));
    }
    return won + drifts.finish();
  }
  const [speedway, climb, pass] = SLIDES;

  it('give bronze for one pull in each bend, and nothing to somebody who never slides', () => {
    for (const course of [climb, pass]) {
      const got = robot(course, 0.4);
      expect(slideMedal(course, got), `${course.name}: ${got}`).toBe(1);
      expect(robot(course, 0), course.name).toBe(0);
    }
  });
  it('give gold to somebody who dances all the way', () => {
    const got = robot(speedway, 0.35, true);
    expect(slideMedal(speedway, got), `${got}`).toBe(3);
  });
});

describe('people who run from a car that slides', () => {
  it('stop as soon as it drives straight, although its points still wait', () => {
    const quiet = { on: () => {} },
      system = new DriftSystem({} as never, { bumped: quiet, dented: quiet } as never, {} as never),
      drifts = (system as unknown as { drifts: Drifts }).drifts;
    for (let t = 0; t < 1; t += 1 / 60) drifts.update(1 / 60, { angle: 0.6, speed: 20, grounded: true });
    expect([drifts.worth > 0, system.slides]).toEqual([true, true]);
    drifts.update(1 / 60, { angle: 0, speed: 20, grounded: true });
    expect([drifts.worth > 0, system.slides]).toEqual([true, false]);
  });
});
