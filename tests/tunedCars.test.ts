import { describe, expect, it } from 'vitest';
import type { CarInput } from '../src/core/controls';
import { carParts } from '../src/vehicles/carParts';
import { CarPhysics, type Ground } from '../src/vehicles/carPhysics';
import { CAR_SPECS, type CarSpec } from '../src/vehicles/catalog';
import { type Setup, TUNING, tuned } from '../src/vehicles/tuning';
import { wreckParts } from '../src/vehicles/wreckParts';

const DT = 1 / 120,
  idle: CarInput = { steer: 0, gas: 0, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false };
const drive = (
  spec: CarSpec,
  ground: Ground,
  seconds: number,
  input: Partial<CarInput>,
  speed = 0,
  look = (_: CarPhysics) => {},
) => {
  const car = new CarPhysics(spec, ground);
  car.place(0, 0, 0);
  car.vz = speed;
  for (let t = 0; t < seconds; t += DT) {
    car.step({ ...idle, ...input }, DT);
    look(car);
  }
  return car;
};
const mixes = TUNING.reduce<Setup[]>(
  (all, g) => all.flatMap((m) => g.parts.map((p) => ({ ...m, [g.id]: p.id }))),
  [{}],
);
const LIMO: Setup = { body: 'limo' };

describe('a tuned car', () => {
  it('gets away from everywhere, whatever somebody has built', () => {
    const weakest = CAR_SPECS.reduce((a, b) => (b.power < a.power ? b : a)),
      stuck: string[] = [];
    for (const [n, setup] of mixes.entries())
      for (const kind of ['grass', 'sand', 'snow', 'ford'] as const) {
        // Forwards, and for some of them backwards as well
        const ground: Ground = { height: () => 0, surface: () => kind },
          ahead = drive(tuned(weakest, setup), ground, 2, { gas: 1 }).z,
          back = n % 7 ? -9 : drive(tuned(weakest, setup), ground, 3, { brake: 1 }).z;
        if (ahead < 2 || back > -1)
          stuck.push(`${kind} ${JSON.stringify(setup)} ${ahead.toFixed(1)} ${back.toFixed(1)}`);
      }
    expect(stuck.slice(0, 5)).toEqual([]);
  });
  it('drives up the ramps of Honk City, also as the longest limousine', () => {
    // As steep as the ones at the beach: 3.4 metres in 12
    const ramp: Ground = {
      height: (_, z) => (z < 10 ? 0 : Math.min(3.4, ((z - 10) / 12) * 3.4)),
      surface: () => 'road',
    };
    for (const spec of CAR_SPECS) {
      let bumped = 0;
      const car = drive(tuned(spec, LIMO), ramp, 2.4, { gas: 1 }, 14, (c) => {
        bumped = Math.max(bumped, c.bumped);
      });
      expect([bumped, car.z > 20], spec.id).toEqual([0, true]);
    }
  });
  it('does not drift only because its wheels spin', () => {
    const road: Ground = { height: () => 0, surface: () => 'road' };
    let slip = 0,
      spins = 0;
    drive(tuned(CAR_SPECS[0], { engine: 'big' }), road, 3, { gas: 1 }, 0, (c) => {
      slip = Math.max(slip, c.slip);
      spins = Math.max(spins, c.spins);
    });
    expect(slip).toBeLessThan(0.5);
    expect(spins).toBeGreaterThan(0);
  });
});

describe('a limousine', () => {
  it('has a driver who sees as much of the road as before', () => {
    for (const spec of CAR_SPECS) {
      const a = carParts(spec).seat,
        b = carParts(tuned(spec, LIMO)).seat;
      // From the eyes to the windscreen it is as far as ever. What is longer is behind the driver.
      expect(b.header - b.eye[2], spec.id).toBeCloseTo(a.header - a.eye[2], 2);
      expect(b.cowl - b.eye[2], spec.id).toBeCloseTo(a.cowl - a.eye[2], 2);
    }
  });
  it('is longer by what its numbers say, also in pieces', () => {
    for (const spec of CAR_SPECS) {
      const long = tuned(spec, LIMO),
        size = (s: CarSpec) => {
          const { shell } = carParts(s);
          shell.computeBoundingBox();
          return shell.boundingBox!.max.z - shell.boundingBox!.min.z;
        };
      expect(size(long) - size(spec), spec.id).toBeCloseTo(long.stretch!, 2);
      const [whole, pieces] = [wreckParts(spec).pieces, wreckParts(long).pieces];
      expect(Object.keys(pieces)).toEqual(Object.keys(whole));
    }
  });
  it('has its camera on the bonnet, and high springs lift it', () => {
    for (const spec of CAR_SPECS) {
      const long = tuned(spec, LIMO);
      expect(long.bonnetView.forward).toBeCloseTo(spec.bonnetView.forward + long.stretch! / 2);
      expect(tuned(spec, { springs: 'high' }).bonnetView.height).toBeCloseTo(spec.bonnetView.height + 0.2);
    }
  });
});
