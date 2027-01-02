import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Bindings, readStick } from '../src/input/bindings';
import { RELEASES, releasesSince } from '../src/rules/releases';
import { load, migrate, newSave, progressOn, SAVE_VERSION, store } from '../src/rules/save';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { Gearbox } from '../src/vehicles/gearbox';

/** A browser that keeps one text. */
const browserWith = (text: string | null) => {
  let kept = text;
  vi.stubGlobal('localStorage', {
    getItem: () => kept,
    setItem: (_: string, value: string) => {
      kept = value;
    },
  });
};
afterEach(() => vi.unstubAllGlobals());

describe('saves', () => {
  it('has a step from every old version to the newest', () => {
    for (let version = 0; version <= SAVE_VERSION; version++)
      expect(migrate({ version, money: 5 })).toMatchObject({ version: SAVE_VERSION, money: 5 });
  });
  it('brings saves from before there were versions up to date', () => {
    browserWith('{"money":12,"stats":{"pizzas":3}}');
    const save = load();
    expect(save).toMatchObject({ version: SAVE_VERSION, money: 12, car: 'bean' });
    expect(save.stats).toEqual({ ...newSave().stats, pizzas: 3 });
  });
  it.each([1.5, -1, 'two', null, 1e300])('keeps the progress although the version is %j', (version) => {
    browserWith(JSON.stringify({ version, money: 321, stars: [1, 4], cars: ['bean', 'rocket'], volume: 0.3 }));
    expect(load()).toMatchObject({ money: 321, stars: [1, 4], cars: ['bean', 'rocket'], volume: 0.3 });
  });
  it('forgets only the control of a wheel that cannot work, and keeps the others', () => {
    const at = { id: 'Wheel', n: 0, index: 0 },
      button = { ...at, kind: 'button', index: 4 },
      good = { gas: { ...at, kind: 'axis', rest: 1, full: -1 }, gears: { '1': button }, actions: { horn: button } };
    const after = (more: object) => {
      browserWith(JSON.stringify({ ...newSave(), money: 7, bindings: { ...good, ...more } }));
      const save = load();
      expect(save.money).toBe(7);
      return save.bindings;
    };
    for (const steer of [
      at,
      { ...at, left: -1 },
      { ...at, left: 1, right: 1 },
      { ...at, index: 0.5, left: -1, right: 1 },
    ])
      expect(after({ steer })).toEqual(good);
    for (const brake of [
      { ...at, kind: 'axis' },
      { ...at, kind: 'axis', rest: 1, full: 1 },
      at,
      { ...button, index: -1 },
    ])
      expect(after({ brake })).toEqual(good);
    expect(after({ actions: { horn: button, map: { ...at, kind: 'hat' } } })).toEqual(good);
    // Gears that no stick has. One of them, pressed, once gave a car without a speed.
    const odd = { ...good, gears: { '1.5': button, first: button, '-3': button } };
    expect(after({ gears: { ...good.gears, ...odd.gears } })).toEqual(good);
    const pads = [{ id: 'Wheel', n: 0, standard: false, axes: [], buttons: [0, 0, 0, 0, 1] }];
    for (const gears of [after(odd)!.gears, odd.gears as Bindings['gears']]) {
      const box = new Gearbox();
      box.mode = 'stick';
      const pedals = { gas: 1, brake: 0, clutch: 0, shiftUp: false, shiftDown: false, stick: readStick(pads, gears) };
      expect(Number.isFinite(box.step(CAR_SPECS[0], 5, pedals, 0.02).accel)).toBe(true);
      expect(Number.isFinite(box.rev)).toBe(true);
    }
    const whole = {
      steer: { ...at, left: -1, right: 1 },
      brake: button,
      actions: { map: { ...at, kind: 'hat', value: -1 } },
    };
    expect(after(whole)).toEqual({ ...good, ...whole });
  });
  it('leaves a save from a newer game alone', () => {
    const newer = { version: SAVE_VERSION + 3, money: 9, somethingNew: true };
    expect(migrate(newer)).toEqual(newer);
  });
  it.each([null, '', 'not json', 'null'])('starts a new game with %j', (text) => {
    browserWith(text);
    expect(load()).toEqual(newSave());
  });
  it('keeps the progress of each map apart', () => {
    const save = { ...newSave(), stars: [1, 2] };
    progressOn(save, 'nowhere').stars.push(7);
    expect(progressOn(save, 'honkCity').stars).toEqual([1, 2]);
    expect(progressOn(save, 'somewhere').stars).toEqual([]);
    browserWith(JSON.stringify(save));
    expect(progressOn(load(), 'nowhere').stars).toEqual([7]);
  });
  it('mends the progress of a map without losing the others', () => {
    const good = { stars: [3], medals: { near: 2 }, times: { near: 61 }, points: { slide: 900 }, found: ['church'] };
    browserWith(
      JSON.stringify({ ...newSave(), elsewhere: { good, half: { stars: 'many', found: ['pond'] }, bad: 5 } }),
    );
    const { elsewhere } = load();
    expect(elsewhere).toEqual({ good, half: { stars: [], medals: {}, times: {}, points: {}, found: ['pond'] } });
  });
  it('shows the news to old players, not to new ones', () => {
    browserWith(null);
    expect(releasesSince(load().seenVersion)).toEqual([]);
    browserWith('{"version":1,"money":12}');
    expect(releasesSince(load().seenVersion)).toEqual([RELEASES[0]]);
  });
  it('gives back what was stored', () => {
    browserWith(null);
    const save = { ...newSave(), money: 77, stars: [2, 5] };
    store(save);
    expect(load()).toEqual(save);
  });
  it('keeps what is good when a save is damaged, and a copy of it', () => {
    const texts = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => texts.get(key) ?? null,
      setItem: (key: string, value: string) => texts.set(key, value),
    });
    const damaged = JSON.stringify({
      version: 2,
      money: 40,
      stars: null,
      cars: ['pickup', 5],
      car: 'bean',
      stats: { pizzas: 3, taxi: 'many' },
      medals: { block: 2, tour: 'gold' },
      hour: -3,
      volume: 'loud',
      view: 'above',
      goals: ['pizza1', 7],
      bindings: { steer: { id: 'Wheel', n: 0, index: 0, left: -1, right: null }, gears: 5 },
    });
    texts.set('honk-city', damaged);
    const fresh = newSave();
    expect(load()).toEqual({
      ...fresh,
      money: 40,
      cars: ['pickup'],
      car: 'pickup',
      stats: { ...fresh.stats, pizzas: 3 },
      medals: { block: 2 },
      goals: ['pizza1'],
      bindings: { gears: {}, actions: {} },
    });
    expect(texts.get('honk-city-damaged')).toBe(damaged);
  });
  const wheel = {
    gears: { '1': { kind: 'button', id: 'Stick', n: 0, index: 1 } },
    actions: { horn: { kind: 'button', id: 'Wheel', n: 0, index: 4 } },
    steer: { id: 'Wheel', n: 0, index: 0, left: -1, right: 1 },
    gas: { kind: 'axis', id: 'Wheel', n: 0, index: 2, rest: 1, full: -1 },
  };
  it.each([
    '{"version":1,"money":12,"stats":{"pizzas":3}}',
    JSON.stringify({
      ...newSave(),
      colors: { bean: 255 },
      medals: { block: 1 },
      times: { block: 41.5 },
      bindings: wheel,
    }),
  ])('makes no copy of a good save, also of an old one', (good) => {
    const texts = new Map([['honk-city', good]]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => texts.get(key) ?? null,
      setItem: (key: string, value: string) => texts.set(key, value),
    });
    expect(load()).toMatchObject(JSON.parse(good).bindings ? { bindings: wheel } : { money: 12 });
    expect([...texts.keys()]).toEqual(['honk-city']);
  });
  it('plays with a save from a newer game and keeps what it does not know', () => {
    browserWith(JSON.stringify({ ...newSave(), version: SAVE_VERSION + 1, money: 9, boats: ['duck'] }));
    const save = load();
    save.money += 5;
    store(save);
    expect(load()).toMatchObject({ version: SAVE_VERSION + 1, money: 14, boats: ['duck'] });
  });
  it('also keeps what a newer game knows about another map', () => {
    const there = { stars: [3], medals: {}, times: {}, points: {}, found: [], boats: { duck: 2 } };
    browserWith(JSON.stringify({ ...newSave(), version: SAVE_VERSION + 1, elsewhere: { nowhere: there } }));
    const save = load();
    save.money += 5;
    store(save);
    expect(load().elsewhere.nowhere).toEqual(there);
  });
  it('does not throw away what was bought in a newer game', () => {
    const newer = { ...newSave(), cars: ['spaceship', 'pickup'], car: 'spaceship', horns: ['whale'], horn: 'whale' };
    browserWith(JSON.stringify(newer));
    const save = load();
    expect(save).toMatchObject({ car: 'pickup', horn: 'beep' });
    store(save);
    expect(load()).toMatchObject({ cars: ['spaceship', 'pickup'], horns: ['beep', 'whale'] });
  });
  it('keeps the keys that were chosen, but none that would take away the way out', () => {
    browserWith(
      JSON.stringify({
        ...newSave(),
        keys: { horn: 'KeyX', map: 'Escape', fix: 7 },
        buttons: { horn: 1, map: 7, fix: 1.5, camera: -1 },
      }),
    );
    expect(load()).toMatchObject({ keys: { horn: 'KeyX' }, buttons: { horn: 1 } });
    expect(Object.keys({ ...load().keys, ...load().buttons })).toEqual(['horn']);
  });
  it('plays on when the browser does not let it save', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('no space');
      },
    });
    expect(store(newSave())).toBe(false);
  });
});
