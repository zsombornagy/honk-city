import { describe, expect, it } from 'vitest';
import {
  ButtonDetector,
  type PadFrame,
  PedalDetector,
  readPedal,
  readSteer,
  readStick,
  SteerDetector,
} from '../src/input/bindings';

const wheel = (axes: number[], buttons: number[] = []): PadFrame => ({
  id: 'T248',
  n: 0,
  standard: false,
  axes,
  buttons,
});
const stick = (buttons: number[]): PadFrame => ({ id: 'Shifter', n: 0, standard: false, axes: [], buttons });

describe('learning the wheel', () => {
  it('finds the steering axis and its direction', () => {
    const d = new SteerDetector();
    expect(d.feed([wheel([0, 1])])).toBeUndefined();
    for (const v of [-0.02, -0.15, -0.3]) expect(d.feed([wheel([v, 1])])).toBeUndefined();
    expect(d.phase).toBe('right');
    const b = d.feed([wheel([0.4, 1])])!;
    expect(b).toMatchObject({ index: 0, left: -1, right: 1 });
    expect(readSteer([wheel([-1])], b)).toBe(-1);
    expect(readSteer([wheel([0.5])], b, 0.4)).toBe(1);
  });

  it.each([
    ['to the right', 0.5],
    ['to the left', -0.5],
    ['far to the right', 0.8],
  ])('works when it is turned %s at the start', (_, rest) => {
    for (const first of [rest, 0]) {
      const d = new SteerDetector();
      // Before it moves the browser may say 0, whatever is true.
      d.feed([wheel([first, 1])]);
      let found = d.feed([wheel([rest - 0.02, 1])]);
      const turn = (to: number, by: number) => {
        for (let v = rest; by < 0 ? v > to : v < to; v += by) found ??= d.feed([wheel([v, 1])]);
      };
      turn(rest - 0.35, -0.05);
      expect([found, d.phase]).toEqual([undefined, 'right']);
      turn(Math.min(1, rest + 0.5), 0.05);
      expect(found).toMatchObject({ index: 0, left: -1, right: 1 });
    }
  });

  it('is not fooled by a pedal reporting for the first time', () => {
    const d = new SteerDetector();
    d.feed([wheel([0, 0])]);
    d.feed([wheel([0, 0.99])]);
    expect(d.phase).toBe('left');
  });
});

describe('learning a pedal', () => {
  it('only accepts it after it is released', () => {
    const d = new PedalDetector();
    for (const v of [0, 0.98, 0.2, -1, -1]) expect(d.feed([wheel([0, v])])).toBeUndefined();
    const b = d.feed([wheel([0, 0.99])])!;
    expect(b).toMatchObject({ index: 1, rest: 1, full: -1 });
    expect(readPedal([wheel([0, 1])], b)).toBe(0);
    expect(readPedal([wheel([0, -1])], b)).toBe(1);
  });

  it('does not press the gas by itself before the first event', () => {
    const b = { id: 'T248', n: 0, kind: 'axis' as const, index: 1, rest: 1, full: -1 };
    expect(readPedal([wheel([0, 0])], b)).toBe(0);
  });

  it('skips axes that already have a job', () => {
    const d = new PedalDetector([{ id: 'T248', n: 0, index: 0 }]);
    for (const v of [-1, 1, -1]) expect(d.feed([wheel([v])])).toBeUndefined();
  });
});

describe('the gear stick', () => {
  it('ignores a gear that was already in when the question came', () => {
    const d = new ButtonDetector();
    expect(d.feed([stick([1, 0])])).toBeUndefined();
    expect(d.feed([stick([0, 0])])).toBeUndefined();
    expect(d.feed([stick([0, 1])])).toMatchObject({ id: 'Shifter', index: 1 });
  });

  it('reads gears from a second device, neutral between them', () => {
    const b = (index: number) => ({ id: 'Shifter', n: 0, kind: 'button' as const, index });
    const gears = { 1: b(0), 2: b(1), R: b(2) };
    expect(readStick([stick([0, 1, 0])], gears)).toBe(2);
    expect(readStick([stick([0, 0, 1])], gears)).toBe(-1);
    expect(readStick([stick([0, 0, 0])], gears)).toBe(0);
    expect(readStick([wheel([0])], gears)).toBeUndefined();
  });
});
