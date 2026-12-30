import { describe, expect, it } from 'vitest';
import { Leash } from '../src/game/leash';

const DT = 1 / 60;
const free = () => false;
/** A wall so many metres behind the car. */
const wall = (metres: number) => (k: number) => k > metres;

/** Runs for some seconds and returns every distance. */
function run(leash: Leash, seconds: number, blocked: (k: number) => boolean) {
  const all: number[] = [];
  for (let t = 0; t < seconds; t += DT) all.push(leash.update(8, blocked, DT));
  return all;
}
const biggestStep = (all: number[]) => Math.max(...all.slice(1).map((v, i) => Math.abs(v - all[i])));

describe('the camera behind the car', () => {
  it('begins at the right distance at once', () => {
    expect(new Leash().update(8, free, DT)).toBeCloseTo(8, 1);
    expect(new Leash().update(8, wall(5), DT)).toBeCloseTo(5, 1);
  });
  it('comes closer quickly when a house is in the way, but never in a jump', () => {
    const leash = new Leash(),
      all = [...run(leash, 0.1, free), ...run(leash, 0.6, wall(4))];
    expect(all.at(-1)).toBeCloseTo(4, 1);
    expect(biggestStep(all)).toBeLessThan(0.4);
  });
  it('waits before it goes back, so it does not swing between two houses', () => {
    const leash = new Leash();
    run(leash, 1, wall(4));
    expect(run(leash, 0.35, free).at(-1)).toBeCloseTo(4, 1);
    const back = run(leash, 4, free);
    expect(back.at(-1)).toBeCloseTo(8, 1);
    expect(biggestStep(back)).toBeLessThan(0.12);
  });
  it('stands still beside a row of thin things', () => {
    const leash = new Leash();
    run(leash, 1, wall(4));
    const all: number[] = [];
    for (let k = 0; k < 20; k++) all.push(...run(leash, 0.15, free), ...run(leash, 0.05, wall(4)));
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(0.3);
  });
  it('follows a wall to the centimetre, not in steps', () => {
    for (const metres of [3.3, 4.71, 6.05]) expect(new Leash().update(8, wall(metres), DT)).toBeCloseTo(metres, 1);
  });
  it('never comes into the car', () => {
    expect(new Leash().update(8, () => true, DT)).toBe(3);
  });
});
