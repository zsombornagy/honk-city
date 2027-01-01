import { describe, expect, it } from 'vitest';
import { NearMisses, type Passed } from '../src/rules/nearMiss';

const DT = 1 / 60;
/** Passes a car at a distance of `gap` metres to its side. Returns the coins. */
function pass(
  m: NearMisses,
  {
    gap = 0.6,
    speed = 50,
    other = 25,
    who = {},
    oncoming = false,
  }: Partial<Passed> & { other?: number; oncoming?: boolean } = {},
) {
  const closing = speed + (oncoming ? other : -other);
  let coins = 0;
  for (let ahead = 20; ahead > -20; ahead -= closing * DT) {
    // Beside each other for a car length, otherwise the way from nose to tail
    const air = Math.hypot(gap, Math.max(0, Math.abs(ahead) - 4.5));
    for (const n of m.update(DT, speed, [
      { who, gap: Math.abs(ahead) < 4.5 ? gap : air, ahead, speed: other, closing },
    ]))
      coins += n.coins;
  }
  return coins;
}

describe('a near miss', () => {
  it('pays for who passes another car very closely and very fast', () => {
    expect(pass(new NearMisses())).toBeGreaterThan(0);
    expect(pass(new NearMisses(), { oncoming: true })).toBeGreaterThan(0);
  });
  it('pays more the closer and the faster', () => {
    const coins = (more: Parameters<typeof pass>[1]) => pass(new NearMisses(), more);
    expect(coins({ gap: 0.1, speed: 85 })).toBeGreaterThan(coins({ gap: 1.2, speed: 85 }));
    expect(coins({ speed: 85 })).toBeGreaterThan(coins({ speed: 40 }));
  });
  it('is none with a lane in between, in a jam, or beside somebody who stands', () => {
    for (const no of [{ gap: 2.2 }, { speed: 15, other: 2 }, { speed: 30, other: 24 }, { other: 0 }, { gap: -0.1 }])
      expect(pass(new NearMisses(), no), JSON.stringify(no)).toBe(0);
  });
  it('counts more and more in a row, but not without an end', () => {
    const m = new NearMisses(),
      coins = Array.from({ length: 7 }, () => pass(m));
    expect(coins[1]).toBeGreaterThan(coins[0]);
    expect(coins[3]).toBeGreaterThan(coins[1]);
    expect(coins[6]).toBe(coins[4]);
    expect(m.row).toBe(7);
    expect(coins[6]).toBeLessThan(17);
  });
  it('begins a new row after a pause or a crash', () => {
    for (const end of [(m: NearMisses) => m.update(12, 50, []), (m: NearMisses) => m.crash()]) {
      const m = new NearMisses();
      pass(m);
      pass(m);
      end(m);
      expect(pass(m)).toBe(pass(new NearMisses()));
    }
  });
  it('counts the same car once, and not by going back and forth beside it', () => {
    const m = new NearMisses(),
      who = {};
    expect(pass(m, { who })).toBeGreaterThan(0);
    expect(pass(m, { who })).toBe(0);
    m.update(30, 50, []);
    expect(pass(m, { who })).toBeGreaterThan(0);
  });
  it('pays nothing for a car that was touched, also when that was before the closest moment was over', () => {
    const m = new NearMisses(),
      who = {};
    m.update(DT, 50, [{ who, gap: 0.4, ahead: 1, speed: 25, closing: 25 }]);
    m.crash();
    expect(m.update(DT, 50, [{ who, gap: 0.4, ahead: -0.5, speed: 25, closing: 25 }])).toEqual([]);
  });
});
