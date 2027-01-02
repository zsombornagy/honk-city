import { describe, expect, it } from 'vitest';
import { rainSound } from '../src/audio/rain';
import { passTime, SUNSET } from '../src/core/clock';
import { makeRng } from '../src/core/math';
import { FINE, iceAt, slowerBy, type Weather, weatherAt, weatherIcon } from '../src/core/weather';
import { WeatherSystem } from '../src/game/weatherSystem';
import { Daylight } from '../src/graphics/daylight';
import { JOBS, Job, medalTime } from '../src/rules/jobs';
import { CarPhysics, steerFor } from '../src/vehicles/carPhysics';
import { type CarSpec, carSpec } from '../src/vehicles/catalog';
import { tuned } from '../src/vehicles/tuning';
import { wiperAt } from '../src/vehicles/wetGlass';
import { makeGround, makeLayout, NETWORK, TUNNEL_HEIGHT } from '../src/world/plan';

const DAYS = 400,
  STEP = 0.05;
/** Every moment of many days. */
function* moments(days = DAYS): Generator<[day: number, hour: number, now: Weather]> {
  for (let day = 0; day < days; day++)
    for (let hour = 0; hour < 24; hour += STEP) yield [day, hour, weatherAt(day, hour)];
}

describe('the weather', () => {
  it('is sunshine most of the time, and everything else happens now and then', () => {
    const count = { fine: 0, rain: 0, fog: 0, ice: 0, iceUp: 0, bow: 0, all: 0 };
    for (const [, , now] of moments()) {
      count.all++;
      if (!weatherIcon(now)) count.fine++;
      for (const k of ['rain', 'fog', 'ice', 'iceUp', 'bow'] as const) if (now[k] > 0.5) count[k]++;
    }
    const part = (n: number) => n / count.all;
    expect(part(count.fine)).toBeGreaterThan(0.6);
    for (const [k, most] of [
      ['rain', 0.12],
      ['fog', 0.08],
      ['ice', 0.12],
      ['bow', 0.05],
    ] as const) {
      expect(part(count[k]), k).toBeGreaterThan(0.01);
      expect(part(count[k]), k).toBeLessThan(most);
    }
    // Up in the mountains it is colder.
    expect(count.iceUp).toBeGreaterThan(count.ice * 1.5);
  });
  it('comes and goes softly, also at midnight', () => {
    let last: Weather = FINE;
    for (const [day, hour, now] of moments()) {
      for (const k of Object.keys(FINE) as (keyof Weather)[]) {
        expect(now[k]).toBeGreaterThanOrEqual(0);
        expect(now[k]).toBeLessThanOrEqual(1);
        expect(Math.abs(now[k] - last[k]), `${k} on day ${day} at ${hour}`).toBeLessThan(0.17);
      }
      last = now;
    }
  });
  it('has a pattern: clouds before the rain, a wet road after it, fog in the morning, ice only when it is cold', () => {
    for (const [, hour, now] of moments()) {
      if (now.rain > 0.1) expect(now.clouds).toBeGreaterThan(0.8);
      if (now.rain > 0.9) expect(now.wet).toBeGreaterThan(0.5);
      if (now.fog) expect(hour > 3.9 && hour < 9.1).toBe(true);
      if (now.iceUp) expect(hour > 0.3 && hour < 8.4).toBe(true);
      expect(now.ice).toBeLessThanOrEqual(now.iceUp);
      // Nobody is told to look up at a rainbow in the dark.
      if (now.bow) expect(hour).toBeLessThan(SUNSET);
    }
  });
  it('is fine on the first day, and everybody sees rain on the second', () => {
    for (const [day, , now] of moments(1)) expect([day, now]).toEqual([0, FINE]);
    expect([...moments(2)].some(([day, , { rain }]) => day === 1 && rain > 0.9)).toBe(true);
  });
  it('is the same for everybody who knows the day, in any order', () => {
    const a = weatherAt(1, 12);
    weatherAt(77, 3);
    expect(weatherAt(1, 12)).toEqual(a);
  });
  it('goes on with the days of the clock', () => {
    const at = { hour: 23.99, day: 3 };
    for (let i = 0; i < 20; i++) passTime(at, 0.5);
    expect([at.day, at.hour < 1]).toEqual([4, true]);
  });
  it('has pictures for the display', () => {
    expect(
      [FINE, { ...FINE, rain: 1, clouds: 1 }, { ...FINE, fog: 1 }, { ...FINE, iceUp: 1 }].map(weatherIcon),
    ).toEqual([undefined, '🌧️', '🌫️', '❄️']);
  });
});

/** A flat world with such a road. */
const world = (wet: number, ice: number, surface: 'road' | 'grass' = 'road') => ({
  height: () => 0,
  surface: () => surface,
  slippery: () => ({ wet, ice }),
});
const HANDS_OFF = { steer: 0, gas: 0, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false };
const DT = 1 / 120;
/** Metres until it stands. */
function stops(spec: CarSpec, wet: number, ice: number, surface: 'road' | 'grass' = 'road') {
  const car = new CarPhysics(spec, world(wet, ice, surface));
  car.place(0, 0, 0);
  car.vz = 25;
  for (let t = 0; t < 30 && car.speed > 0.3; t += DT) car.step({ ...HANDS_OFF, brake: 1 }, DT);
  return car.z;
}
/** The tightest circle at this speed, in metres across. */
function circles(spec: CarSpec, wet: number, ice: number) {
  const car = new CarPhysics(spec, world(wet, ice));
  car.place(0, 0, 0);
  car.vz = 16;
  let turned = 0;
  for (let t = 0; t < 4; t += DT) {
    car.step({ ...HANDS_OFF, steer: 1, gas: car.speed < 16 ? 0.7 : 0 }, DT);
    if (t > 2) turned += Math.abs(car.yawRate) * DT;
  }
  return 1 / turned;
}

describe('a slippery road', () => {
  it('makes the way to stop longer and the bends wider, and ice more than rain', () => {
    const spec = carSpec('bean');
    for (const of of [stops, circles]) {
      const [dry, wet, ice] = [of(spec, 0, 0), of(spec, 1, 0), of(spec, 0, 1)];
      expect(wet).toBeGreaterThan(dry * 1.1);
      expect(ice).toBeGreaterThan(wet * 1.15);
    }
    // Nobody goes skating on a meadow.
    expect(stops(spec, 0, 1, 'grass')).toBeCloseTo(stops(spec, 0, 0, 'grass'), 5);
  });
  it('is what some tyres are made for, and others are not', () => {
    const tyres = (id?: string) => tuned(carSpec('bean'), id ? { tyres: id } : {}),
      worse = (id: string, wet: number, ice: number) =>
        circles(tyres(id), wet, ice) / circles(tyres(id), 0, 0) / (circles(tyres(), wet, ice) / circles(tyres(), 0, 0));
    expect(worse('race', 1, 0)).toBeGreaterThan(1.15);
    expect(worse('rough', 0, 1)).toBeLessThan(0.85);
    expect(worse('hard', 0, 1)).toBeGreaterThan(1.1);
  });
  it('takes a careful driver so much longer as the clock gives back', () => {
    /** Ten corners with straight pieces between them, as fast as the tyres allow. */
    const lap = (wet: number, ice: number) => {
      const spec = carSpec('bean'),
        car = new CarPhysics(spec, world(wet, ice)),
        holds = circles(spec, 0, 0) / circles(spec, wet, ice),
        slow = 9 * Math.sqrt(holds),
        points = [[0, 0]];
      for (let i = 0; i < 20; i++) {
        const [x, z] = points[i];
        points.push(i % 2 ? [x + 90, z] : [x, z + 90]);
      }
      car.place(0, 0, 0);
      let t = 0;
      for (let i = 1; i < points.length && t < 600; t += DT) {
        const [x, z] = points[i],
          left = Math.hypot(x - car.x, z - car.z);
        if (left < 9) i++;
        const want = Math.sqrt(slow ** 2 + 2 * 5 * holds * Math.max(0, left - 12)),
          off = Math.atan2(x - car.x, z - car.z) - car.yaw,
          turn = Math.atan2(Math.sin(off), Math.cos(off));
        car.step(
          {
            ...HANDS_OFF,
            steer: steerFor(Math.max(-1.6, Math.min(1.6, turn * 3)), spec.length, car.speed),
            gas: car.speed < want ? 1 : 0,
            brake: car.speed > want + 1 ? 0.7 : 0,
          },
          DT,
        );
      }
      return t;
    };
    const dry = lap(0, 0);
    expect(dry).toBeLessThan(200);
    for (const [wet, ice] of [
      [1, 0],
      [0, 1],
    ]) {
      const needs = lap(wet, ice) / dry;
      expect(slowerBy(wet, ice), `${needs}`).toBeGreaterThan(needs - 0.02);
      expect(slowerBy(wet, ice), `${needs}`).toBeLessThan(needs + 0.15);
    }
  });
});

describe('the roads of the island', () => {
  const ground = makeGround(makeLayout());
  it('are dry in tunnels, and frozen up in the mountains before they are in the valley', () => {
    ground.weather.now = { ...FINE, wet: 1, iceUp: 1 };
    expect(ground.slippery(0, 0, 0)).toEqual({ wet: 1, ice: 0 });
    expect(iceAt(ground.weather.now, 120)).toBe(1);
    const inside = NETWORK.edges.flatMap((e) => e.points).filter((p) => !ground.slippery(p.x, p.z, p.y));
    expect(inside.length).toBeGreaterThan(3);
    // On the hill above it is not.
    const p = inside[Math.floor(inside.length / 2)];
    expect(ground.slippery(p.x, p.z, p.y + TUNNEL_HEIGHT * 3)?.wet).toBe(1);
    ground.weather.now = FINE;
    expect(ground.slippery(0, 0, 0)).toBeUndefined();
  });
  it('freeze, and the meadows beside them do not: nobody gets time back for grass', () => {
    ground.weather.now = { ...FINE, ice: 1, iceUp: 1, wet: 1 };
    const seen = new Set<string>();
    for (let x = -1500; x < 1500; x += 37)
      for (let z = -1500; z < 1500; z += 41) {
        const y = ground.height(x, z),
          kind = ground.surface(x, z, y),
          { ice } = ground.slippery(x, z, y) ?? { ice: -1 };
        if (ice < 0) continue;
        seen.add(kind);
        expect(ice, kind).toBe(kind === 'road' || kind === 'dirt' ? 1 : 0);
      }
    expect([...seen]).toEqual(expect.arrayContaining(['road', 'grass']));
    ground.weather.now = FINE;
  });
  it('have ice somewhere: some roads go up so high', () => {
    const high = NETWORK.edges.flatMap((e) => e.points).filter((p) => iceAt({ ...FINE, iceUp: 1 }, p.y) > 0.9);
    expect(high.length).toBeGreaterThan(20);
  });
});

describe('what the player notices', () => {
  const setup = () => {
    const said: string[] = [],
      land = { high: 0 },
      body = { x: 0, y: 0, z: 0, speed: 0 },
      ground = { weather: { now: FINE }, slippery: () => ({ wet: 1, ice: 0 }), height: () => land.high },
      minded: number[] = [],
      system = new WeatherSystem(
        { ground, hud: { toast: (text: string) => said.push(text) } } as never,
        { physics: body } as never,
        { current: { mind: (v: number) => minded.push(v) } } as never,
      );
    return { said, ground, minded, system, land, body };
  };
  it('is told once each time something comes', () => {
    const { said, system } = setup();
    for (const rain of [0, 0.6, 1, 0.7, 0.3, 0.9, 0, 0.8]) {
      system.forced = { ...FINE, rain };
      system.read({ hour: 9, day: 0, passes: true });
      system.update(0.1);
    }
    expect(said).toEqual(['🌧️ Rain!', '🌧️ Rain!']);
  });
  it('is told of fog once on a road that goes up and down', () => {
    const { said, system, body } = setup();
    system.forced = { ...FINE, fog: 1 };
    system.read({ hour: 7, day: 3, passes: true });
    for (let t = 0; t < 60; t++) {
      body.y = 45 + Math.sin(t) * 12;
      system.update(0.1);
    }
    expect(said).toEqual(['🌫️ Fog']);
  });
  it('hears and sees rain only where it comes down', () => {
    const { said, system, body, land } = setup(),
      at = (y: number, high: number) => {
        body.y = y;
        land.high = high;
        system.update(0.1);
        return system.rains;
      };
    system.forced = { ...FINE, rain: 1, wet: 1 };
    system.read({ hour: 12, day: 3, passes: true });
    // Up in the snow, and in a plane above the clouds
    expect([at(150, 150), at(300, 0)]).toEqual([0, 0]);
    expect(said).toEqual([]);
    expect([at(100, 100), at(200, 0)]).toEqual([1, 1]);
    expect(said).toEqual(['🌧️ Rain!']);
    // Over a pass or through a tunnel it is still the same rain.
    expect([at(150, 150), at(0, 0)]).toEqual([0, 1]);
    expect(said).toEqual(['🌧️ Rain!']);
  });
  it('is no night because it rains, or a yellow duck would be painted for the headlights', () => {
    const noon = new Daylight(0).set(12, { ...FINE, rain: 1, clouds: 1, fog: 1 });
    expect(noon.lamps).toBeGreaterThan(0.4);
    expect(noon.dusk).toBe(0);
    expect(new Daylight(22).dusk).toBe(1);
  });
  it('is sunshine as long as the clock stands still', () => {
    const { ground, system } = setup(),
      rainy = [...moments(2)].find(([, , { rain }]) => rain > 0.9)!,
      [day, hour] = rainy;
    system.read({ day, hour, passes: true });
    expect(ground.weather.now.rain).toBeGreaterThan(0.9);
    system.read({ day, hour, passes: false });
    expect(ground.weather.now).toBe(FINE);
  });
  it('gives a job the time back that a slippery road has cost, and more tip', () => {
    const layout = makeLayout(),
      pizza = JOBS.find((j) => j.id === 'pizza')!,
      /** Ten seconds on such a road. */
      drive = (definition: (typeof JOBS)[number], ice: number) => {
        const job = new Job(definition, { layout, from: { x: 0, z: 0 }, rng: makeRng(3) });
        for (let t = 0; t < 10; t += 0.1) {
          job.update(0.1);
          job.mind(slowerBy(0, ice), 0.1);
        }
        return job;
      },
      [dry, icy] = [0, 1].map((ice) => drive(pizza, ice));
    expect(dry.extra).toBe(0);
    expect(icy.left - dry.left).toBeCloseTo(10 * (1 - 1 / slowerBy(0, 1)), 1);
    expect(icy.arrive().tip).toBeGreaterThan(dry.arrive().tip * 1.4);
    // The same for jobs that have a tip of their own.
    for (const id of ['fire', 'ducks', 'thief']) {
      const tips = [0, 1].map((ice) => {
        const job = drive(JOBS.find((j) => j.id === id)!, ice);
        job.index = job.stops.length - 1;
        return job.arrive().tip;
      });
      expect(tips[1], id).toBeGreaterThan(tips[0] * 1.3);
    }
    // For the next house it begins again.
    expect(icy.extra).toBe(0);
    // Medals: nobody is too late because of the ice.
    const course = JOBS.find((j) => j.course && !j.course.points)!,
      medal = (ice: number) => {
        const job = drive(course, 0),
          gold = medalTime(course.course!, job.length, 3);
        job.index = job.stops.length - 1;
        job.time = gold + 5;
        job.extra = ice * 20;
        job.arrive();
        return job.medal;
      };
    expect([medal(0), medal(1)]).toEqual([2, 3]);
  });
  it('moves the wipers once there and back, and softly at both ends', () => {
    expect([wiperAt(0), wiperAt(1)].map((v) => Math.round(v * 100))).toEqual([7, 7]);
    expect(wiperAt(0.5)).toBeGreaterThan(1.6);
    expect(wiperAt(0.02) - wiperAt(0)).toBeLessThan((wiperAt(0.27) - wiperAt(0.25)) / 4);
  });
  it('sounds like rain: never silent, never too loud, and without a click where it begins again', () => {
    const rate = 24000,
      sound = rainSound(rate, makeRng(7)),
      loud = (from: number, to: number) =>
        Math.sqrt(sound.slice(from, to).reduce((s, v) => s + v * v, 0) / (to - from));
    for (let i = 0; i + rate / 4 <= sound.length; i += rate / 4) {
      expect(loud(i, i + rate / 4)).toBeGreaterThan(0.06);
      expect(loud(i, i + rate / 4)).toBeLessThan(0.18);
    }
    expect(Math.abs(sound[0] - sound.at(-1)!)).toBeLessThan(0.5);
  });
});
