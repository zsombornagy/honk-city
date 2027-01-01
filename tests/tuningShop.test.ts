import { describe, expect, it } from 'vitest';
import { migrate, newSave, type Save } from '../src/rules/save';
import { CAR_SPECS, carSpec } from '../src/vehicles/catalog';
import { itemsOf } from '../src/vehicles/looks';
import { compare, packSetup, readSetup, type Setup, SHELVES, skillsOf, TUNING } from '../src/vehicles/tuning';
import { fit, isFitted, ownsPart, tunedCar } from '../src/vehicles/tuningShop';

const shelf = (id: string) => SHELVES.find((s) => s.id === id)!,
  item = (on: string, id: string) => itemsOf(shelf(on)).find((i) => i.id === id)!;
const rich = (money = 1000): Save => Object.assign(newSave(), { money, cars: ['bean', 'rocket'] });

describe('the tuning shop', () => {
  it('sells a part once, and then it can go in and out for free', () => {
    const save = rich(200),
      wing = item('spoiler', 'wing');
    expect(fit(save, shelf('spoiler'), wing)).toBe(true);
    expect([save.money, isFitted(save, shelf('spoiler'), wing)]).toEqual([120, true]);
    fit(save, shelf('spoiler'), item('spoiler', 'usual'));
    expect(isFitted(save, shelf('spoiler'), wing)).toBe(false);
    fit(save, shelf('spoiler'), wing);
    expect(save.money).toBe(120);
  });
  it('sells nothing to somebody without enough coins', () => {
    const save = rich(20);
    expect(fit(save, shelf('engine'), item('engine', 'big'))).toBe(false);
    expect([save.money, save.parts, save.setups]).toEqual([20, {}, {}]);
  });
  it('gives each car its own parts', () => {
    const save = rich();
    fit(save, shelf('body'), item('body', 'limo'));
    save.car = 'rocket';
    expect(ownsPart(save, shelf('body'), item('body', 'limo'))).toBe(false);
    expect(tunedCar(save)).toBe(carSpec('rocket'));
    save.car = 'bean';
    expect(tunedCar(save).length).toBeGreaterThan(carSpec('bean').length * 1.4);
  });
  it('asks nothing for what every car comes with', () => {
    const save = rich(0);
    for (const s of SHELVES) expect(fit(save, s, itemsOf(s)[0])).toBe(true);
    expect(save.money).toBe(0);
  });
  it('keeps everything in the save, also what this version does not know', () => {
    const save = rich();
    fit(save, shelf('roof'), item('roof', 'crown'));
    save.parts.bean!.push('engine:fusion');
    save.setups.bean!.engine = 'fusion';
    const back = migrate(JSON.parse(JSON.stringify(save))) as unknown as Save;
    expect(back.parts).toEqual(save.parts);
    // An engine that nobody knows drives like the usual one.
    expect(tunedCar(back).power).toBe(carSpec('bean').power);
    expect(tunedCar(back).style).toEqual({ roof: 'crown' });
  });
});

describe('the parts of a car as a word for other computers', () => {
  it('come back as they were', () => {
    for (const s of SHELVES)
      for (const i of itemsOf(s).slice(1)) {
        const setup = { [s.id]: i.id } as Setup;
        expect(readSetup(packSetup(setup))).toEqual(setup);
      }
    expect(packSetup({})).toBe('');
    expect(packSetup({ engine: 'usual' })).toBe('');
  });
  it('are nothing when they make no sense', () => {
    for (const text of ['', '9999999999', 'hello', '00000000000000000000']) expect(readSetup(text)).toEqual({});
  });
  it('fit into a message: no shelf has more than ten things', () => {
    for (const s of SHELVES) expect(itemsOf(s).length).toBeLessThanOrEqual(10);
    expect(SHELVES.length).toBeLessThanOrEqual(40);
  });
});

describe('the bars in the shop', () => {
  it('show something good and something bad for every part, in every car', () => {
    const wrong: string[] = [];
    for (const spec of CAR_SPECS)
      for (const g of TUNING)
        for (const p of g.parts.slice(1)) {
          const save = Object.assign(newSave(), { car: spec.id, setups: { [spec.id]: { [g.id]: p.id } } }),
            change = Object.entries(compare(tunedCar(save), spec))
              .filter(([k]) => k !== 'weight')
              .map(([, v]) => v);
          if (Math.max(...change) < 0.012 || Math.min(...change) > -0.012) wrong.push(`${spec.id} ${p.name}`);
        }
    expect(wrong).toEqual([]);
  });
  it('have sensible numbers', () => {
    for (const spec of CAR_SPECS) for (const v of Object.values(skillsOf(spec))) expect(v).toBeGreaterThan(0);
  });
});
