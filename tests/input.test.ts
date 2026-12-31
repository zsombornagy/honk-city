import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Action, emptyBindings } from '../src/input/bindings';
import { controllerButton, controllerHelp, standardBindings } from '../src/input/controller';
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
    expect([push(0), push(0.9), push(0.9), push(0), push(-0.9)]).toEqual([[], ['down'], [], [], ['up']]);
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
  it('moves once for a press on a cross that is made of buttons and was chosen for menus', () => {
    const { input, wheel: p } = both('standard'),
      on = (index: number) => ({ id: WHEEL, n: 0, kind: 'button', index }) as const,
      keys = (index: number) => {
        press(p, index);
        input.poll(0.016);
        const seen = [...input.menuKeys];
        press(p, index, 0);
        input.poll(0.016);
        return seen;
      };
    input.bindings = { ...input.bindings!, actions: { menuUp: on(12), menuDown: on(13) } };
    expect([keys(12), keys(13), keys(14)]).toEqual([['prev'], ['next'], ['left']]);
  });
  it('does not take the little cross of the wheel away', () => {
    const { input, wheel } = both('standard');
    press(wheel, 13);
    input.poll(0.016);
    expect(input.menuKeys).toEqual(['down']);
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

describe('a wheel in the menus', () => {
  const WHEEL = 'Racing Wheel',
    REST = 23 / 7,
    UP = -1,
    RIGHT = -3 / 7,
    DOWN = 1 / 7,
    LEFT = 5 / 7;
  const wheel = () => {
    const input = new Input(),
      p = pad(WHEEL, [0, 0, REST], ''),
      keys = (dt = 0.016) => {
        pads = [p];
        input.poll(dt);
        return [...input.menuKeys];
      };
    keys();
    return { input, p, keys };
  };
  it('has a little cross that works without any setup', () => {
    const { p, keys } = wheel(),
      push = (v: number) => {
        p.axes[2] = v;
        const seen = keys();
        p.axes[2] = REST;
        keys();
        return seen;
      };
    expect([UP, RIGHT, DOWN, LEFT].map(push)).toEqual([['up'], ['right'], ['down'], ['left']]);
    // A corner is no direction.
    expect(push(-5 / 7)).toEqual([]);
  });
  it('does not take a pedal for a cross', () => {
    const { p, keys } = wheel();
    p.axes[1] = -1;
    expect(keys()).toEqual([]);
  });
  it('moves on while the cross is held, but never chooses twice', () => {
    const { input, p, keys } = wheel();
    const held = () => Array.from({ length: 60 }, () => keys(1 / 60).length).reduce((a, b) => a + b, 0);
    p.axes[2] = DOWN;
    const steps = held();
    expect(steps).toBeGreaterThan(3);
    expect(steps).toBeLessThan(9);
    p.axes[2] = REST;
    input.bindings = { ...emptyBindings(), actions: { horn: { id: WHEEL, n: 0, kind: 'button', index: 3 } } };
    press(p, 3);
    expect(held()).toBe(1);
  });
  it('counts a direction once, also when it has two meanings', () => {
    const { input, p, keys } = wheel();
    input.bindings = {
      ...emptyBindings(),
      actions: { lookLeft: { id: WHEEL, n: 0, kind: 'hat', index: 2, value: LEFT } },
    };
    p.axes[2] = LEFT;
    expect(keys()).toEqual(['left']);
  });
  it('does not run off when a menu opens in the middle of a bend', () => {
    const { input, p, keys } = wheel();
    p.axes[2] = RIGHT;
    for (let i = 0; i < 60; i++) {
      keys(1 / 60);
      input.forgetMenuKeys();
    }
    // Now the menu is open.
    const seen = Array.from({ length: 120 }, () => keys(1 / 60)).flat();
    expect(seen).toEqual([]);
    p.axes[2] = REST;
    keys();
    p.axes[2] = RIGHT;
    expect(keys()).toEqual(['right']);
  });
  it('means only one thing with a button that was chosen for menus', () => {
    const { input, p, keys } = wheel(),
      on = (index: number) => ({ id: WHEEL, n: 0, kind: 'button', index }) as const,
      up = { id: WHEEL, n: 0, kind: 'hat', index: 2, value: UP } as const;
    input.bindings = {
      ...emptyBindings(),
      actions: { shiftUp: on(4), menuUp: on(4), menu: on(5), menuOk: on(5), menuDown: up },
    };
    press(p, 4);
    expect(keys()).toEqual(['prev']);
    press(p, 4, 0);
    press(p, 5);
    expect(keys()).toEqual(['ok']);
    press(p, 5, 0);
    p.axes[2] = UP;
    expect(keys()).toEqual(['next']);
  });
  it('can have buttons that do something else while driving', () => {
    const { input, p, keys } = wheel(),
      button = { id: WHEEL, n: 0, kind: 'button', index: 5 } as const;
    input.bindings = { ...emptyBindings(), actions: { camera: button, menuDown: button } };
    press(p, 5);
    expect(keys()).toEqual(['next']);
    expect(input.pressed.has('camera')).toBe(true);
  });
});

describe('gears without a gear stick', () => {
  it('change by themselves as long as there are only fingers on a screen', () => {
    const input = new Input();
    input.byTouch = input.fingers = true;
    input.poll(0.016);
    expect(input.fingers).toBe(true);
    send('keydown', { code: 'KeyE', key: 'e', preventDefault() {} });
    input.poll(0.016);
    expect(input.fingers).toBe(false);
    input.touch.gas = true;
    input.poll(0.016);
    expect(input.fingers).toBe(true);
    input.touch.gas = false;
    pads = [pad(XBOX, [1, 0, 0, 0])];
    input.poll(0.016);
    expect(input.fingers).toBe(false);
  });
});

describe('keys and buttons that the player has changed', () => {
  const type = (code: string) => send('keydown', { code, key: code, preventDefault() {} });
  it('does what was chosen, and nothing else', () => {
    const input = new Input();
    input.keyChoices = { horn: 'KeyC', camera: 'KeyH', gas: 'KeyI' };
    type('KeyC');
    type('KeyI');
    const { gas } = input.poll(0.016);
    expect([...input.pressed]).toEqual(['horn']);
    expect(gas).toBe(1);
    expect([input.keyName('horn'), input.keyName('camera')]).toEqual(['C', 'H']);
    type('KeyW');
    send('keyup', { code: 'KeyI', key: 'i' });
    expect(input.poll(0.016).gas).toBe(0);
  });
  it('knows the way out of the plane: a key, or the menu button for whoever has no keys', () => {
    const input = new Input();
    input.keyChoices = { reset: 'KeyT' };
    expect(input.wayOut).toBe('the T key');
    input.fingers = true;
    expect(input.wayOut).toBe('☰');
  });
  it('always drives with the arrow keys and opens the menu with Escape', () => {
    const input = new Input();
    input.keyChoices = { gas: 'KeyI', brake: 'KeyO' };
    type('ArrowUp');
    type('Escape');
    expect(input.poll(0.016).gas).toBe(1);
    expect(input.pressed.has('menu')).toBe(true);
  });
  it('knows both Shift keys as one', () => {
    const input = new Input();
    type('ShiftRight');
    expect(input.poll(0.016).clutch).toBe(1);
  });
  it('has the names of the new buttons in its hints', () => {
    const p = pad(SONY, [0, 0, 0, 0]),
      input = new Input();
    input.buttonChoices = { fix: 3, camera: 1 };
    pads = [p];
    press(p, 3);
    input.poll(0.016);
    expect([...input.pressed]).toEqual(['fix']);
    expect(input.controllerButton('fix')).toBe('△');
  });
  it('moves through menus with the same buttons, whatever they do on the road', () => {
    const p = pad(XBOX, [0, 0, 0, 0]),
      input = new Input();
    // Horn and handbrake have swapped places with "back" and a paddle.
    input.buttonChoices = { horn: 1, fix: 2, handbrake: 4, shiftDown: 0, menu: 3, camera: 9 };
    pads = [p];
    const means = (index: number) => {
      press(p, index);
      input.poll(0.016);
      const keys = [...input.menuKeys];
      press(p, index, 0);
      input.poll(0.016);
      return keys;
    };
    expect([0, 1, 4, 5].map(means)).toEqual([['ok'], ['back'], ['prev'], ['next']]);
    // The button that opens the menu closes it as well.
    expect(means(3)).toEqual(['back']);
  });
  it('keeps the browser from searching when "/" is chosen, but not from loading the page again', () => {
    const input = new Input(),
      stopped = (code: string) => {
        let n = 0;
        send('keydown', { code, key: code, preventDefault: () => n++ });
        return n > 0;
      };
    expect(stopped('Slash')).toBe(false);
    input.learning = true;
    expect([stopped('Slash'), stopped('F5')]).toEqual([true, false]);
    input.learning = false;
    input.keyChoices = { horn: 'Slash' };
    expect(stopped('Slash')).toBe(true);
  });
  it('does not speak of a controller that was unplugged a moment ago', () => {
    const p = pad(SONY, [0, 0, 0, 0]),
      input = new Input();
    pads = [p];
    press(p, 0);
    input.poll(0.016);
    expect(input.connectedController).toBe(SONY);
    pads = [];
    expect(input.connectedController).toBeUndefined();
  });
});
