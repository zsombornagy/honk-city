import type { Action, Bindings, ButtonBinding, PadFrame } from './bindings';
import { type Choices, chosen } from './choices';

/**
 * Game controllers. The browser puts the buttons of all of them in the same order (`standard`), so nothing has to be
 * set up. Only what is printed on the buttons differs.
 */
export const BUTTONS = {
  handbrake: 0,
  fix: 1,
  horn: 2,
  camera: 3,
  shiftDown: 4,
  shiftUp: 5,
  reset: 8,
  menu: 9,
  lookBack: 11,
  map: 12,
} satisfies Partial<Record<Action, number>>;
export type ButtonUse = keyof typeof BUTTONS;
export type ButtonChoices = Choices<ButtonUse, number>;
/** The triggers are gas and brake, because they are the only ones that know "a little". */
const BRAKE = 6,
  GAS = 7;
/** After the cross comes the button with the logo, which belongs to the computer. */
const LAST = 15;
export const isFreeButton = (index: number) => index !== BRAKE && index !== GAS && index <= LAST;

/** What is printed on them, in the order of the browser. */
const STICKS_AND_CROSS = [
  'the left stick',
  'the right stick',
  'up on the cross',
  'down on the cross',
  'left on the cross',
  'right on the cross',
];
const XBOX = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', ...STICKS_AND_CROSS],
  PLAYSTATION = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', ...STICKS_AND_CROSS],
  // The letters are the same as on an Xbox controller, but in other places.
  NINTENDO = ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', ...STICKS_AND_CROSS];
/** Chrome writes the number of the maker into the name, Firefox puts it in front, and Safari only knows a name. */
const namesOf = (id: string) =>
  /054c|playstation|dualshock|dualsense/i.test(id)
    ? PLAYSTATION
    : /057e|nintendo|joy-con|pro controller/i.test(id)
      ? NINTENDO
      : XBOX;

export const buttonName = (id: string, index: number): string => namesOf(id)[index] ?? `button ${index}`;
export function controllerButton(id: string, action: Action, changed: ButtonChoices = {}): string | undefined {
  const index = chosen(BUTTONS, changed)[action as ButtonUse];
  return index === undefined ? undefined : buttonName(id, index);
}
/** The part that cannot be changed, in one sentence. */
export const controllerHelp = (id: string) =>
  `The left stick steers, ${buttonName(id, GAS)} is gas, ${buttonName(id, BRAKE)} is brake and backwards, and the right stick looks around.`;

/** The whole setup of a controller. */
export function standardBindings(pad: PadFrame, changed: ButtonChoices = {}): Bindings {
  const ref = { id: pad.id, n: pad.n },
    button = (index: number): ButtonBinding => ({ ...ref, kind: 'button', index }),
    actions: Bindings['actions'] = {};
  for (const [use, index] of Object.entries(chosen(BUTTONS, changed))) actions[use as ButtonUse] = button(index);
  return {
    steer: { ...ref, index: 0, left: -1, right: 1 },
    gas: button(GAS),
    brake: button(BRAKE),
    gears: {},
    actions,
  };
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
