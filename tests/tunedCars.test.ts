import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import type { CarInput } from '../src/core/controls';
import { axlesOf, carParts } from '../src/vehicles/carParts';
import { CarPhysics, type Ground } from '../src/vehicles/carPhysics';
import { CAR_CATALOG, CAR_SPECS, type CarSpec } from '../src/vehicles/catalog';
import { thingsIn } from '../src/vehicles/stretch';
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
/** How long each thing in a shape is, from the back to the front. */
const lengths = (g: BufferGeometry) =>
  thingsIn(g).map((corners) => {
    const z = corners.map((i) => g.attributes.position.getZ(i));
    return Math.max(...z) - Math.min(...z);
  });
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
      let bumped = 0,
        nose = 0;
      const car = drive(tuned(spec, LIMO), ramp, 2.4, { gas: 1 }, 14, (c) => {
        bumped = Math.max(bumped, c.bumped);
        // In the middle, where all of the car is on the ramp
        if (c.z < 16.5) nose = c.pitch;
      });
      expect([bumped, car.z > 20], spec.id).toEqual([0, true]);
      // It leans as the ramp does, or its nose would be inside of it.
      expect(nose, spec.id).toBeLessThan(-0.15);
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
  it('keeps its wheels in the middle of their arches', () => {
    for (const spec of CAR_SPECS) {
      const long = tuned(spec, LIMO),
        [a, b] = [spec, long].map((s) => carParts(s).shell.attributes.position),
        r = spec.wheelRadius + CAR_CATALOG[spec.id].archGap;
      for (const [n, axle] of axlesOf(spec).entries()) {
        const moved = axlesOf(long)[n] - axle;
        let corners = 0,
          wrong = 0;
        for (let i = 0; i < a.count; i++) {
          if (Math.abs(a.getZ(i) - axle) > r) continue;
          corners++;
          if (Math.abs(b.getZ(i) - a.getZ(i) - moved) > 1e-4) wrong++;
        }
        expect(corners, spec.id).toBeGreaterThan(20);
        expect(wrong, `${spec.id} ${n}`).toBe(0);
      }
    }
  });
  it('draws out its doors, but nobody who sits in it, and no seat', () => {
    // Every triangle is as long as before, only somewhere else.
    const longest = (g: BufferGeometry) => {
      const at = g.attributes.position,
        index = g.index,
        corner = (i: number) => at.getZ(index ? index.getX(i) : i),
        sizes: number[] = [];
      for (let i = 0; i < (index?.count ?? at.count); i += 3) {
        const z = [corner(i), corner(i + 1), corner(i + 2)];
        sizes.push(Math.max(...z) - Math.min(...z));
      }
      return sizes;
    };
    for (const spec of CAR_SPECS) {
      const long = tuned(spec, LIMO);
      for (const [a, b] of [
        [carParts(spec).interior, carParts(long).interior],
        [wreckParts(spec).innards, wreckParts(long).innards],
      ]) {
        const [before, after] = [longest(a), longest(b)];
        expect(Math.max(...after.map((s, i) => Math.abs(s - before[i]))), spec.id).toBeLessThan(1e-4);
      }
    }
  });
  it('has door handles for hands as big as before', () => {
    for (const spec of CAR_SPECS) {
      const long = tuned(spec, LIMO);
      for (const [a, b] of [
        [carParts(spec).shiny, carParts(long).shiny],
        [wreckParts(spec).pieces.doorLeft?.shiny, wreckParts(long).pieces.doorLeft?.shiny],
      ]) {
        if (!a || !b) continue;
        const [before, after] = [lengths(a), lengths(b)];
        // Only long things, such as a strip along the side, may get longer.
        for (const [i, size] of before.entries()) if (size < 0.3) expect(after[i], spec.id).toBeCloseTo(size, 3);
      }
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
