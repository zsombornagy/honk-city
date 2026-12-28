import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/math';
import { claim, GOALS, suggestion } from '../src/rules/goals';
import { Job, RACES, raceStart, type JobKind } from '../src/rules/jobs';
import { newSave } from '../src/rules/save';
import { makeLayout, pathLength, route } from '../src/world/plan';

const layout = makeLayout();

describe('jobs', () => {
  it('always leaves enough time to drive there calmly', () => {
    for (let seed = 0; seed < 200; seed++) {
      const kind = (['pizza', 'taxi', 'bus', 'ambulance', 'fire'] as JobKind[])[seed % 5];
      let at = layout.pizzeria.stop;
      const job = new Job(kind, layout, at, seed % 9, makeRng(seed));
      const homes = job.stops.filter((s) => s.do !== 'dropoff' || kind === 'taxi');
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

  it('pays more for fast and careful driving, but never nothing', () => {
    const play = (time: number, bump: number) => {
      const job = new Job('pizza', layout, layout.pizzeria.stop, 0, makeRng(3));
      job.update(time); job.bump(bump);
      return job.arrive();
    };
    const good = play(2, 0), bad = play(500, 40);
    expect(good.tip).toBeGreaterThan(bad.tip);
    expect(good).toMatchObject({ stars: 5, perfect: true });
    expect(bad.pay).toBeGreaterThan(0);
    expect(bad.stars).toBe(1);
  });
});

describe('where jobs lead', () => {
  const l = layout, from: Record<string, { x: number; z: number }> = { pizza: l.pizzeria.stop, taxi: l.taxiStand, bus: l.school.stop, ambulance: l.hospital.stop, fire: l.fireStation.stop, ducks: l.duckPark };
  it('is never just around the corner', () => {
    for (const [kind, start] of Object.entries(from)) for (let seed = 0; seed < 60; seed++) {
      let at = start;
      for (const s of new Job(kind as JobKind, l, start, seed % 9, makeRng(seed)).stops) {
        // The school and the hospital are where they are; everything else is chosen far away.
        if (s.do !== 'dropoff' || kind === 'taxi') {
          expect(Math.hypot(s.spot.x - at.x, s.spot.z - at.z), `${kind} ${seed}`).toBeGreaterThan(85);
          expect(pathLength(route(at, s.spot)), `${kind} ${seed}`).toBeGreaterThan(145);
        }
        at = s.spot;
      }
    }
  });
  it('keeps the rings where jobs start apart from each other', () => {
    const all = [...Object.values(from), l.garage.stop, l.policeStation.stop, ...RACES.map(raceStart)];
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(14)));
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
