import { describe, expect, it } from 'vitest';
import {
  ButtonDetector,
  type PadFrame,
  PedalDetector,
  readButton,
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

/** Feeds the values of axis 1. A pedal that stays somewhere is a value many times. */
const feed = (d: PedalDetector, ...values: number[]) => {
  for (const v of values) {
    const hit = d.feed([wheel([0.1, v])]);
    if (hit) return hit;
  }
  return undefined;
};
const stay = (v: number, frames = 40): number[] => Array(frames).fill(v);
const steer = { id: 'T248', n: 0, index: 0 };

it('takes a control that was never set up properly for one that nobody touches', () => {
  const at = { id: wheel([0]).id, n: wheel([0]).n, index: 0 };
  expect(readPedal([wheel([0.5])], { ...at, kind: 'axis' } as never)).toBe(0);
  expect(readPedal([wheel([0.5])], { ...at, kind: 'axis', rest: 0.5, full: 0.5 })).toBe(0);
  expect(readSteer([wheel([0.5])], at as never)).toBe(0);
  expect(readSteer([wheel([0.5])], { ...at, left: 0.5, right: 0.5 })).toBe(0);
});

describe('learning a pedal', () => {
  it('only accepts it after it is released', () => {
    const d = new PedalDetector([steer]);
    expect(feed(d, 0, 0.98, 0.2, ...stay(-1))).toBeUndefined();
    const b = feed(d, 0.2, ...stay(0.99))!;
    expect(b).toMatchObject({ index: 1, rest: 0.99, full: -1 });
    expect(readPedal([wheel([0, 1])], b)).toBe(0);
    expect(readPedal([wheel([0, -1])], b)).toBe(1);
  });

  it.each([
    ['held half way at first', [0, 1, 0.9, 0.6, 0.3, ...stay(0.01), -0.5, ...stay(-1), 0]],
    ['held half way on the way back', [0, 0.9, 0, -1, -1, -0.6, ...stay(0.01), 0.5]],
    ['stamped on', [0, 0.4, -0.4, -1, -1, -0.6, 0.05, 0.6]],
    ['pumped and then held down', [0, 0.9, 0, -1, 0, 1, 0, ...stay(-1), 0, ...stay(1, 100), 0, -1, 0]],
    ['held half way twice', [1, 0.5, ...stay(0.01), 0.5, ...stay(0.6), ...stay(0.01), 0, -1, 0]],
  ])('is never learnt backwards when it is %s', (_, way) => {
    const b = feed(new PedalDetector([steer]), ...way, ...stay(1));
    expect(b).toMatchObject({ rest: 1, full: -1 });
  });

  it('learns a pedal that rests a little beside the middle', () => {
    const way = [0, -0.15, -0.15, -0.4, -0.7, -1, -0.7, -0.4, ...stay(-0.15)];
    expect(feed(new PedalDetector([steer]), ...way)).toMatchObject({ rest: -0.15, full: -1 });
  });

  it.each([0.2, -0.4, -0.8])('asks for the foot to be taken off when it is first seen at %s', (first) => {
    const d = new PedalDetector([steer]);
    expect(feed(d, 0, first, ...stay(-1), 0, ...stay(1, 20))).toBeUndefined();
    expect(d.unsure).toBe(true);
    // Pressed again at once, and then the words are followed.
    expect(feed(d, 0, ...stay(-1), 0, ...stay(1, 100))).toBeUndefined();
    expect(d.unsure).toBe(false);
    expect(feed(d, 0, ...stay(-1), 0, ...stay(1))).toMatchObject({ rest: 1, full: -1 });
  });

  it('accepts one that trembles', () => {
    const shake = (v: number) => stay(v, 60).map((x, i) => x + 0.05 * Math.sin(i * 2.3));
    const b = feed(new PedalDetector([steer]), ...shake(0.9), 0, ...shake(-0.9), 0, ...shake(0.9))!;
    expect(b.rest).toBeCloseTo(0.93, 1);
    expect(b.full).toBeCloseTo(-0.93, 1);
  });

  it('takes the time and not the number of frames', () => {
    const d = new PedalDetector();
    const at = (v: number) => d.feed([wheel([v])], 1 / 240);
    for (const v of [1, 0, -1, 0, ...stay(1)]) expect(at(v)).toBeUndefined();
    for (const v of stay(1, 19)) at(v);
    expect([...stay(1)].map(at).find(Boolean)).toMatchObject({ rest: 1, full: -1 });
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

describe('gas and brake on one axis', () => {
  const learn = (rest: number) => {
    const gas = feed(new PedalDetector([steer]), rest, rest, -0.3, -0.7, -1, -1, -0.6, -0.2, ...stay(rest))!;
    const brake = feed(new PedalDetector([steer, gas]), -0.05, rest, rest, 0.3, 0.8, 1, 1, 0.5, rest)!;
    return { gas, brake };
  };

  it.each([0, -0.004])('learns both when it rests at %s', (rest) => {
    const { gas, brake } = learn(rest);
    expect(gas).toMatchObject({ index: 1, full: -1 });
    expect(brake).toMatchObject({ index: 1, full: 1 });
    const at = (v: number) => [gas, brake].map((b) => readPedal([wheel([0, v])], b));
    expect(at(rest)).toEqual([0, 0]);
    expect(at(-1)).toEqual([1, 0]);
    expect(at(1)).toEqual([0, 1]);
  });

  it('does not take the gas for the brake, and leaves nothing for the clutch', () => {
    const { gas, brake } = learn(0);
    expect(feed(new PedalDetector([steer, gas]), 0, -0.5, -1, -0.5, 0)).toBeUndefined();
    expect(feed(new PedalDetector([steer, gas, brake]), 0, -1, 0, 1, 0)).toBeUndefined();
  });

  it('accepts a stiff brake that is not pressed all the way', () => {
    const { gas } = learn(0);
    expect(feed(new PedalDetector([steer, gas]), 0, 0.3, 0.6, 0.3, 0)).toMatchObject({ rest: 0, full: 0.6 });
  });

  it('forgets both pedals pressed one after the other, and learns the next press', () => {
    const way = [0, 0.05, 0.9, 0, -0.9, ...stay(0), -0.5, -1, -0.5, ...stay(0)];
    expect(feed(new PedalDetector([steer]), ...way)).toMatchObject({ rest: 0, full: -1 });
  });

  it('knows where it rests when a foot stays on the gas lightly', () => {
    const gas = feed(new PedalDetector([steer]), 0, -0.02, -0.5, -1, -0.5, ...stay(-0.09))!;
    expect(gas.rest).toBeCloseTo(0, 1);
    const brake = feed(new PedalDetector([steer, gas]), 0, 0.6, 0.3, 0)!;
    expect(brake).toMatchObject({ full: 0.6 });
    expect(readPedal([wheel([0, 0])], brake)).toBe(0);
  });

  it('asks for the foot after a very quick first press', () => {
    const d = new PedalDetector([steer]);
    expect(feed(d, 0, -0.8, -1, -1, -0.4, ...stay(0, 20))).toBeUndefined();
    expect(d.unsure).toBe(true);
    expect(feed(d, ...stay(0, 100), -0.5, -1, -0.5, ...stay(0))).toMatchObject({ rest: 0, full: -1 });
  });
});

describe('the little cross on a wheel', () => {
  const LEFT = 5 / 7,
    UP = -1,
    REST = 23 / 7;
  const at = (v: number, buttons: number[] = [0, 0]) => [wheel([0.2, v], buttons)];

  it('is learnt when a direction is let go, also when it never said anything before', () => {
    for (const before of [0, REST]) {
      const d = new ButtonDetector();
      expect(d.feed(at(before))).toBeUndefined();
      expect(d.feed(at(LEFT))).toBeUndefined();
      const b = d.feed(at(REST))!;
      expect(b).toMatchObject({ kind: 'hat', index: 1, value: LEFT });
      expect(readButton(at(LEFT), b)).toBe(true);
      expect([UP, REST, 0].map((v) => readButton(at(v), b))).toEqual([false, false, false]);
    }
  });
  it('counts the corners on both sides, also where the numbers jump from 1 to -1', () => {
    const steps = Array.from({ length: 8 }, (_, i) => -1 + (i * 2) / 7);
    steps.forEach((value, i) => {
      const b = { id: wheel([0]).id, n: 0, kind: 'hat' as const, index: 1, value };
      const on = [...steps, REST, 9 / 7].flatMap((v, j) => (readButton(at(v), b) ? [j] : []));
      expect(on).toEqual([(i + 7) % 8, i, (i + 1) % 8].sort());
    });
  });
  it('does not answer the next question with a direction that is still held', () => {
    const d = new ButtonDetector();
    expect([LEFT, LEFT, REST, REST].map((v) => d.feed(at(v))).find(Boolean)).toBeUndefined();
    d.feed(at(UP));
    expect(d.feed(at(REST))).toMatchObject({ value: UP });
  });
  it('is not mixed up with wheels and pedals', () => {
    const d = new ButtonDetector();
    expect([0, 0.3, 1, -1, 0.5, 1].map((v) => d.feed(at(v))).find(Boolean)).toBeUndefined();
    expect(d.feed(at(1, [0, 1]))).toMatchObject({ kind: 'button', index: 1 });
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
    // Names that no stick has, from a damaged save
    expect(readStick([stick([1, 1, 0])], { '1.5': b(0), first: b(0), 2: b(1) })).toBe(2);
    expect(readStick([stick([1, 0, 0])], { '1.5': b(0), first: b(0), 2: b(1) })).toBe(0);
  });
});
