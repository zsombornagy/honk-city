import { DAY_MODES, type DayMode } from '../core/clock';
import { shortName } from '../core/text';
import { VERSION } from '../rules/releases';
import { VIEWS, type View } from '../rules/save';
import { GEAR_MODES, type GearMode } from '../vehicles/gearbox';
import { button, h } from './dom';
import type { ScreenHost } from './screens';

/** One of several, side by side. Shows the new choice without building the screen again, so the selected button stays where it is. */
function choice<T extends string>(names: Record<T, string>, now: () => T, set: (v: T) => void) {
  const all = (Object.keys(names) as T[]).map((v) => ({
    v,
    b: button(names[v], () => {
      set(v);
      draw();
    }),
  }));
  const draw = () => {
    for (const { v, b } of all) b.classList.toggle('on', v === now());
  };
  draw();
  return h('div', { class: 'row' }, ...all.map(({ b }) => b));
}
const setting = (name: string, ...what: (Node | false)[]) => h('div', { class: 'setting' }, name, ...what);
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

/** How the game looks and sounds. */
export function settingsScreen(host: ScreenHost, back: () => void, news: () => void) {
  const { save } = host;
  return panel(
    'Settings',
    back,
    setting(
      'Camera',
      choice<View>(
        VIEWS,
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
        GEAR_MODES,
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
        Object.fromEntries(Object.entries(DAY_MODES).map(([m, { name }]) => [m, name])) as Record<DayMode, string>,
        () => save.dayMode,
        (m) => {
          save.dayMode = m;
          host.changed();
          host.redraw();
        },
      ),
    ),
    range('Sound', save.volume, 0, 1, (v) => {
      save.volume = v;
      host.setVolume(v);
      host.changed();
    }),
    setting(
      'Frame rate',
      choice(
        { no: 'Hide', yes: 'Show' },
        () => (save.showFrames ? 'yes' : 'no'),
        (v) => {
          save.showFrames = v === 'yes';
          host.changed();
        },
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
          { no: 'No', yes: 'Yes' },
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
