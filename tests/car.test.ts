import { describe, expect, it } from 'vitest';
import type { CarInput } from '../src/core/controls';
import { newSave } from '../src/rules/save';
import { CarPhysics, type Ground } from '../src/vehicles/carPhysics';
import { CAR_CATALOG, CAR_SPECS } from '../src/vehicles/catalog';
import { topSpeed } from '../src/vehicles/topSpeed';

const flat: Ground = { height: () => 0, surface: () => 'road' };
const idle: CarInput = { steer: 0, gas: 0, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false };
const run = (car: CarPhysics, input: Partial<CarInput>, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 120) car.step({ ...idle, ...input }, 1 / 120);
};

describe('driving', () => {
  it.each(CAR_SPECS.map((c) => [c.name, c] as const))('%s reaches a fun speed and stops again', (_, spec) => {
    const car = new CarPhysics(spec, flat);
    run(car, { gas: 1 }, 5);
    expect(car.speed).toBeGreaterThan(14);
    run(car, { gas: 1 }, 30);
    expect(car.speed).toBeGreaterThan(spec.gears.at(-1)! * 0.75);
    expect(car.speed).toBeLessThan(spec.gears.at(-1)! * 1.05);
    run(car, { brake: 1 }, 5);
    expect(Math.abs(car.speed)).toBeLessThan(spec.reverse * 1.1); // stopped, then backwards
  });

  describe('the wheels, which the speedometer listens to,', () => {
    /** Two seconds in the air, at 15 m/s, after some driving on the ground. */
    const flight = (input: Partial<CarInput>, mode: 'auto' | 'stick' | 'clutch' = 'auto') => {
      let floor = 0;
      const car = new CarPhysics(CAR_SPECS[0], { height: () => floor, surface: () => 'road' });
      car.gearbox.mode = mode;
      car.vz = 15;
      run(car, { gas: 0.6 }, 1);
      const before = { speed: car.speed, wheels: car.wheels, gear: car.gearbox.gear };
      floor = -200;
      run(car, input, 2);
      expect(car.airborne).toBe(true);
      return { car, before };
    };
    it('turn as fast as the car drives', () => {
      const { before } = flight({});
      expect(before.wheels).toBeCloseTo(before.speed, 0);
    });
    it('race in the air at full gas, and the engine howls', () => {
      const { car, before } = flight({ gas: 1 });
      expect(car.wheels).toBeGreaterThan(before.wheels * 1.2);
      expect(car.gearbox.rev).toBeGreaterThan(0.95);
      // The car itself gets no faster up there, and the automatic gearbox waits for the road.
      expect(car.speed).toBeCloseTo(before.speed, 1);
      expect(car.gearbox.gear).toBe(before.gear);
    });
    it('stand still in the air when somebody brakes', () => {
      expect(Math.abs(flight({ brake: 1 }).car.wheels)).toBeLessThan(0.5);
      expect(Math.abs(flight({ handbrake: true }).car.wheels)).toBeLessThan(0.5);
    });
    it('roll out when the clutch is pressed, whatever the engine does', () => {
      const { car, before } = flight({ gas: 1, clutch: 1, stick: 6 }, 'clutch');
      expect(car.wheels).toBeLessThan(before.wheels);
    });
    it('roll out slowly when nobody touches a pedal', () => {
      const { car, before } = flight({});
      expect(car.wheels).toBeLessThan(before.wheels);
      expect(car.wheels).toBeGreaterThan(before.wheels * 0.5);
    });
  });

  describe('a jump from hill to hill', () => {
    /** Rolling hills, `high` metres up and down every 60 m, with half gas for 8 seconds. */
    const over = (high: number, speed: number) => {
      const car = new CarPhysics(CAR_SPECS[0], {
        height: (_, z) => (high * (1 - Math.cos((z / 60) * 2 * Math.PI))) / 2,
        surface: () => 'road',
        hilly: () => true,
      });
      car.vz = speed;
      let air = 0,
        lost = 0,
        steepest = 0;
      for (let t = 0; t < 8; t += 1 / 120) {
        const { airborne, speed: before, vy } = car;
        car.step({ ...idle, gas: 0.5 }, 1 / 120);
        if (car.airborne) air += 1 / 120;
        if (car.airborne && car.airTime > 0.4) {
          // The nose follows the flight: it never points up while the car falls fast.
          if (car.vy < -8) steepest = Math.min(steepest, car.pitch);
        }
        if (airborne && !car.airborne && car.vy > 2) lost = Math.max(lost, before - car.speed);
        expect(car.speed, `${vy}`).toBeGreaterThan(0);
      }
      return { air, lost, steepest };
    };
    it('does not go on and on, because a slope that is hit takes speed', () => {
      const { air, lost } = over(8, 40);
      expect(air).toBeGreaterThan(1.5);
      expect(air).toBeLessThan(5);
      expect(lost).toBeGreaterThan(2);
    });
    it('comes down with the nose down', () => {
      expect(over(8, 40).steepest).toBeGreaterThan(-0.05);
    });
    it('does not happen at all at an ordinary speed', () => {
      expect(over(4, 22).air).toBe(0);
    });
  });

  it('turns right when the wheel goes right', () => {
    const car = new CarPhysics(CAR_SPECS[0], flat);
    run(car, { gas: 0.5, steer: 1 }, 1.5);
    expect(car.x).toBeLessThan(-0.5); // facing +z, right is -x
  });

  describe('on the side of a mountain', () => {
    /** A slope that begins after 10 m of flat grass, `steep` metres up for each metre. */
    const slope = (steep: number): Ground => ({
      height: (_, z) => Math.max(0, z - 10) * steep,
      surface: () => 'grass',
      hilly: () => true,
    });
    /** Full throttle for some seconds. How high it got, how often it was thrown back, and its speed at the end. */
    const climb = (id: string, steep: number, from = 0, seconds = 6) => {
      const car = new CarPhysics(CAR_SPECS.find((c) => c.id === id)!, slope(steep));
      car.place(0, from, 0);
      let bumps = 0,
        top = 0,
        back = 0;
      for (let t = 0; t < seconds; t += 1 / 120) {
        car.step({ ...idle, gas: 1 }, 1 / 120);
        if (car.bumped) bumps++;
        car.bumped = 0;
        top = Math.max(top, car.y);
        back = Math.min(back, car.speed);
      }
      return { bumps, top, back };
    };
    it('every car climbs every hill, and nothing throws it back', () => {
      for (const { id } of CAR_SPECS)
        for (const steep of [0.4, 0.7, 1, 1.4, 2]) {
          const { bumps, top, back } = climb(id, steep);
          expect(bumps, `${id} at ${steep}`).toBe(0);
          expect(top, `${id} at ${steep}`).toBeGreaterThan(8);
          expect(back, `${id} at ${steep}`).toBeGreaterThan(-1);
        }
    });
    it('a car lies on the slope it climbs, however steep', () => {
      for (const { id } of CAR_SPECS)
        for (const steep of [0.7, 1.2, 2]) {
          const car = new CarPhysics(CAR_SPECS.find((c) => c.id === id)!, slope(steep));
          car.place(0, 60, 0);
          for (let t = 0; t < 2; t += 1 / 120) car.step({ ...idle, gas: 1 }, 1 / 120);
          expect(Math.abs(-car.pitch - Math.atan(steep)), `${id} at ${steep}`).toBeLessThan(0.12);
        }
    });
    it('letting go of the gas is no brake on the way down', () => {
      const down = (gas: number) => {
        const car = new CarPhysics(CAR_SPECS.find((c) => c.id === 'bean')!, slope(1));
        car.place(0, 400, Math.PI);
        car.vz = -10;
        for (let t = 0; t < 4; t += 1 / 120) car.step({ ...idle, gas }, 1 / 120);
        return car.speed;
      };
      expect(down(0)).toBeGreaterThan(14);
    });
    it('every car stops at a slope that is too steep, without a dent', () => {
      for (const { id } of CAR_SPECS) {
        const { bumps, back } = climb(id, 2.8, -5, 4);
        expect(bumps, id).toBe(0);
        // It rolls back, it does not fly back.
        expect(back, id).toBeGreaterThan(-3);
      }
    });
    it('nobody hops where a hill gets too steep', () => {
      for (const id of ['monster', 'bean']) {
        const spec = CAR_SPECS.find((c) => c.id === id)!,
          // As steep as a car can climb, and then steeper
          [first, then] = [1.3, 2.8],
          car = new CarPhysics(spec, {
            ...slope(0),
            height: (_, z) => Math.max(0, Math.min(z, 25) - 10) * first + Math.max(0, z - 25) * then,
          });
        run(car, { gas: 1 }, 2);
        let air = 0;
        for (let t = 0; t < 6; t += 1 / 120) {
          car.step({ ...idle, gas: t < 3 ? 1 : 0 }, 1 / 120);
          if (car.z > 18 && car.airborne) air++;
        }
        expect(air, id).toBe(0);
      }
    });
    it('nobody is lifted on top of a step in the rock, on wheels or in the air', () => {
      for (const id of ['monster', 'limo'])
        for (const fly of [0, 2]) {
          const spec = CAR_SPECS.find((c) => c.id === id)!,
            car = new CarPhysics(spec, { ...slope(0), height: (_, z) => (z > 20 ? 5 : 0) });
          car.place(0, 14, 0);
          car.vz = 14;
          car.y = car.vy = fly;
          car.airborne = fly > 0;
          for (let t = 0; t < 2; t += 1 / 120) {
            const { y } = car;
            car.step({ ...idle, gas: 1 }, 1 / 120);
            expect(car.y - y, id).toBeLessThan(1);
          }
          expect(car.z, id).toBeLessThan(20);
        }
    });
    it('a wall is still a wall', () => {
      const car = new CarPhysics(CAR_SPECS.find((c) => c.id === 'monster')!, {
        ...slope(0),
        height: (_, z) => (z > 10 ? 9 : 0),
      });
      run(car, { gas: 1 }, 3);
      expect(car.bumped).toBeGreaterThan(5);
      expect(car.z).toBeLessThan(10);
    });
  });

  it('slides with the handbrake', () => {
    const car = new CarPhysics(CAR_SPECS[0], flat);
    run(car, { gas: 1 }, 5);
    run(car, { steer: 1 }, 0.5);
    const grip = car.slip;
    run(car, { steer: 1, handbrake: true }, 0.5);
    expect(car.slip).toBeGreaterThan(grip + 1);
  });

  it('jumps off a ramp and lands', () => {
    const ramp: Ground = { surface: () => 'road', height: (_x, z) => (z > 60 && z < 69 ? ((z - 60) / 9) * 2.4 : 0) };
    const car = new CarPhysics(CAR_SPECS[0], ramp);
    let air = 0,
      top = 0;
    for (let t = 0; t < 9; t += 1 / 120) {
      car.step({ ...idle, gas: 1 }, 1 / 120);
      air = Math.max(air, car.airTime);
      top = Math.max(top, car.y);
    }
    expect(air).toBeGreaterThan(0.5);
    expect(top).toBeGreaterThan(2.4);
    expect(top).toBeLessThan(8);
    expect(car.airborne).toBe(false);
    expect(car.y).toBeCloseTo(0, 1);
  });
});

describe('the gearbox', () => {
  it('needs the clutch only in clutch mode', () => {
    const car = new CarPhysics(CAR_SPECS[0], flat);
    car.gearbox.mode = 'clutch';
    car.gearbox.gear = 0;
    car.step({ ...idle, stick: 1 }, 1 / 60);
    expect(car.gearbox.grind).toBe(true);
    expect(car.gearbox.gear).toBe(0);
    car.step({ ...idle, stick: 1, clutch: 1 }, 1 / 60);
    expect(car.gearbox.gear).toBe(1);
    car.gearbox.mode = 'stick';
    car.step({ ...idle, stick: 2 }, 1 / 60);
    expect(car.gearbox.gear).toBe(2);
  });

  it('pulls much harder in first than in fifth', () => {
    const go = (stick: number) => {
      const car = new CarPhysics(CAR_SPECS[0], flat);
      car.gearbox.mode = 'stick';
      run(car, { gas: 1, stick }, 1.5);
      return car.speed;
    };
    expect(go(1)).toBeGreaterThan(go(5) * 3);
    expect(go(-1)).toBeLessThan(-3);
  });
});

describe('the garage', () => {
  it('goes from cheap to dear, and the first car is free', () => {
    const prices = CAR_SPECS.map((c) => c.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(prices[0]).toBe(0);
    expect(newSave().cars).toEqual([CAR_SPECS[0].id]);
  });
  it('has no two cars with the same name or joke', () => {
    for (const key of ['id', 'name', 'blurb'] as const)
      expect(new Set(CAR_SPECS.map((c) => c[key])).size).toBe(CAR_SPECS.length);
  });
  it('promises only speeds that a car reaches, and has no gear that nobody needs', () => {
    for (const spec of CAR_SPECS) {
      const car = new CarPhysics(spec, flat);
      run(car, { gas: 1 }, 60);
      expect(topSpeed(spec), spec.id).toBeCloseTo(car.speed * 3.6, 0);
      expect(car.gearbox.gear, spec.id).toBe(spec.gears.length);
    }
  });
  it('has cars that are as long as their drawing', () => {
    for (const { spec, body } of Object.values(CAR_CATALOG)) {
      expect(body.top.at(-1)![0] * 2, spec.id).toBeCloseTo(spec.length);
      expect(body.top[0][0], spec.id).toBeCloseTo(-spec.length / 2);
    }
  });
});

describe('a car that is pushed aside', () => {
  /** Flat land, then a slope that goes up along x, and a cliff at x = 60. */
  const slope: Ground = {
    height: (x) => (x > 60 ? 80 : Math.max(0, x) * 1.2),
    surface: () => 'grass',
    hilly: () => true,
  };
  it.each(['bean', 'monster', 'bus'])('into a slope, is on top of it and drives on: %s', (id) => {
    const car = new CarPhysics(CAR_SPECS.find((c) => c.id === id)!, slope);
    // Across the slope
    car.place(20, 0, 0);
    run(car, {}, 0.5);
    for (const push of [0.3, 1.5, 3]) {
      const { x, z } = car;
      car.x += push;
      run(car, {}, 0.05);
      expect(car.x).toBeGreaterThan(x + push - 0.5);
      expect(slope.height(car.x, car.z) - car.y).toBeLessThan(0.3);
      run(car, { gas: 1 }, 2);
      expect(Math.hypot(car.x - x, car.z - z)).toBeGreaterThan(3);
      expect(slope.height(car.x, car.z) - car.y).toBeLessThan(0.3);
    }
  });
  it('into a cliff, is back where it was, and does not stand on top of it', () => {
    const car = new CarPhysics(CAR_SPECS[0], slope);
    car.place(59, 0, 0);
    run(car, { handbrake: true }, 0.2);
    const { x, y } = car;
    car.x += 2;
    run(car, { handbrake: true }, 0.05);
    expect(car.x).toBeCloseTo(x, 0);
    expect(car.y).toBeCloseTo(y, 0);
  });
  it('through the air into a slope, lands on it', () => {
    const car = new CarPhysics(CAR_SPECS[0], slope);
    car.place(20, 0, 0);
    Object.assign(car, { y: 26, vy: 0, airborne: true, x: 23 });
    run(car, {}, 1);
    expect(car.airborne).toBe(false);
    expect(slope.height(car.x, car.z) - car.y).toBeLessThan(0.3);
  });
});
