import type { Save } from '../rules/save';
import { itemsOf } from '../vehicles/looks';
import { compare, type Setup, SHELVES, SKILLS, type Skill } from '../vehicles/tuning';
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
  /** The car with these parts, into this place. What somebody looks at comes `first`, before the small pictures. */
  picture(setup: Setup, place: HTMLImageElement, first?: boolean): void;
  /** One thing was pressed. `button` is its name on the page, to come back to it. */
  open(shelf: Shelf, item: Item, button: string): void;
}
/** Every picture is a whole car that has to be painted, so only those that somebody has in sight are. */
function whenSeen(place: HTMLElement, paint: () => void) {
  const eye = new IntersectionObserver(
    (seen) => {
      // Several may come together, and the first of them is the oldest.
      if (!seen.some((at) => at.isIntersecting)) return;
      eye.disconnect();
      paint();
    },
    // A little before, so that it is there when one comes to it
    { rootMargin: '120px' },
  );
  eye.observe(place);
}
/** So many bars are read in a moment. */
const FEW = 4;
/** What gets better and what gets worse. Without `all` only the few things that change the most. */
function bars(save: Save, shelf: Shelf, item: Item, all: boolean): HTMLElement[] {
  const change = compare(tunedCar(save, withPart(save, shelf, item)), tunedCar(save, setupOf(save))),
    most = ALL.filter((k) => Math.abs(change[k]) > FELT)
      .sort((a, b) => Math.abs(change[b]) - Math.abs(change[a]))
      .slice(0, FEW);
  return ALL.filter((k) => all || most.includes(k)).map((k) => {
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
  });
}
/**
 * The shop is there to be looked at: the own car stays on one side, and wears every part as soon as somebody comes to it, with the mouse or with the keys. Beside it are small
 * pictures of the same car with each part. So nothing has to be opened only to see what it is.
 */
export function tuningScreen(save: Save, { back, picture, open }: Ways) {
  const look = h('img', { alt: '', width: 300, height: 196, class: 'tuned' }),
    facts = h('div', { class: 'facts' }),
    own = setupOf(save);
  let shown = '';
  const show = (shelf?: Shelf, item?: Item) => {
    const name = shelf && item ? `${shelf.id} ${item.id}` : 'own';
    if (name === shown) return;
    shown = name;
    picture(shelf && item ? withPart(save, shelf, item) : own, look, true);
    if (!shelf || !item) {
      facts.replaceChildren(h('h3', {}, 'Your car'), h('p', {}, 'Look around: it wears whatever you come to.'));
      return;
    }
    const fitted = isFitted(save, shelf, item),
      paid = ownsPart(save, shelf, item);
    facts.replaceChildren(
      h('h3', {}, `${shelf.icon} ${item.name}`),
      ...('good' in item
        ? [h('p', {}, `👍 ${item.good}`), ...(item.bad ? [h('p', {}, `👎 ${item.bad}`)] : [])]
        : [h('p', {}, item.id === 'usual' ? 'As it was made.' : 'It only looks good.')]),
      ...(fitted ? [] : bars(save, shelf, item, false)),
      h(
        'p',
        { class: 'next' },
        fitted
          ? '✅ It is in the car.'
          : paid
            ? 'Press it to put it in.'
            : 'Press it to buy it, or for a free test drive.',
      ),
    );
  };
  const shelves = h(
    'div',
    { class: 'shelves' },
    ...SHELVES.flatMap((shelf) => [
      h('h3', {}, `${shelf.icon} ${shelf.name}`),
      h(
        'div',
        { class: 'cards parts' },
        ...itemsOf(shelf).map((item) => {
          const fitted = isFitted(save, shelf, item),
            id = `part-${shelf.id}-${item.id}`,
            small = h('img', { alt: '', width: 300, height: 196 }),
            look = () => show(shelf, item);
          whenSeen(small, () => picture(withPart(save, shelf, item), small));
          const tile = h(
            'button',
            { id, class: `btn card part ${fitted ? 'on' : ''}`, onclick: () => open(shelf, item, id) },
            small,
            h('b', {}, item.name),
            // Only on a narrow phone, where there is no place beside it
            'good' in item && item.bad ? h('small', {}, `👍 ${item.good} 👎 ${item.bad}`) : false,
            h('em', {}, fitted ? 'In the car' : ownsPart(save, shelf, item) ? 'Put it in' : coins(item.price)),
          );
          tile.addEventListener('focus', look);
          // Only a mouse that moves: one that lies there gets another tile below it whenever somebody goes on with the keys.
          tile.addEventListener('pointermove', (e) => {
            if (e.movementX || e.movementY) look();
          });
          return tile;
        }),
      ),
    ]),
  );
  show();
  return page(
    ['Tuning · ', coins(save.money)],
    back,
    'Garage',
    h('div', { class: 'shop' }, h('div', { class: 'try' }, look, facts), shelves),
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
            ...bars(save, shelf, item, true),
          ),
    ),
  );
}
