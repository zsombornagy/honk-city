import type { Bindings } from '../input/bindings';
import type { Save } from '../rules/save';
import { controllerSetup, keyboardSetup, type Learner } from '../ui/buttonSetup';
import { WheelSetup } from '../ui/wheelSetup';
import type { GameContext } from './context';

export type Learnt = 'wheel' | 'controller' | 'keyboard';

/** The screen on which the wheel, the controller or the keys are learnt. `keep` saves what was learnt. Nothing when there is no controller any more. */
export function inputSetup(
  { save, input }: GameContext,
  what: Learnt,
  finish: () => void,
  keep: () => void,
): Learner | undefined {
  const { connectedController } = input;
  if (what === 'wheel') return wheelSetup(save, finish, keep);
  if (what === 'keyboard')
    return keyboardSetup(
      save.keys,
      input,
      (keys) => {
        save.keys = keys;
        keep();
      },
      finish,
    );
  if (connectedController !== undefined)
    return controllerSetup(
      connectedController,
      save.buttons,
      (buttons) => {
        save.buttons = buttons;
        keep();
      },
      finish,
    );
  // It was unplugged a moment ago.
  return undefined;
}
function wheelSetup(save: Save, finish: () => void, store: () => void) {
  const hasStick = (b?: Bindings) => Object.keys(b?.gears ?? {}).length > 0;
  const keep = (bindings: Bindings) => {
    // Who has a new gear stick wants to use it. Later it is a choice in the settings.
    if (hasStick(bindings) && !hasStick(save.bindings) && save.gearMode === 'auto') save.gearMode = 'stick';
    save.bindings = bindings;
    store();
  };
  return new WheelSetup(
    save.bindings,
    () => save.steerRange,
    (bindings) => {
      if (bindings) {
        if (hasStick(bindings) && save.gearMode === 'auto') save.gearMode = 'stick';
        keep(bindings);
      }
      finish();
    },
    keep,
  );
}
