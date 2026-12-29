import type { Action, PadFrame } from './bindings';

/**
 * Game controllers. The browser puts the buttons of all of them in the same order (`standard`), so nothing has to be
 * set up. Only what is printed on the buttons differs.
 */
interface Names {
  gas: string;
  brake: string;
  actions: Partial<Record<Action, string>>;
}
const XBOX: Names = {
  gas: 'RT',
  brake: 'LT',
  actions: {
    handbrake: 'A',
    fix: 'B',
    horn: 'X',
    camera: 'Y',
    shiftUp: 'RB',
    shiftDown: 'LB',
    reset: 'View',
    menu: 'Menu',
    map: 'up on the cross',
  },
};
const PLAYSTATION: Names = {
  gas: 'R2',
  brake: 'L2',
  actions: {
    handbrake: '✕',
    fix: '○',
    horn: '□',
    camera: '△',
    shiftUp: 'R1',
    shiftDown: 'L1',
    reset: 'Create',
    menu: 'Options',
    map: 'up on the cross',
  },
};
/** The letters are the same as on an Xbox controller, but in other places. */
const NINTENDO: Names = {
  gas: 'ZR',
  brake: 'ZL',
  actions: {
    handbrake: 'B',
    fix: 'A',
    horn: 'Y',
    camera: 'X',
    shiftUp: 'R',
    shiftDown: 'L',
    reset: '−',
    menu: '+',
    map: 'up on the cross',
  },
};
/** Chrome writes the number of the maker into the name, Firefox puts it in front, and Safari only knows a name. */
const namesOf = (id: string): Names =>
  /054c|playstation|dualshock|dualsense/i.test(id)
    ? PLAYSTATION
    : /057e|nintendo|joy-con|pro controller/i.test(id)
      ? NINTENDO
      : XBOX;

export const controllerButton = (id: string, action: Action): string | undefined => namesOf(id).actions[action];
/** All of it in one sentence, for the menu. */
export function controllerHelp(id: string): string {
  const { gas, brake, actions: a } = namesOf(id);
  return (
    `Controller: left stick steers, ${gas} gas, ${brake} brake and backwards, ${a.handbrake} handbrake, ${a.horn} horn, ` +
    `${a.camera} camera, ${a.fix} fix the car, ${a.shiftDown} and ${a.shiftUp} gears, ${a.reset} back to the road, ` +
    `${a.menu} menu, ${a.map} map. The right stick looks around; press it to look back.`
  );
}

/** Old sticks do not come back to the middle exactly. */
const DEAD = 0.12;
/**
 * A thumb has two centimetres where a wheel has a whole turn. So a small push steers very little, and the last part of
 * the way does the rest.
 */
export function stickSteer(raw: number): number {
  const v = Math.min(1, Math.max(0, (Math.abs(raw) - DEAD) / (1 - DEAD)));
  return Math.sign(raw) * v ** 1.7;
}
/** Somebody has it in the hands: a button or trigger is down, or a stick is away from the middle. */
export const inUse = (p: PadFrame) => p.buttons.some((v) => v > 0.3) || p.axes.some((v) => Math.abs(v) > 0.4);
