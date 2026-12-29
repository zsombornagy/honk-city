import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Action, emptyBindings, standardBindings } from '../src/input/bindings';
import { controllerButton, controllerHelp } from '../src/input/controller';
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

const press = (p: ReturnType<typeof pad>, index: number, value = 1) => {
  p.buttons[index] = { pressed: value > 0.1, value };
};
const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
  SONY = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';

describe('a game controller', () => {
  it('steers softly around the middle, and all the way at the end', () => {
    const steer = (x: number) => {
      pads = [pad(XBOX, [x, 0, 0, 0])];
      return new Input().poll(0.016).steer;
    };
    expect(steer(0.1)).toBe(0);
    expect(steer(0.5)).toBeGreaterThan(0.15);
    expect(steer(0.5)).toBeLessThan(0.35);
    expect(steer(1)).toBe(1);
    expect(steer(-1)).toBe(-1);
  });
  it('gives a little gas for a trigger that is pulled a little', () => {
    const p = pad(XBOX, [0, 0, 0, 0]);
    press(p, 7, 0.3);
    pads = [p];
    const { gas } = new Input().poll(0.016);
    expect(gas).toBeGreaterThan(0.2);
    expect(gas).toBeLessThan(0.35);
  });
  it('moves through a menu with the stick, one step for each push', () => {
    const input = new Input(),
      push = (y: number) => {
        pads = [pad(XBOX, [0, y, 0, 0])];
        input.poll(0.016);
        return [...input.menuKeys];
      };
    expect([push(0), push(0.9), push(0.9), push(0), push(-0.9)]).toEqual([[], ['next'], [], [], ['prev']]);
  });
  it('is called by the names on its buttons while it is in use', () => {
    const input = new Input(),
      p = pad(SONY, [0, 0, 0, 0]);
    pads = [p];
    input.poll(0.016);
    expect(input.controllerButton('fix')).toBeUndefined();
    expect(input.connectedController).toBe(SONY);
    press(p, 7);
    input.poll(0.016);
    expect(input.controllerButton('fix')).toBe('○');
    press(p, 7, 0);
    input.poll(0.016);
    expect(input.controllerButton('fix')).toBe('○');
    send('keydown', { code: 'KeyW', key: 'w', preventDefault() {} });
    input.poll(0.016);
    expect(input.controllerButton('fix')).toBeUndefined();
    expect(controllerButton(XBOX, 'fix')).toBe('B');
    expect(controllerButton('Pro Controller (Vendor: 057e Product: 2009)', 'fix')).toBe('A');
  });
  it('has a name for everything it can do', () => {
    for (const id of [XBOX, SONY, 'Pro Controller']) {
      expect(controllerHelp(id)).not.toContain('undefined');
      for (const action of Object.keys(standardBindings({ id, n: 0, standard: true, axes: [], buttons: [] }).actions))
        if (action !== 'lookBack') expect(controllerButton(id, action as Action)).toBeTruthy();
    }
  });
  it('shakes only when it is in use and the player likes it', () => {
    const shakes: unknown[] = [],
      p = {
        ...pad(XBOX, [1, 0, 0, 0]),
        vibrationActuator: { playEffect: async (...how: unknown[]) => shakes.push(how) },
      },
      input = new Input();
    pads = [p];
    input.rumble(1, 1, 0.2);
    input.poll(0.016);
    input.rumble(3, 0.5, 0.2);
    expect(shakes).toEqual([['dual-rumble', { duration: 200, strongMagnitude: 1, weakMagnitude: 0.5 }]]);
    input.shakes = false;
    input.rumble(1, 1, 0.2);
    expect(shakes.length).toBe(1);
  });
});

describe('a controller beside a wheel', () => {
  const WHEEL = 'Racing Wheel';
  const both = (mapping = '') => {
    const input = new Input(),
      wheel = pad(WHEEL, [0, 0, 0, 0], mapping),
      other = pad(XBOX, [0, 0, 0, 0]);
    input.bindings = { ...emptyBindings(), steer: { id: WHEEL, n: 0, index: 0, left: -1, right: 1 } };
    pads = [wheel, other];
    input.poll(0.016);
    return { input, wheel, other };
  };
  const click = (input: Input, p: ReturnType<typeof pad>) => {
    press(p, 0);
    input.poll(0.016);
    press(p, 0, 0);
    input.poll(0.016);
  };
  it('is not in use any more when the wheel turns', () => {
    const { input, wheel, other } = both();
    click(input, other);
    expect(input.controllerButton('fix')).toBe('B');
    wheel.axes[0] = 0.3;
    input.poll(0.016);
    expect(input.controllerButton('fix')).toBeUndefined();
    // A wheel that nobody holds may stand like this for hours.
    click(input, other);
    expect(input.controllerButton('fix')).toBe('B');
  });
  it('is not in use any more when somebody touches the screen', () => {
    const { input, other } = both();
    click(input, other);
    input.touch.gas = true;
    input.poll(0.016);
    expect(input.controllerButton('fix')).toBeUndefined();
  });
  it('does not take the little cross of the wheel away', () => {
    const { input, wheel } = both('standard');
    press(wheel, 13);
    input.poll(0.016);
    expect(input.menuKeys).toEqual(['next']);
    press(wheel, 13, 0);
    press(wheel, 1);
    input.poll(0.016);
    expect(input.menuKeys).toEqual(['back']);
  });
  it('does not take the wheel for a stick in the menus', () => {
    const { input, wheel } = both('standard');
    wheel.axes[0] = 0.9;
    input.poll(0.016);
    expect(input.menuKeys).toEqual([]);
  });
});

describe('looking around', () => {
  it('uses the right stick of a controller', () => {
    pads = [pad('Controller', [0, 0, 0.8, 0])];
    const input = new Input();
    input.poll(0.016);
    expect(input.look.turn).toBeCloseTo(0.8);
    pads = [pad('Controller', [0, 0, 0, -0.7])];
    input.poll(0.016);
    expect(input.look).toMatchObject({ turn: 0, lift: -0.7 });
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
