import type { Save } from '../rules/save';
import { itemsOf } from '../vehicles/looks';
import { compare, SHELVES, SKILLS, type Skill } from '../vehicles/tuning';
import { isFitted, ownsPart, setupOf, tunedCar, withPart } from '../vehicles/tuningShop';
import { button, coins, h } from './dom';

type Shelf = (typeof SHELVES)[number];
type Item = ReturnType<typeof itemsOf>[number];
const ALL = Object.keys(SKILLS) as Skill[];
/** Smaller changes than this nobody feels. */
const FELT = 0.012;

const page = (title: (Node | string)[], back: () => void, backText: string, ...inside: (Node | false)[]) =>
  h(
    'div',
    { class: 'screen' },
    h(
      'div',
      { class: 'panel' },
      h(
        'div',
        { class: 'row', style: 'justify-content:space-between' },
        h('h2', {}, ...title),
        button(backText, back, 'main'),
      ),
      ...inside,
    ),
  );
interface Ways {
  back(): void;
  picture(place: HTMLImageElement): void;
  /** One thing was pressed. `button` is its name on the page, to come back to it. */
  open(shelf: Shelf, item: Item, button: string): void;
}
/** All shelves, one below the other. */
export function tuningScreen(save: Save, { back, picture, open }: Ways) {
  const look = h('img', { alt: '', width: 300, height: 196, class: 'tuned' });
  picture(look);
  return page(
    ['Tuning · ', coins(save.money)],
    back,
    'Garage',
    h(
      'div',
      { class: 'tuned-car' },
      look,
      h(
        'p',
        {},
        'Every part has a good side and a bad side, so there is no best car. What you buy stays with this car, and you can change it at any time.',
      ),
    ),
    ...SHELVES.flatMap((shelf) => [
      h('h3', {}, `${shelf.icon} ${shelf.name}`),
      h(
        'div',
        { class: 'cards parts' },
        ...itemsOf(shelf).map((item) => {
          const fitted = isFitted(save, shelf, item),
            own = ownsPart(save, shelf, item),
            id = `part-${shelf.id}-${item.id}`;
          return h(
            'button',
            { id, class: `btn card part ${fitted ? 'on' : ''}`, onclick: () => open(shelf, item, id) },
            'color' in item && item.color !== undefined
              ? h('span', { class: 'dot', style: `background:#${item.color.toString(16).padStart(6, '0')}` })
              : false,
            h('b', {}, item.name),
            'good' in item ? h('small', {}, `👍 ${item.good}`) : false,
            'bad' in item ? h('small', {}, `👎 ${item.bad}`) : false,
            h('em', {}, fitted ? 'In the car' : own ? 'Put it in' : coins(item.price)),
          );
        }),
      ),
    ]),
  );
}

interface PartWays {
  back(): void;
  picture(place: HTMLImageElement): void;
  tryIt(): void;
  buy(): void;
}
/** One part that is not paid yet: what it would change, and a test drive. */
export function partScreen(save: Save, shelf: Shelf, item: Item, { back, picture, tryIt, buy }: PartWays) {
  const look = h('img', { alt: '', width: 300, height: 196, class: 'tuned' }),
    change = compare(tunedCar(save, withPart(save, shelf, item)), tunedCar(save, setupOf(save))),
    missing = item.price - save.money,
    onlyLooks = !('good' in item);
  picture(look);
  return page(
    [`${shelf.icon} ${item.name}`],
    back,
    'Back',
    h(
      'div',
      { class: 'row start' },
      h(
        'button',
        { class: 'btn main', 'aria-disabled': String(missing > 0), onclick: buy },
        'Buy it · ',
        coins(item.price),
        missing > 0 && ` · ${missing.toLocaleString('en')} to go`,
      ),
      button('🏁 Test drive, for free', tryIt),
    ),
    h(
      'div',
      { class: 'tuned-car' },
      look,
      onlyLooks
        ? h('p', {}, 'It changes nothing about how the car drives. It only looks good.')
        : h(
            'div',
            { class: 'skills' },
            h('p', {}, `👍 ${'good' in item ? item.good : ''}`),
            h('p', {}, `👎 ${'bad' in item ? item.bad : ''}`),
            ...ALL.map((k) => {
              const felt = Math.abs(change[k]) > FELT,
                // Half of the bar is the car as it is now.
                wide = Math.round(Math.min(1, Math.max(0.04, (1 + change[k]) / 2)) * 100),
                // More weight is neither good nor bad.
                kind = !felt || k === 'weight' ? '' : change[k] > 0 ? 'up' : 'down';
              return h(
                'div',
                { class: `skill ${kind}` },
                h('span', {}, SKILLS[k]),
                h('div', { class: 'meter' }, h('i', { style: `width:${wide}%` })),
                h('b', {}, felt ? `${change[k] > 0 ? '▲ +' : '▼ −'}${Math.round(Math.abs(change[k]) * 100)} %` : '='),
              );
            }),
          ),
    ),
  );
}
