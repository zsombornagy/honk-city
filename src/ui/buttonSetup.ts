import type { Action, PadFrame } from '../input/bindings';
import { ButtonDetector } from '../input/bindings';
import { type Choices, choose, chosen } from '../input/choices';
import {
  BUTTONS,
  type ButtonChoices,
  type ButtonUse,
  buttonName,
  controllerHelp,
  isFreeButton,
} from '../input/controller';
import { isFree, KEYS, type KeyChoices, type KeyUse, keyOf } from '../input/keys';
import { button, h } from './dom';

/** What was pressed since the last frame. */
export interface Heard {
  pads: PadFrame[];
  /** Keys that went down. */
  typedKeys: string[];
}
/** A screen that listens to what is pressed. */
export interface Learner {
  readonly root: HTMLElement;
  /** What may move through the screen now. Everything else is an answer: `keys` is the keyboard, and `escape` nothing but that key. */
  readonly movedBy: 'all' | 'keys' | 'escape';
  update(heard: Heard, dt: number): void;
  back(): void;
}

const NAMES: Record<KeyUse | ButtonUse, string> = {
  gas: 'Gas',
  brake: 'Brake and backwards',
  left: 'Steer left',
  right: 'Steer right',
  handbrake: 'Handbrake',
  horn: 'Horn',
  camera: 'Camera',
  map: 'Map',
  fix: 'Fix the car',
  reset: 'Back to the road',
  shiftUp: 'Gear up',
  shiftDown: 'Gear down',
  clutch: 'Clutch',
  lookLeft: 'Look left',
  lookRight: 'Look right',
  lookBack: 'Look back',
  menu: 'Menu',
} satisfies Partial<Record<Action | KeyUse, string>>;

/** A keyboard or a controller: something with keys that have a usual meaning. */
interface Device<U extends string, T> {
  title: string;
  about: string;
  /** What somebody has to press: "key" or "button". */
  thing: string;
  usual: Record<U, T>;
  changed: Choices<U, T>;
  name(value: T): string;
  /** Who moves through the screen while it waits for an answer. */
  movedBy: 'keys' | 'escape';
  /** What was pressed. `no` says why that cannot be used. */
  hear(heard: Heard): { value: T } | { no: string } | undefined;
  /** Forgets what is held at the moment: the button that chose the question is no answer to it. */
  begin(): void;
  isDown(value: T, pads: PadFrame[]): boolean;
  keep(changed: Choices<U, T>): void;
}

/** Shows what each key does, and lets the player choose others. */
export class ButtonSetup<U extends string, T> implements Learner {
  readonly root: HTMLElement;
  private readonly body = h('div');
  private readonly rows = new Map<U, HTMLElement>();
  private readonly note = h('p', { role: 'status' });
  private asking?: U;

  constructor(
    private readonly device: Device<U, T>,
    private readonly finish: () => void,
  ) {
    this.root = h(
      'div',
      { class: 'screen' },
      h(
        'div',
        { class: 'panel' },
        h(
          'div',
          { class: 'row', style: 'justify-content:space-between' },
          h('h2', {}, device.title),
          button('Back', () => this.back(), 'main'),
        ),
        this.body,
      ),
    );
    this.list();
  }
  get movedBy() {
    return this.asking === undefined ? 'all' : this.device.movedBy;
  }
  back() {
    if (this.asking === undefined) this.finish();
    else this.list('', this.asking);
  }

  private list(note = '', from?: U) {
    const { device } = this,
      now = chosen(device.usual, device.changed);
    this.asking = undefined;
    this.note.textContent = note || device.about;
    this.rows.clear();
    for (const use of Object.keys(device.usual) as U[]) {
      const value = now[use],
        row = button('', () => this.ask(use));
      row.append(
        `${NAMES[use as KeyUse | ButtonUse]} `,
        h('kbd', {}, value === undefined ? 'nothing' : device.name(value)),
      );
      this.rows.set(use, row);
    }
    this.body.replaceChildren(
      this.note,
      h('div', { class: 'uses' }, ...this.rows.values()),
      Object.keys(device.changed).length
        ? h(
            'div',
            { class: 'row' },
            button('Everything as it was at first', () => {
              device.changed = {};
              device.keep({});
              this.list('✅ Everything is as it was at first.');
            }),
          )
        : '',
    );
    if (from) this.rows.get(from)?.focus();
  }
  private ask(use: U) {
    this.asking = use;
    this.device.begin();
    const name = NAMES[use as KeyUse | ButtonUse];
    this.note.textContent = `If it does something else already, the two swap. Escape leaves it as it was.`;
    this.body.replaceChildren(
      h('div', { class: 'ask' }, `Press the new ${this.device.thing} for “${name}”`),
      this.note,
      h(
        'div',
        { class: 'row' },
        button('Leave it as it was', () => this.back()),
      ),
    );
  }

  update(heard: Heard) {
    const { device, asking } = this;
    if (asking === undefined) {
      const now = chosen(device.usual, device.changed);
      for (const [use, row] of this.rows) {
        const value = now[use];
        row.classList.toggle('lit', value !== undefined && device.isDown(value, heard.pads));
      }
      return;
    }
    const hit = device.hear(heard);
    if (!hit) return;
    if ('no' in hit) {
      this.note.textContent = hit.no;
      return;
    }
    const { changed, swapped } = choose(device.usual, device.changed, asking, hit.value),
      name = (use: U) => NAMES[use as KeyUse | ButtonUse];
    device.changed = changed;
    device.keep(changed);
    const other = swapped && chosen(device.usual, changed)[swapped];
    this.list(
      `✅ ${name(asking)}: ${device.name(hit.value)}.${swapped ? ` ${name(swapped)} is now ${other === undefined ? 'nothing' : device.name(other)}.` : ''}`,
      asking,
    );
  }
}

export const keyboardSetup = (
  changed: KeyChoices,
  input: { nameOf(code: string): string; isHeld(code: string): boolean },
  keep: (changed: KeyChoices) => void,
  finish: () => void,
) =>
  new ButtonSetup<KeyUse, string>(
    {
      title: 'Keyboard',
      about:
        'Choose what you want to change. The arrow keys always drive as well, Escape is always the menu, and the mouse can drag the world around.',
      thing: 'key',
      usual: KEYS,
      changed,
      name: (code) => input.nameOf(code),
      movedBy: 'escape',
      hear({ typedKeys }) {
        const code = typedKeys.map(keyOf).find((c) => c !== 'Escape');
        if (!code) return undefined;
        return isFree(code) ? { value: code } : { no: 'That key always does the same. Please take another one.' };
      },
      begin() {},
      isDown: (code) => input.isHeld(code),
      keep,
    },
    finish,
  );

export function controllerSetup(
  id: string,
  changed: ButtonChoices,
  keep: (changed: ButtonChoices) => void,
  finish: () => void,
) {
  let detector = new ButtonDetector();
  const mine = (pads: PadFrame[]) => pads.filter((p) => p.id === id && p.standard);
  return new ButtonSetup<ButtonUse, number>(
    {
      title: 'Game controller',
      about: `${controllerHelp(id)} Choose another button for something:`,
      thing: 'button',
      usual: BUTTONS,
      changed,
      name: (index) => buttonName(id, index),
      movedBy: 'keys',
      hear({ pads }) {
        const hit = detector.feed(mine(pads));
        if (hit?.kind !== 'button') return undefined;
        return isFreeButton(hit.index)
          ? { value: hit.index }
          : {
              no: 'The triggers are gas and brake, and the button with the logo belongs to the computer. Please take another one.',
            };
      },
      begin() {
        detector = new ButtonDetector();
      },
      isDown: (index, pads) => mine(pads).some((p) => p.buttons[index] > 0.5),
      keep,
    },
    finish,
  );
}
