import { button, h } from './dom';

type Inside = Node | string | false | undefined;

/** A panel over the game. Everything else here stands in one. */
export const panel = (...inside: Inside[]) => h('div', { class: 'screen' }, h('div', { class: 'panel' }, ...inside));
/** The heading of a screen, and the button that leads away from it. */
export const heading = (title: Inside[], out: HTMLElement) =>
  h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', {}, ...title), out);
/** A screen with a heading and a way back. */
export const page = (title: string, back: () => void, ...inside: Inside[]) =>
  panel(heading([title], button('Back', back, 'main')), ...inside);
/** Something that has to be decided before it goes on: what it is about, and the answers. */
export const question = (title: string, text: Inside[], ...answers: Inside[]) =>
  panel(h('h2', {}, title), ...text.map((t) => h('p', {}, t)), h('div', { class: 'row' }, ...answers));
/** A line with an icon, a name and a few words, and what one can do with it. */
export const entry = (icon: string, name: string, about: string, ...buttons: Inside[]) =>
  h(
    'div',
    { class: 'task' },
    h('span', { class: 'icon' }, icon),
    h('div', {}, h('b', {}, name), h('small', {}, about)),
    ...buttons,
  );
