import { afterEach, describe, expect, it, vi } from 'vitest';
import { RELEASES, releasesSince } from '../src/rules/releases';
import { load, migrate, newSave, SAVE_VERSION, store } from '../src/rules/save';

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
  it('leaves a save from a newer game alone', () => {
    const newer = { version: SAVE_VERSION + 3, money: 9, somethingNew: true };
    expect(migrate(newer)).toEqual(newer);
  });
  it.each([null, '', 'not json', 'null'])('starts a new game with %j', (text) => {
    browserWith(text);
    expect(load()).toEqual(newSave());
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
  it('plays on when the browser does not let it save', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('no space');
      },
    });
    expect(() => store(newSave())).not.toThrow();
  });
});
