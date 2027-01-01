import { describe, expect, it } from 'vitest';
import { distanceText, metresText } from '../src/core/text';
import { emptyBindings } from '../src/input/bindings';
import { where } from '../src/ui/wheelSetup';

describe('a distance', () => {
  it('never leaves its unit alone on the next line', () => {
    expect([metresText(260), distanceText(999), distanceText(2240)]).toEqual([
      '260\u00a0m',
      '999\u00a0m',
      '2.2\u00a0km',
    ]);
  });
});

describe('the name of a button', () => {
  const wheel = { id: 'Wheel', n: 0 },
    stick = { id: 'Stick', n: 0 },
    button = (pad: object, index: number) => ({ ...pad, kind: 'button', index }) as never;
  it('is only its number with one device', () => {
    const b = { ...emptyBindings(), steer: { ...wheel, index: 0, left: -1, right: 1 } };
    b.actions.horn = button(wheel, 3);
    expect(where(b.actions.horn, b)).toBe('button 3');
    expect(where(b.steer, b)).toBe('slider 0');
    expect(where(undefined, b)).toBe('nothing');
  });
  it('says whose number it is when two devices count from 0', () => {
    const b = { ...emptyBindings(), steer: { ...wheel, index: 0, left: -1, right: 1 } };
    b.actions.shiftDown = button(wheel, 0);
    b.gears['1'] = button(stick, 0);
    expect(where(b.actions.shiftDown, b)).toBe('button 0 of the wheel');
    expect(where(b.gears['1'], b)).toBe('button 0 of the gear stick');
  });
  it('tells two devices of the same make apart', () => {
    const b = { ...emptyBindings(), steer: { ...wheel, index: 0, left: -1, right: 1 } };
    b.gears['1'] = button({ ...wheel, n: 1 }, 0);
    expect(where(b.gears['1'], b)).toBe('button 0 of the gear stick');
  });
});
