import type { Input } from '../input/input';
import { h } from './dom';

const BUTTONS = [
  ['left', '◀', 'Steer left'],
  ['right', '▶', 'Steer right'],
  ['brake', '🛑', 'Brake, and backwards when the car stands'],
  ['gas', '🟢', 'Gas'],
] as const;

/** Big buttons for phones and tablets; nothing on a computer with a mouse. */
export function addTouchControls(ui: HTMLElement, parent: HTMLElement, input: Input) {
  if (!matchMedia('(pointer: coarse)').matches || matchMedia('(pointer: fine)').matches) return;
  ui.classList.add('is-touch');
  input.byTouch = input.fingers = true;
  const { touch } = input;
  const hold = (key: keyof typeof touch, text: string, name: string, press = () => {}) => {
    const release = () => {
      touch[key] = false;
    };
    return h(
      'button',
      {
        class: `chip ${key}`,
        'aria-label': name,
        onpointerdown: (e: PointerEvent) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          touch[key] = true;
          press();
        },
        onpointerup: release,
        onpointercancel: release,
        onlostpointercapture: release,
      },
      text,
    );
  };
  parent.append(
    h(
      'div',
      { class: 'touch' },
      ...BUTTONS.map(([key, text, name]) => hold(key, text, name)),
      // In a plane it shoots paint for as long as it is held.
      hold('horn', '📯', 'Horn', () => input.tap('horn')),
    ),
  );
  // A call or another app: nobody is holding anything any more.
  addEventListener('blur', () => {
    for (const key of Object.keys(touch) as (keyof typeof touch)[]) touch[key] = false;
  });
}
