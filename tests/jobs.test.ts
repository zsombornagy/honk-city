import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/math';
import { claim, GOALS, suggestion } from '../src/rules/goals';
import { JOBS, Job, jobById } from '../src/rules/jobs';
import { newSave } from '../src/rules/save';
import { makeLayout, pathLength, route } from '../src/world/plan';

const layout = makeLayout();

describe('jobs', () => {
  it('always leaves enough time to drive there calmly', () => {
    for (let seed = 0; seed < 200; seed++) {
      const kind = ['pizza', 'taxi', 'bus', 'ambulance', 'fire'][seed % 5];
      let at = layout.pizzeria.stop;
      const job = new Job(jobById(kind), { layout, from: at, level: seed % 9, rng: makeRng(seed) });
      const homes = job.stops.filter((s) => s.task !== 'dropoff' || kind === 'taxi');
      expect(new Set(homes.map((s) => s.building)).size).toBe(homes.length);
      while (!job.done) {
        const to = job.stop.spot;
        expect(job.limit * 8).toBeGreaterThan(pathLength(route(at, to)));
        at = to;
        job.arrive();
      }
      expect(job.earned).toBeGreaterThan(0);
    }
  });

  it('never brings the eggs back to the hens', () => {
    const farm = jobById('eggs').startsAt(layout);
    for (let seed = 0; seed < 150; seed++) {
      const job = new Job(jobById('eggs'), { layout, from: farm, level: 9, rng: makeRng(seed) });
      for (const s of job.stops) expect(s.spot).not.toBe(farm);
    }
  });

  it('pays more for fast and careful driving, but never nothing', () => {
    const play = (time: number, bump: number) => {
      const job = new Job(jobById('pizza'), { layout, from: layout.pizzeria.stop, rng: makeRng(3) });
      job.update(time);
      job.bump(bump);
      return job.arrive();
    };
    const good = play(2, 0),
      bad = play(500, 40);
    expect(good.tip).toBeGreaterThan(bad.tip);
    expect(good).toMatchObject({ stars: 5, perfect: true });
    expect(bad.pay).toBeGreaterThan(0);
    expect(bad.stars).toBe(1);
  });
});

describe('where jobs lead', () => {
  const jobs = ['pizza', 'taxi', 'bus', 'ambulance', 'fire', 'ducks'].map(jobById);
  it('is never just around the corner', () => {
    for (const definition of jobs)
      for (let seed = 0; seed < 60; seed++) {
        let at = definition.startsAt(layout);
        for (const s of new Job(definition, { layout, from: at, level: seed % 9, rng: makeRng(seed) }).stops) {
          // The school and the hospital are where they are; everything else is chosen far away.
          if (s.task !== 'dropoff' || definition.id === 'taxi') {
            expect(Math.hypot(s.spot.x - at.x, s.spot.z - at.z), `${definition.id} ${seed}`).toBeGreaterThan(85);
            expect(pathLength(route(at, s.spot)), `${definition.id} ${seed}`).toBeGreaterThan(145);
          }
          at = s.spot;
        }
      }
  });
  it('keeps the rings where jobs start apart from each other', () => {
    const all = [...JOBS.map((j) => j.startsAt(layout)), layout.garage.stop];
    all.forEach((a, i) =>
      all.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(14)),
    );
  });
});

describe('goals', () => {
  it('pays each goal once', () => {
    const s = newSave();
    expect(claim(s)).toHaveLength(0);
    s.stats.pizzas = 1;
    expect(claim(s).map((g) => g.id)).toEqual(['pizza1']);
    expect(s.money).toBe(10);
    expect(claim(s)).toHaveLength(0);
    expect(suggestion(s)).toBeDefined();
    expect(new Set(GOALS.map((g) => g.id)).size).toBe(GOALS.length);
  });
});

describe('the first stop', () => {
  it('pays for the way from the start, although the car has moved since', () => {
    const car = { ...layout.pizzeria.stop },
      job = new Job(jobById('pizza'), { layout, from: car, rng: makeRng(3) });
    const start = { ...car },
      metres = pathLength(route(start, job.stop.spot));
    // The game hands over the car itself, which stands at the stop by the time it is paid.
    Object.assign(car, { x: job.stop.spot.x, z: job.stop.spot.z });
    expect(metres).toBeGreaterThan(200);
    expect(job.arrive().pay).toBe(Math.round(6 + metres / 40));
  });
});
