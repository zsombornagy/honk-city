import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyBindings } from '../src/input/bindings';
import { Input } from '../src/input/input';

/** A pretended page: only what `Input` asks a browser for. */
const listeners = new Map<string, ((e: unknown) => void)[]>();
const send = (type: string, e: object) => {
  for (const f of listeners.get(type) ?? []) f(e);
};
class Canvas {}
let pads: object[] = [];

beforeEach(() => {
  listeners.clear();
  pads = [];
  vi.stubGlobal('addEventListener', (type: string, f: (e: unknown) => void) =>
    listeners.set(type, [...(listeners.get(type) ?? []), f]),
  );
  vi.stubGlobal('navigator', { getGamepads: () => pads });
  vi.stubGlobal('HTMLCanvasElement', Canvas);
});
afterEach(() => vi.unstubAllGlobals());

const pad = (id: string, axes: number[], mapping = 'standard') => ({
  id,
  axes,
  mapping,
  connected: true,
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
});

describe('looking around', () => {
  it('uses the right stick of a controller', () => {
    pads = [pad('Controller', [0, 0, 0.8, 0])];
    const input = new Input();
    input.poll(0.016);
    expect(input.look.turn).toBeCloseTo(0.8);
  });
  it('leaves the pedals of a wheel alone that calls itself a controller', () => {
    pads = [pad('Wheel', [0, -1, -1, 0])];
    const input = new Input();
    input.bindings = { ...emptyBindings(), steer: { id: 'Wheel', n: 0, index: 0, left: -1, right: 1 } };
    input.poll(0.016);
    expect(input.look.turn).toBe(0);
  });
  it('leaves pedals alone that have a cable of their own', () => {
    pads = [pad('Wheel', [0], ''), pad('Pedals', [0, 0, 1, 0])];
    const input = new Input();
    input.bindings = {
      ...emptyBindings(),
      steer: { id: 'Wheel', n: 0, index: 0, left: -1, right: 1 },
      clutch: { id: 'Pedals', n: 0, kind: 'axis', index: 2, rest: 1, full: -1 },
    };
    input.poll(0.016);
    expect(input.look.turn).toBe(0);
  });
  it('follows the finger that began, whatever the others do', () => {
    const input = new Input(),
      world = new Canvas();
    const touch = (type: string, pointerId: number, x: number, target: object = {}) =>
      send(type, { pointerId, clientX: x, clientY: 0, movementX: 5, movementY: 0, button: 0, target });
    touch('pointerdown', 1, 0);
    touch('pointerdown', 2, 100, world);
    touch('pointermove', 1, 50);
    input.poll(0.016);
    expect(input.look).toMatchObject({ held: true, x: 0 });
    touch('pointerup', 1, 50);
    touch('pointermove', 2, 130);
    input.poll(0.016);
    expect(input.look).toMatchObject({ held: true, x: 30 });
    touch('pointerup', 2, 130);
    input.poll(0.016);
    expect(input.look).toMatchObject({ held: false, x: 0 });
  });
});
