import { describe, expect, it } from 'vitest';
import type { CarInput } from '../src/core/controls';
import { CarPhysics, type Ground } from '../src/vehicles/carPhysics';
import { CAR_SPECS, type CarSpec, carSpec } from '../src/vehicles/catalog';
import { compare, isUsual, type Setup, type Skill, TUNING, tuned } from '../src/vehicles/tuning';

const DT = 1 / 60,
  idle: CarInput = { steer: 0, gas: 0, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false };
const on = (kind: 'road' | 'grass' | 'snow'): Ground => ({ height: () => 0, surface: () => kind });
function start(spec: CarSpec, kind: 'road' | 'grass' | 'snow' = 'road', speed = 0) {
  const car = new CarPhysics(spec, on(kind));
  car.place(0, 0, 0);
  car.vz = speed;
  return car;
}
/** Seconds for so many bends of a road with this radius, by somebody who drives each as fast as the car holds. */
function bends(spec: CarSpec, radius: number, metres: number, kind: 'road' | 'grass' = 'road') {
  const car = start(spec, kind);
  let t = 0,
    s = 0;
  for (; s < metres && t < 200; t += DT) {
    // To the left and to the right by turns
    const way = Math.floor(s / (radius * 1.2)) % 2 ? -1 : 1,
      hold =
        spec.grip *
        (kind === 'road' ? 1 : (spec.offroad ? 1 : 0.72) * (spec.tune?.softGrip ?? 1)) *
        (1 + (spec.tune?.downforce ?? 0) * Math.min(2, (car.speed / 40) ** 2)),
      // A long car needs more of the steering for the same bend, and there is only so much.
      want = Math.sqrt(0.86 * hold * radius) * Math.min(1, (3.9 / spec.length) ** 0.4),
      off = want - car.speed;
    car.step({ ...idle, gas: off > 0 ? 1 : 0, brake: off < -0.6 ? 0.6 : 0, steer: way * 0.3 }, DT);
    s += Math.max(0.1, car.speed) * DT;
  }
  return t;
}
/** All of them: more is better. */
const COURSES: Record<string, (spec: CarSpec) => number> = {
  'setting off': (spec) => {
    const car = start(spec);
    for (let t = 0; t < 2.5; t += DT) car.step({ ...idle, gas: 1 }, DT);
    return car.z;
  },
  'a long straight road': (spec) => {
    const car = start(spec);
    for (let t = 0; t < 70; t += DT * 1.5) car.step({ ...idle, gas: 1 }, DT * 1.5);
    return car.speed;
  },
  'tight bends': (spec) => 100 / bends(spec, 14, 240),
  'fast bends': (spec) => 100 / bends(spec, 75, 900),
  'a meadow': (spec) => 100 / bends(spec, 30, 260, 'grass'),
  stopping: (spec) => {
    const car = start(spec, 'road', 15);
    for (let t = 0; t < 12 && car.speed > 0.3; t += DT) car.step({ ...idle, brake: 1 }, DT);
    return 100 / car.z;
  },
  crashes: (spec) => 1 / spec.crash.damage,
  pushing: (spec) => spec.mass,
};
const names = Object.keys(COURSES);
const results = (spec: CarSpec, setup: Setup) => {
  const car = tuned(spec, setup);
  return names.map((n) => COURSES[n](car));
};
const CARS = ['bean', 'goat', 'rocket'] as const;

describe('a car without parts', () => {
  it('is the same car as ever', () => {
    for (const spec of CAR_SPECS) {
      expect(tuned(spec)).toBe(spec);
      expect(tuned(spec, { engine: 'usual', body: 'something unknown' })).toBe(spec);
    }
    expect(isUsual({ tyres: 'race' })).toBe(false);
  });
  it('never changes when another one is tuned', () => {
    const before = JSON.stringify(CAR_SPECS);
    for (const spec of CAR_SPECS) for (const g of TUNING) for (const p of g.parts) tuned(spec, { [g.id]: p.id });
    expect(JSON.stringify(CAR_SPECS)).toBe(before);
  });
});

describe('every part', () => {
  const parts = TUNING.flatMap((g) => g.parts.slice(1).map((p) => [`${g.id}: ${p.name}`, g.id, p.id] as const));
  it.each(parts)('%s is better at something, and worse at something else', (_, group, id) => {
    for (const name of CARS) {
      const spec = carSpec(name),
        usual = results(spec, {}),
        now = results(spec, { [group]: id }),
        change = now.map((v, i) => v / usual[i] - 1),
        text = names.map((n, i) => `${n} ${(change[i] * 100).toFixed(1)}%`).join(', ');
      expect(Math.max(...change), `${name}: ${text}`).toBeGreaterThan(0.015);
      expect(Math.min(...change), `${name}: ${text}`).toBeLessThan(-0.015);
    }
  });
  it('does what its bars in the shop say', () => {
    const same: Partial<Record<Skill, string>> = {
        ...{ start: 'setting off', speed: 'a long straight road', bends: 'tight bends', fastBends: 'fast bends' },
        ...{ meadow: 'a meadow', brakes: 'stopping' },
      },
      wrong: string[] = [];
    for (const name of CARS) {
      const spec = carSpec(name),
        usual = results(spec, {});
      for (const [text, group, id] of parts) {
        const now = results(spec, { [group]: id }),
          said = compare(tuned(spec, { [group]: id }), spec);
        for (const [skill, course] of Object.entries(same)) {
          const i = names.indexOf(course),
            real = now[i] / usual[i] - 1,
            bar = said[skill as Skill],
            both = `${name}, ${text}: ${skill} says ${(bar * 100).toFixed(0)}%, and it is ${(real * 100).toFixed(0)}%`;
          // Only where somebody would feel it: then both must point the same way.
          if (Math.abs(real) > 0.04 && Math.abs(bar) > 0.012 && real * bar < 0) wrong.push(both);
          if (Math.abs(real) > 0.1 && Math.abs(bar) < 0.012) wrong.push(both);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
  it('says what is good and what is bad about it, and costs something', () => {
    for (const g of TUNING)
      for (const p of g.parts.slice(1)) {
        expect(p.good.length * p.bad.length).toBeGreaterThan(50);
        expect(p.price).toBeGreaterThan(0);
      }
  });
});

describe('all mixes of parts', () => {
  const mixes = TUNING.reduce<Setup[]>(
    (all, g) => all.flatMap((m) => g.parts.map((p) => ({ ...m, [g.id]: p.id }))),
    [{}],
  );
  it('have no winner everywhere: for each course another one is the best', () => {
    const spec = carSpec('rocket'),
      all = mixes.map((setup) => ({ setup, r: results(spec, setup) })),
      best = names.map((_, i) => all.reduce((a, b) => (b.r[i] > a.r[i] ? b : a))),
      top = names.map((_, i) => best[i].r[i]);
    // Nobody is nearly the best in more than half of them.
    const most = all.reduce(
      (a, o) => {
        const n = o.r.filter((v, i) => v > top[i] * 0.97).length;
        return n > a.n ? { n, setup: o.setup } : a;
      },
      { n: 0, setup: {} as Setup },
    );
    expect(most.n, JSON.stringify(most.setup)).toBeLessThanOrEqual(names.length / 2);
    expect(new Set(best.map((b) => JSON.stringify(b.setup))).size).toBeGreaterThanOrEqual(6);
  }, 60000);
});
