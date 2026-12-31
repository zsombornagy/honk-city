import { describe, expect, it } from 'vitest';
import { otherRow } from '../src/ui/rows';

const box = (left: number, top: number, wide = 100, high = 40) => ({
  left,
  top,
  right: left + wide,
  bottom: top + high,
});
/** A wide button, two rows of three, and two links that are a little higher than each other. */
const menu = [
  box(0, 0, 340),
  box(0, 50),
  box(120, 50),
  box(240, 50),
  box(0, 100),
  box(120, 100),
  box(0, 150, 60, 20),
  box(70, 153, 60, 20),
];
const middle = ({ left, right }: { left: number; right: number }) => (left + right) / 2;
const go = (from: number, way: 1 | -1, column = middle(menu[from])) => otherRow(menu, from, way, column);

describe('up and down in a menu', () => {
  it('go to the button above and below, not to the one beside', () => {
    expect([go(1, 1), go(2, 1), go(4, -1), go(5, -1)]).toEqual([4, 5, 1, 2]);
  });
  it('go to the nearest one when there is none right below', () => {
    expect([go(3, 1), go(5, 1)]).toEqual([5, 7]);
  });
  it('keep to the column on the way through a wide button', () => {
    expect(go(0, 1, middle(menu[3]))).toBe(3);
    expect(go(0, 1, middle(menu[1]))).toBe(1);
  });
  it('go on at the other end', () => {
    expect([go(0, -1, 0), go(6, 1), go(7, 1)]).toEqual([6, 0, 0]);
  });
  it('stay where they are when there is only one row', () => {
    expect(otherRow([box(0, 0), box(120, 0)], 1, 1, 170)).toBe(1);
  });
});
