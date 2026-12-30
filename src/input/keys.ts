import type { Choices } from './choices';

/**
 * The usual keys, by their place on the keyboard and not by what is printed there. The arrow keys always drive and Escape always opens the
 * menu, so nobody can lock themselves out.
 */
export const KEYS = {
  gas: 'KeyW',
  brake: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  handbrake: 'Space',
  horn: 'KeyH',
  camera: 'KeyC',
  map: 'KeyM',
  fix: 'KeyF',
  reset: 'KeyR',
  shiftUp: 'KeyE',
  shiftDown: 'KeyQ',
  clutch: 'Shift',
  lookLeft: 'KeyJ',
  lookRight: 'KeyL',
  lookBack: 'KeyK',
};
export type KeyUse = keyof typeof KEYS;
export type KeyChoices = Choices<KeyUse, string>;

/** Both Shift keys are one key here: hardly anybody looks which one it was. */
export const keyOf = (code: string) => (/^Shift(Left|Right)$/.test(code) ? 'Shift' : code);
/** Keys with a fixed meaning in the game, and those that belong to the browser or the computer. */
export const isFree = (code: string) =>
  /^\w+$/.test(code) &&
  !/^(Escape|Enter|NumpadEnter|(Shift)?Tab|Arrow\w+|F\d+|(Meta|Control|Alt|OS)(Left|Right)?|\w*Lock|PrintScreen|ContextMenu|Unidentified)$/.test(
    code,
  );

/** What is printed on the keys of this computer, if the browser tells: the Y of one country is the Z of another. */
export type Layout = { get(code: string): string | undefined };
export function keyName(code: string | undefined, layout?: Layout): string {
  if (!code) return 'nothing';
  const printed = layout?.get(code)?.trim();
  if (printed) return printed.toUpperCase();
  const [, kind, name] = /^(Key|Digit|Numpad)(\w+)$/.exec(code) ?? [];
  if (kind) return kind === 'Numpad' ? `Number pad ${name}` : name;
  return code.replace(/([a-z])(?=[A-Z])/g, '$1 ');
}
