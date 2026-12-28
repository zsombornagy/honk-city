import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/math';
import { claim, GOALS, suggestion } from '../src/game/goals';
import { Job } from '../src/game/jobs';
import { newSave } from '../src/game/save';
import { makeLayout, pathLength, route } from '../src/world/layout';

const layout = makeLayout();

describe('jobs', () => {
  it('always leaves enough time to drive there calmly', () => {
    for (let seed = 0; seed < 200; seed++) {
      const kind = seed % 2 ? 'pizza' : 'taxi';
      let at = layout.pizzeria.stop;
      const job = new Job(kind, layout, at, seed % 9, makeRng(seed));
      expect(new Set(job.stops.map((s) => s.building)).size).toBe(job.stops.length);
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
