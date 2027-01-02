import { afterEach, describe, expect, it, vi } from 'vitest';
import { backupName, merged, pack, unpack } from '../src/rules/backup';
import { exchange, load, newSave, type Save, store } from '../src/rules/save';

const played = (): Save => ({
  ...newSave(),
  money: 1234,
  cars: ['bean', 'needle', 'hotrod'],
  car: 'needle',
  colors: { needle: 0xff8800 },
  stars: [1, 5, 9],
  goals: ['pizza1', 'miss1'],
  surprises: ['gem'],
  letters: 2,
  elsewhere: { 'Łódź-1': { stars: [3], medals: { tour: 2 }, times: { tour: 61.5 }, points: {}, found: ['mill'] } },
  bindings: {
    steer: { id: 'Wheel', n: 0, index: 0, left: -1, right: 1 },
    gears: { '1': { kind: 'button', id: 'Stick', n: 0, index: 2 } },
    actions: {},
  },
});
const day = new Date(2027, 0, 5, 23, 59);
const open = (text: string) => {
  const found = unpack(text);
  if ('trouble' in found) throw new Error(found.trouble);
  return found;
};
const trouble = (text: string) => (unpack(text) as { trouble?: string }).trouble;

describe('a file with the progress', () => {
  it('gives back everything, also letters from other languages', () => {
    const back = open(pack(played(), day));
    expect(back.save).toEqual(played());
    expect(back.when).toBe('2027-01-05 23:59');
  });
  it('has the day and the time in its name: the one of the evening is not the one of the morning', () => {
    expect(backupName(day)).toBe('honk-city-2027-01-05-23-59.json');
  });
  it('does not show the coins to everybody who opens it', () => {
    const text = pack(played(), day);
    expect(text).not.toContain('1234');
    expect(text).not.toContain('money');
    expect(text).toContain('Honk City');
  });
  it('is refused when somebody has changed a letter, and says so', () => {
    const file = JSON.parse(pack(played(), day)),
      at = 40,
      other = file.progress[at] === 'A' ? 'B' : 'A';
    file.progress = file.progress.slice(0, at) + other + file.progress.slice(at + 1);
    expect(trouble(JSON.stringify(file))).toMatch(/changed/);
  });
  it('is not mixed up with another file', () => {
    for (const text of ['', 'hello', '[]', 'null', '{"roads":[]}', '{"game":"Honk City"}'])
      expect(trouble(text), text).toMatch(/not a file/);
  });
  it('from a newer game waits until this one is newer as well', () => {
    expect(trouble(pack({ ...played(), version: 99 }, day))).toMatch(/newer/);
  });
  it('from an older game is brought up to date', () => {
    const { nearMisses: _, ...stats } = played().stats;
    const back = open(pack({ ...played(), stats, seenVersion: undefined, version: 1 } as unknown as Save, day)).save;
    expect(back.stats.nearMisses).toBe(0);
    expect(back.money).toBe(1234);
  });
  it('does not take away a wheel that was set up on this computer', () => {
    const here = played(),
      other = structuredClone(here.bindings)!;
    other.steer!.id = 'Another wheel';
    expect(merged({ ...newSave(), money: 7, bindings: other }, here)).toMatchObject({
      money: 7,
      bindings: here.bindings,
    });
    // On a computer with a new system there is none yet.
    expect(merged(here, newSave()).bindings).toEqual(here.bindings);
  });
  it('does not bring the picture of a fast computer to a slow one', () => {
    const here: Save = { ...newSave(), picture: 'fast', pictureStep: 4 };
    expect(merged({ ...newSave(), money: 7, picture: 'beautiful' }, here)).toMatchObject({
      money: 7,
      picture: 'fast',
      pictureStep: 4,
    });
  });
});

describe('progress that is replaced', () => {
  const kept = new Map<string, string>();
  afterEach(() => {
    kept.clear();
    fullFor = '';
    vi.unstubAllGlobals();
  });
  /** There is no room for this one. */
  let fullFor = '';
  /** `room` is how many things fit into this browser. */
  const browser = (room = 100) => {
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      removeItem: (key: string) => kept.delete(key),
      setItem(key: string, value: string) {
        if (key === fullFor || (!kept.has(key) && kept.size >= room)) throw new Error('full');
        kept.set(key, value);
      },
    };
    vi.stubGlobal(
      'localStorage',
      new Proxy(storage, {
        ownKeys: () => [...kept.keys()],
        getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
      }),
    );
  };
  const coins = () => [...kept].filter(([key]) => key.includes('before')).map(([, text]) => JSON.parse(text).money);
  it('can still be found after a wrong file and a second one', () => {
    browser();
    store({ ...newSave(), money: 5000 });
    exchange({ ...newSave(), money: 1 }, 1000);
    exchange({ ...newSave(), money: 4000 }, 2000);
    expect(load().money).toBe(4000);
    expect(coins()).toEqual([5000, 1]);
  });
  it('does not fill the browser', () => {
    browser();
    for (let i = 0; i < 9; i++) exchange({ ...newSave(), money: i }, i + 1);
    expect(coins()).toEqual([3, 4, 5, 6, 7]);
  });
  it('loses no older copy when there is room for a copy but not for the progress itself', () => {
    browser();
    for (let i = 0; i < 6; i++) exchange({ ...newSave(), money: i }, i + 1);
    const before = new Map(kept);
    fullFor = 'honk-city';
    expect(exchange({ ...newSave(), money: 99 }, 1000)).toBe(false);
    expect(kept).toEqual(before);
  });
  it('stays as it is when there is no room for a copy', () => {
    browser(1);
    store({ ...newSave(), money: 5000 });
    expect(exchange({ ...newSave(), money: 1 }, 1000)).toBe(false);
    expect(load().money).toBe(5000);
  });
});
