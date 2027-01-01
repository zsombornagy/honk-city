import { describe, expect, it } from 'vitest';
import { backupName, merged, pack, unpack } from '../src/rules/backup';
import { newSave, type Save } from '../src/rules/save';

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
  elsewhere: { 'Łódź-1': { stars: [3], medals: { tour: 2 }, times: { tour: 61.5 }, found: ['mill'] } },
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
    expect(back.day).toBe('2027-01-05');
  });
  it('has the day in its name', () => {
    expect(backupName(day)).toBe('honk-city-2027-01-05.json');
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
      file = { ...newSave(), money: 7 };
    expect(merged(file, here)).toMatchObject({ money: 7, bindings: here.bindings });
    expect(merged(here, newSave()).bindings).toEqual(here.bindings);
  });
});
