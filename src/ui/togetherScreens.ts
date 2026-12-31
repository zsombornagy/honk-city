import type { Trouble } from '../link/lobby';
import { MOST_PLAYERS } from '../link/messages';
import { button, h, tile, waitingTile } from './dom';

/** What the menu knows about playing together. */
export interface TogetherView {
  view(): {
    phase: 'alone' | 'opening' | 'joining' | 'open';
    /** Why there is no room, if nobody wanted that. */
    trouble?: Trouble;
    /** The number of the room, for the others to type. */
    code: string;
    referee: boolean;
    players: { icon: string; name: string; about: string }[];
    /** Somebody is in, and it is not known yet where. A game has to wait for them. */
    coming: boolean;
    /** The game that goes on. */
    playing?: 'cops' | 'race';
  };
  readonly courses: { id: string; name: string }[];
  open(): void;
  join(code: string): void;
  leave(): void;
  start(game: 'cops' | 'race', course?: string): void;
  stop(): void;
}

const TROUBLES: Record<Trouble, string> = {
  nobody: 'There is no room with this number. Is it still open?',
  apart:
    'The two computers do not find each other. Both have to be in the same Wi-Fi. A Mac may ask whether the browser may look for devices in the local network: yes, please.',
  server: 'The helper on the internet that introduces the computers does not answer. Try again in a moment.',
  browser: 'This browser cannot connect to others. Chrome, Edge, Firefox and Safari can.',
  full: `This room is full. ${MOST_PLAYERS} can play together.`,
  version: 'The computers play different versions of the game. Load the page again on both.',
  closed: 'The room is closed.',
};
export const troubleText = (trouble: Trouble) => TROUBLES[trouble];

export const CODE_LENGTH = 4;
const page = (title: string, back: () => void, ...inside: (Node | false)[]) =>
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

interface Ways {
  back(): void;
  /** To the screen where the number of a room is typed. */
  type(): void;
  /** To the list of race courses. */
  race(): void;
  play(): void;
}
/** Who is there, and what they could do together. */
export function togetherScreen(together: TogetherView, { back, type, race, play }: Ways) {
  const { phase, trouble, code, players, coming, playing, referee } = together.view(),
    said =
      phase === 'opening'
        ? 'Opening a room …'
        : phase === 'joining'
          ? `Looking for room ${code} …`
          : trouble && troubleText(trouble),
    status = !!said && h('p', { role: 'status' }, said);
  if (phase === 'opening' || phase === 'joining')
    return page(
      '👥 Play together',
      back,
      status,
      h(
        'div',
        { class: 'row' },
        button('Stop', () => together.leave()),
      ),
    );
  if (phase === 'alone')
    return page(
      '👥 Play together',
      back,
      status,
      h(
        'p',
        {},
        'Up to four computers in the same Wi-Fi, all in one city. One opens a room, the others type its number.',
      ),
      h(
        'div',
        { class: 'tiles' },
        tile('🏠', 'Open a room', () => together.open()),
        tile('🔑', 'I have a number', type),
      ),
      h(
        'small',
        {},
        'Made for people in the same Wi-Fi. Give the number only to people you know. A free helper on the internet (PeerJS) introduces the computers to each other. It learns the number of the room and the address of your internet connection. After that they talk directly.',
      ),
    );
  const wait = players.length < 2 ? 'when somebody is here' : coming ? 'in a moment' : playing && 'after this game';
  return page(
    '👥 Play together',
    back,
    status,
    !!code &&
      h('div', { class: 'room-code' }, h('small', {}, 'Type this number on the other computers:'), h('b', {}, code)),
    ...players.map((p) =>
      h(
        'div',
        { class: 'task' },
        h('span', { class: 'icon' }, p.icon),
        h('div', {}, h('b', {}, p.name), h('small', {}, p.about)),
      ),
    ),
    h(
      'div',
      { class: 'tiles' },
      tile('🚗', 'Drive around', play),
      waitingTile('🚓', 'Cops and robbers', () => together.start('cops'), wait || undefined),
      waitingTile('🏁', 'Race', race, wait || undefined),
      !!playing && tile('🏳️', 'Stop the game', () => together.stop()),
      tile('👋', referee ? 'Close the room' : 'Leave the room', () => together.leave()),
    ),
    h(
      'small',
      {},
      'Cops and robbers: one drives away, all others try to stay at the bumper. Everybody is the robber once. Coins, cars and jobs stay your own.',
    ),
  );
}

/** Four digits with a mouse, the keyboard, or the buttons of a wheel. */
export function codeScreen(back: () => void, enter: (code: string) => void) {
  let code = '';
  const shown = h('b'),
    draw = () => {
      shown.textContent = code.padEnd(CODE_LENGTH, '·');
    },
    add = (digit: string) => {
      if (code.length >= CODE_LENGTH) return;
      code += digit;
      draw();
      if (code.length === CODE_LENGTH) enter(code);
    },
    remove = () => {
      code = code.slice(0, -1);
      draw();
    };
  draw();
  const screen = page(
    '🔑 The number of the room',
    back,
    h('div', { class: 'room-code' }, h('small', {}, 'The other computer shows it.'), shown),
    h(
      'div',
      { class: 'digits' },
      ...['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => button(d, () => add(d))),
      button('⌫', remove),
    ),
  );
  // A selected button hears the keys first, and digits are no keys of the menu.
  screen.addEventListener('keydown', (e) => {
    if (/^\d$/.test(e.key)) add(e.key);
    else if (e.key === 'Backspace') remove();
  });
  return screen;
}

/** Which course everybody races on. */
export function raceScreen(together: TogetherView, back: () => void, start: () => void) {
  return page(
    '🏁 Which race?',
    back,
    h('p', {}, 'Everybody starts at the same time. Whoever is through all gates first has won.'),
    h(
      'div',
      { class: 'cards' },
      ...together.courses.map(({ id, name }) =>
        h(
          'button',
          {
            class: 'btn card',
            onclick: () => {
              together.start('race', id);
              start();
            },
          },
          h('b', {}, name),
        ),
      ),
    ),
  );
}
