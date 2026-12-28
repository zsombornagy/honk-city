import type { Input } from '../input/input';
import { h } from './dom';

const BUTTONS = [
  ['left', '◀', 'left', 18],
  ['right', '▶', 'left', 116],
  ['brake', '🛑', 'right', 116],
  ['gas', '🟢', 'right', 18],
] as const;

/** Big buttons for phones and tablets; nothing on a computer with a mouse. */
export function addTouchControls(ui: HTMLElement, parent: HTMLElement, touch: Input['touch']) {
  if (!matchMedia('(pointer: coarse)').matches || matchMedia('(pointer: fine)').matches) return;
  ui.classList.add('is-touch');
  parent.append(
    h(
      'div',
      { class: 'touch' },
      ...BUTTONS.map(([key, text, side, at]) => {
        const release = () => {
          touch[key] = false;
        };
        return h(
          'button',
          {
            class: 'chip',
            style: `${side}:${at}px`,
            onpointerdown: (e: PointerEvent) => {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              touch[key] = true;
            },
            onpointerup: release,
            onpointercancel: release,
          },
          text,
        );
      }),
    ),
  );
}
