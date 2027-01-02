import { clockText, distanceText } from '../core/text';
import { GOALS, isDone } from '../rules/goals';
import { HUNT_MINUTES, huntReward } from '../rules/hunt';
import type { Save } from '../rules/save';
import { PLANES, type PlaneId } from '../vehicles/planes';
import { HONK_CITY } from '../world/plan';
import { button, coins, h } from './dom';
import type { ScreenHost, Task } from './host';
import { entry, heading, page, panel } from './page';

/** Everything there is to do in town, with the way to it. `waits`: a police chase comes first. */
export const tasksScreen = (tasks: readonly Task[], waits: boolean, back: () => void, go: (task: Task) => void) =>
  page(
    'Things to do',
    back,
    waits && h('p', {}, 'All of this waits until the police chase is over.'),
    ...tasks.map((t) =>
      entry(
        t.icon,
        t.name,
        t.going ? 'You are doing this now.' : t.about,
        !waits && button(t.going ? '▶️ Go on with it' : `Show me · ${distanceText(t.metres)}`, () => go(t)),
      ),
    ),
  );

/** All goals, first those that are still open. */
export function goalsScreen(s: Save, back: () => void) {
  const list = [...GOALS].sort((a, b) => Number(isDone(a, s)) - Number(isDone(b, s)));
  return page(
    `Goals ${s.goals.length}/${GOALS.length}`,
    back,
    ...list.map((g) => {
      const [n, max] = g.progress(s),
        done = isDone(g, s);
      return h(
        'div',
        { class: `goal ${done ? 'done' : ''}` },
        h('span', { class: 'icon' }, done ? '✅' : g.icon),
        h(
          'div',
          {},
          g.title,
          !done && !HONK_CITY && g.onlyInHonkCity && h('small', {}, ' · in Honk City'),
          !done && h('div', { class: 'bar' }, h('i', { style: `width:${(100 * n) / max}%` })),
        ),
        h('b', {}, done ? 'Done!' : `${Math.min(n, max)}/${max} · `, !done && coins(g.reward)),
      );
    }),
  );
}

/** How long shall the police chase be? Without a number it goes on as long as the player can. */
export const huntScreen = (
  { longestHunt, longestRun }: Save['stats'],
  back: () => void,
  start: (minutes?: number) => () => void,
) =>
  page(
    '🚨 Police chase',
    back,
    h('p', {}, 'How long can you get away? Keep moving: they catch whoever stops, and they find whoever hides.'),
    h(
      'p',
      { class: 'if-room' },
      'The longer it goes on, the more stars you have, and the more they bring: more cars, road blocks, spikes, and at five stars a helicopter.',
    ),
    h(
      'div',
      { class: 'cards' },
      ...HUNT_MINUTES.map((minutes) =>
        h(
          'button',
          {
            class: 'btn card',
            onclick: start(minutes),
          },
          h('b', {}, minutes === 1 ? '1 minute' : `${minutes} minutes`),
          h('em', {}, coins(huntReward(minutes))),
          longestHunt >= minutes && h('small', {}, '🏅 Done!'),
        ),
      ),
      h(
        'button',
        { class: 'btn card', onclick: start() },
        h('b', {}, 'As long as I can'),
        h('em', {}, 'They always come back'),
        longestRun > 0 && h('small', {}, `🏅 ${clockText(longestRun)}`),
      ),
    ),
  );

/** What was found without being asked to. Not how much there is: that would be half of the fun. */
export function surprisesScreen(surprises: ReturnType<ScreenHost['surprises']>, back: () => void) {
  const { found = [], all = false } = surprises ?? {};
  return page(
    'Surprises',
    back,
    ...found.map((s) => entry(s.icon, s.name, s.text)),
    all
      ? entry('🎉', 'You have found them all!', 'Now you know more than most people here.')
      : entry('❓', '…', 'There is more out there.'),
  );
}

/** All planes are free: whoever has found the airport should fly, and not save up first. */
export const planesScreen = (back: () => void, take: (id: PlaneId) => void) =>
  panel(
    heading(['Which plane?'], button('Stay in the car', back)),
    h(
      'div',
      { class: 'cards' },
      ...PLANES.map((p) =>
        h(
          'button',
          { class: 'btn card plane', onclick: () => take(p.id) },
          h('span', { class: 'picture' }, p.icon),
          h('b', {}, p.name),
          h('small', {}, p.about),
          h(
            'small',
            { class: 'facts' },
            `🏁 ${Math.round((p.fast * 3.6) / 10) * 10} km/h${p.floats ? ' · 🌊 lands on water' : ''}`,
          ),
          h('em', {}, 'Fly this one'),
        ),
      ),
    ),
  );
