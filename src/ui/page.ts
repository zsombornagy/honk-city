import { button, h } from './dom';

/** A screen with a heading and a way back. */
export const page = (title: string, back: () => void, ...inside: (Node | false)[]) =>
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
