import { describe, expect, it } from 'vitest';
import { EGGS, FREIGHT_COINS, Freight, FURTHER, GOODS, goalOf, placeOf, wantedAt } from '../src/rules/freight';
import { RAILWAY } from '../src/world/plan';

const all = GOODS.map((_, i) => i);
const numberOf = (care: string) => GOODS.findIndex((g) => g.care === care);

describe('the goods train', () => {
  it('has goods for every station, and each of them has a station that waits for it', () => {
    expect(GOODS).toHaveLength(RAILWAY!.stations.length);
    for (const goods of all) expect(wantedAt(goalOf(goods))).toBe(goods);
    expect(new Set(all.map(goalOf)).size).toBe(GOODS.length);
  });
  it('never has two loads on the same place, all around the island', () => {
    const freight = new Freight();
    for (let stop = 0; stop < 20; stop++) {
      const station = stop % GOODS.length,
        there = freight.unload(station);
      expect(!!there, `stop ${stop}`).toBe(stop >= FURTHER);
      freight.load(station);
      const places = freight.aboard.map(placeOf);
      expect(new Set(places).size).toBe(places.length);
    }
    expect(freight.aboard).toHaveLength(FURTHER);
  });
  it('unloads only where somebody waits for it', () => {
    const freight = new Freight();
    freight.load(0);
    expect(freight.unload(1)).toBeUndefined();
    expect(freight.unload(2)).toBeUndefined();
    expect(freight.unload(3)?.goods).toBe(GOODS[0]);
    expect(freight.unload(3)).toBeUndefined();
  });
  it('breaks eggs when somebody brakes hard, and none with a soft foot', () => {
    const number = numberOf('fragile'),
      arrive = (braking: number) => {
        const freight = new Freight();
        freight.load(number);
        // From top speed to standing
        for (let speed = 27; speed > 0; speed -= braking / 60) freight.ride(1 / 60, braking);
        return { text: freight.text, ...freight.unload(goalOf(number))! };
      };
    expect(arrive(2.5)).toMatchObject({ coins: FREIGHT_COINS, word: 'Not one egg is broken!' });
    const hard = arrive(4.2);
    expect(hard.coins).toBeLessThan(FREIGHT_COINS);
    expect(hard.coins).toBeGreaterThan(0);
    expect(hard.text).toMatch(/^🥚 \d+\/12$/);
    expect(hard.word).toBe(`${hard.text.slice(3).split('/')[0]} of ${EGGS} eggs are whole.`);
  });
  it('lets ice melt by the second, and pays a little also for a puddle', () => {
    const number = numberOf('melts'),
      after = (seconds: number) => {
        const freight = new Freight();
        freight.load(number);
        for (let t = 0; t < seconds; t++) freight.ride(1, 0);
        return freight.unload(goalOf(number))!.coins;
      };
    expect(after(60)).toBeLessThan(after(0));
    expect(after(0)).toBe(FREIGHT_COINS);
    expect(after(5000)).toBeGreaterThan(0);
  });
  it('is slower to start with stones', () => {
    const freight = new Freight();
    expect(freight.strength).toBe(1);
    freight.load(numberOf('heavy'));
    expect(freight.strength).toBeLessThan(0.8);
    expect(freight.strength).toBeGreaterThan(0.5);
  });
  it('tells others in one number what lies there', () => {
    const mine = new Freight(),
      theirs = new Freight();
    for (const goods of [0, 2, 5]) mine.load(goods);
    theirs.load(1);
    theirs.code = mine.code;
    expect(theirs.aboard).toEqual([0, 2, 5]);
    theirs.code = 0;
    expect(theirs.aboard).toEqual([]);
  });
});
