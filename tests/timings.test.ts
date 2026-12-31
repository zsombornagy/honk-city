import { expect, it } from 'vitest';
import { Timings } from '../src/core/timings';

it('knows where the time went while loading, and nothing is lost', () => {
  let now = 0;
  const t = new Timings(() => now),
    after = (ms: number, name: string) => {
      now += ms;
      t.done(name);
    };
  after(120, 'files');
  after(300, 'houses');
  after(8, 'waiting');
  after(200, 'houses');
  expect(t.list).toEqual([
    { name: 'files', ms: 120 },
    { name: 'houses', ms: 500 },
    { name: 'waiting', ms: 8 },
  ]);
  expect(t.total).toBe(628);
  expect(t.list.reduce((sum, p) => sum + p.ms, 0)).toBe(t.total);
});
