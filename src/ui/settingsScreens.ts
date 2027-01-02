import { DAY_MODES, type DayMode } from '../core/clock';
import { PICTURE_MODES, type PictureMode } from '../core/quality';
import { shortName } from '../core/text';
import { VERSION } from '../rules/releases';
import { VIEWS, type View } from '../rules/save';
import { GEAR_MODES, type GearMode } from '../vehicles/gearbox';
import { button, choice, h, setting } from './dom';
import type { ScreenHost } from './screens';

const entries = <T extends string>(names: Record<T, string>) => Object.entries(names) as [T, string][];
const range = (label: string, value: number, min: number, max: number, set: (v: number) => void) =>
  setting(
    label,
    h('input', {
      type: 'range',
      'aria-label': label,
      min: String(min),
      max: String(max),
      step: '0.01',
      value: String(value),
      oninput: (e: Event) => set(Number((e.target as HTMLInputElement).value)),
    }),
  );
const panel = (title: string, back: () => void, ...inside: (Node | false)[]) =>
  h(
    'div',
    { class: 'screen' },
    h(
      'div',
      { class: 'panel' },
      h(
        'div',
        { class: 'row', style: 'justify-content:space-between' },
        h('h2', {}, title),
        button('Back', back, 'main'),
      ),
      ...inside,
    ),
  );

interface SettingsWays {
  news(): void;
  /** What there is to say about the file with the progress. */
  said: string;
  saved(): void;
  picked(file: File): void;
  /** Nothing opens for the horn of a wheel or the button of a controller. */
  noChooser(): void;
}
/** How the game looks and sounds, and a copy of the progress. */
export function settingsScreen(
  host: ScreenHost,
  back: () => void,
  { news, said, saved, picked, noChooser }: SettingsWays,
) {
  const { save } = host,
    file = h('input', {
      type: 'file',
      accept: '.json,application/json',
      class: 'hidden',
      onchange: () => {
        const [first] = file.files ?? [];
        // The same file can be picked again after a mistake.
        file.value = '';
        if (first) picked(first);
      },
    });
  return panel(
    'Settings',
    back,
    setting(
      'Camera',
      choice<View>(
        entries(VIEWS),
        () => save.view,
        (v) => {
          save.view = v;
          host.changed();
        },
      ),
    ),
    setting(
      'Gears',
      choice<GearMode>(
        entries(GEAR_MODES),
        () => save.gearMode,
        (m) => {
          save.gearMode = m;
          host.changed();
        },
      ),
    ),
    host.onlyFingers() &&
      save.gearMode !== 'auto' &&
      h('p', {}, 'With only the buttons on the screen the gears change by themselves.'),
    setting(
      'Time of day',
      choice<DayMode>(
        (Object.entries(DAY_MODES) as [DayMode, { name: string }][]).map(([m, { name }]) => [m, name]),
        () => save.dayMode,
        (m) => {
          save.dayMode = m;
          host.changed();
          host.redraw();
        },
      ),
    ),
    setting(
      'Arrows on the road',
      choice(
        [
          ['no', 'Hide'],
          ['yes', 'Show'],
        ],
        () => (save.roadArrows ? 'yes' : 'no'),
        (v) => {
          save.roadArrows = v === 'yes';
          host.changed();
        },
      ),
    ),
    range('Sound', save.volume, 0, 1, (v) => {
      save.volume = v;
      host.setVolume(v);
      host.changed();
    }),
    setting(
      'Picture',
      choice<PictureMode>(
        Object.entries(PICTURE_MODES) as [PictureMode, string][],
        () => save.picture,
        (m) => {
          save.picture = m;
          host.changed();
          host.redraw();
        },
      ),
    ),
    save.picture === 'auto' && h('p', {}, 'The game looks for itself how beautiful it can be without stuttering.'),
    setting(
      'Frame rate',
      choice(
        [
          ['no', 'Hide'],
          ['yes', 'Show'],
        ],
        () => (save.showFrames ? 'yes' : 'no'),
        (v) => {
          save.showFrames = v === 'yes';
          host.changed();
        },
      ),
    ),
    h(
      'div',
      { class: 'progress' },
      h('h3', {}, 'Your progress'),
      h(
        'p',
        {},
        'Coins, cars, stars and goals are only kept in this browser. Save them to a file before the computer gets a new system, or to go on playing on another one.',
      ),
      // Above the buttons: below them it would be out of sight on a small screen.
      !!said && h('p', { role: 'status' }, said),
      h(
        'div',
        { class: 'row' },
        button('💾 Save to a file', saved),
        button('📂 Load from a file', () => {
          // Browsers only open it for a mouse, a finger or a key.
          if (navigator.userActivation?.isActive === false) noChooser();
          else file.click();
        }),
        file,
      ),
    ),
    h('div', { class: 'row' }, button('🎁 What’s new', news), h('small', {}, `Version ${VERSION}`)),
  );
}

/** Everything that somebody holds in the hands. Each device has a screen of its own for its buttons. */
export function controlsScreen(host: ScreenHost, back: () => void, again: () => void) {
  const { save } = host,
    { wheel, controller } = host.devices();
  const device = (icon: string, name: string, about: string, ...buttons: (Node | false)[]) =>
    h(
      'div',
      { class: 'task' },
      h('span', { class: 'icon' }, icon),
      h('div', {}, h('b', {}, name), h('small', {}, about)),
      h('div', { class: 'row' }, ...buttons),
    );
  return panel(
    'Controls',
    back,
    h('p', {}, 'Everything works at the same time. Here you can see what each button does, and choose others.'),
    device(
      '🏎️',
      'Steering wheel',
      wheel
        ? 'Set up, with its pedals and the gear stick.'
        : 'With pedals and a gear stick. The game asks for one after the other.',
      button(wheel ? 'Change the wheel' : 'Set up the wheel', () => host.setUp('wheel', again)),
    ),
    device(
      '🎮',
      'Game controller',
      controller ? `${shortName(controller)} is ready.` : 'Plug it in and press a button on it. It needs no setup.',
      !!controller && button('Change buttons', () => host.setUp('controller', again)),
    ),
    h(
      'div',
      { class: 'task for-touch' },
      h('span', { class: 'icon' }, '👆'),
      h(
        'div',
        {},
        h('b', {}, 'Buttons on the screen'),
        h(
          'small',
          {},
          'Left, right, the green one for gas and the red one to brake. Hold the red one to go backwards. The gears change by themselves.',
        ),
      ),
    ),
    device(
      '⌨️',
      'Keyboard',
      'The arrow keys drive, and there is a key for everything.',
      button('Change keys', () => host.setUp('keyboard', again)),
    ),
    wheel &&
      range('Wheel: less turning', 0.8 - save.steerRange, 0, 0.65, (v) => {
        save.steerRange = 0.8 - v;
        host.changed();
      }),
    !!controller &&
      setting(
        'Controller shakes',
        choice(
          [
            ['no', 'No'],
            ['yes', 'Yes'],
          ],
          () => (save.rumble ? 'yes' : 'no'),
          (v) => {
            save.rumble = v === 'yes';
            host.changed();
            host.rumble();
          },
        ),
      ),
    wheel &&
      h(
        'p',
        {},
        'The wheel in menus: the little cross or the paddles move, the horn chooses, and the menu button goes back. You can also choose buttons that only do this.',
      ),
  );
}
