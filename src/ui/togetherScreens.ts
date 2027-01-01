import type { Trouble } from '../link/lobby';
import { MOST_PLAYERS } from '../link/messages';
import { GOALS_TO_WIN } from '../rules/ball';
import { GOALS_OF_PAINT } from '../rules/paint';
import { HIDE_SECONDS, TAG_MINUTES } from '../rules/tag';
import { COPS_CHOICES, type CopsRules } from '../rules/together';
import { button, choice, h, setting, tile, waitingTile } from './dom';

export type GameKind = 'cops' | 'race' | 'paint' | 'ball' | 'tag' | 'hide';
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
    playing?: GameKind;
    /** Not everybody has said yet whether they play. */
    asking: boolean;
  };
  /** What was chosen for cops and robbers. The screen changes it. */
  readonly rules: CopsRules;
  readonly courses: { id: string; name: string }[];
  open(): void;
  join(code: string): void;
  leave(): void;
  start(game: GameKind, course?: string): void;
  /** Hits that win with paint. The screen changes it. */
  goal: number;
  /** Goals that win with the ball. */
  goals: number;
  /** The computer plays as well, until there are two against two. */
  fill: boolean;
  /** Minutes of tag, and seconds to hide. */
  minutes: number;
  hide: number;
  /** A race in which all cars are as they came, without parts. */
  plain: boolean;
  /** There is an airport on this map. */
  readonly planes: boolean;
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
  /** To the list of games. */
  games(): void;
  play(): void;
}
/** Who is there, and what they could do together. */
export function togetherScreen(together: TogetherView, { back, type, games, play }: Ways) {
  const { phase, trouble, code, players, coming, playing, asking, referee } = together.view(),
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
  const wait =
    players.length < 2
      ? 'when somebody is here'
      : coming
        ? 'in a moment'
        : asking
          ? 'when all have answered'
          : playing && 'after this game';
  return page(
    // The heading stays in sight while the list moves, and somebody may still be typing the number.
    code ? `👥 Room ${code}` : '👥 Play together',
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
      waitingTile('🎮', 'Play a game', games, wait || undefined),
      !!playing && tile('🏳️', 'Stop the game', () => together.stop()),
      tile('👋', referee ? 'Close the room' : 'Leave the room', () => together.leave()),
    ),
    h(
      'small',
      {},
      'Whoever starts a game asks the others, and everybody says yes or no. The city does not wait while you are in a menu. Coins, cars and jobs stay your own.',
    ),
  );
}

/** Each way leads to the choices of one game. */
export type GameWays = Record<GameKind, () => void>;
/** All games for a room, one beside the other. */
export function gamesScreen(together: TogetherView, back: () => void, ways: GameWays) {
  return page(
    '🎮 What shall we play?',
    back,
    h(
      'div',
      { class: 'tiles' },
      // Planes and the stadium are only on the island of Honk City.
      together.planes && tile('⚽', 'Ball in the stadium', ways.ball),
      tile('🙈', 'Hide and seek', ways.hide),
      tile('😈', 'Tag', ways.tag),
      tile('🚓', 'Cops and robbers', ways.cops),
      tile('🏁', 'Race', ways.race),
      together.planes && tile('🎨', 'Paint in the sky', ways.paint),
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

const GRIPS: Record<string, string> = { 1.7: 'Gentle', 1: 'Normal', 0.6: 'Strict' };
/** How cops and robbers goes this time. */
export function copsScreen(together: TogetherView, back: () => void, begin: () => void) {
  const { rules } = together;
  const row = (name: string, key: keyof CopsRules, text: (value: number) => string) =>
    setting(
      name,
      choice(
        COPS_CHOICES[key].map((value) => [value, text(value)] as const),
        () => rules[key],
        (value) => {
          rules[key] = value;
        },
      ),
    );
  return page(
    '🚓 Cops and robbers',
    back,
    h('p', {}, 'One drives away, all others try to stay at the bumper. Everybody is the robber once.'),
    // First of all: on a phone the end of the page is out of sight.
    h(
      'div',
      { class: 'row start' },
      button(
        '🙋 Ask the others',
        () => {
          together.start('cops');
          begin();
        },
        'main',
      ),
    ),
    row('Minutes to get away', 'seconds', (v) => (v ? String(v / 60) : 'As it fits')),
    row('Head start in seconds', 'headStart', String),
    row('The police are', 'grip', (v) => GRIPS[v]),
    row('Extra police cars', 'helpers', (v) => (v ? String(v) : 'None')),
  );
}

/** One is "it", and wants to get rid of that. */
export function tagScreen(together: TogetherView, back: () => void, begin: () => void) {
  return page(
    '😈 Tag',
    back,
    h(
      'p',
      {},
      'One is "it" and has to touch somebody with the car. Then that one is "it". Who was it for the shortest time has won.',
    ),
    h(
      'div',
      { class: 'row start' },
      button(
        '🙋 Ask the others',
        () => {
          together.start('tag');
          begin();
        },
        'main',
      ),
    ),
    setting(
      'Minutes',
      choice(
        [...TAG_MINUTES].sort((a, b) => a - b).map((value) => [value, String(value)] as const),
        () => together.minutes,
        (value) => {
          together.minutes = value;
        },
      ),
    ),
  );
}

/** Everybody hides, and one looks for them. */
export function hideScreen(together: TogetherView, back: () => void, begin: () => void) {
  return page(
    '🙈 Hide and seek',
    back,
    h('p', {}, 'One sees nothing while all others hide. Whoever is found helps to seek. Everybody seeks once.'),
    h(
      'div',
      { class: 'row start' },
      button(
        '🙋 Ask the others',
        () => {
          together.start('hide');
          begin();
        },
        'main',
      ),
    ),
    setting(
      'Seconds to hide',
      choice(
        [...HIDE_SECONDS].sort((a, b) => a - b).map((value) => [value, String(value)] as const),
        () => together.hide,
        (value) => {
          together.hide = value;
        },
      ),
    ),
  );
}

/** Two teams and a ball as large as a car. */
export function ballScreen(together: TogetherView, back: () => void, begin: () => void) {
  return page(
    '⚽ Ball in the stadium',
    back,
    h(
      'p',
      {},
      'Two teams, two goals, and a ball as large as a car. Fast cars are there first, and long ones are good in front of the own goal.',
    ),
    h(
      'div',
      { class: 'row start' },
      button(
        '🙋 Ask the others',
        () => {
          together.start('ball');
          begin();
        },
        'main',
      ),
    ),
    setting(
      'Goals to win',
      choice(
        [...GOALS_TO_WIN].sort((a, b) => a - b).map((value) => [value, String(value)] as const),
        () => together.goals,
        (value) => {
          together.goals = value;
        },
      ),
    ),
    setting(
      'The computer plays too',
      choice(
        [
          [true, 'Until it is two against two'],
          [false, 'No, only we'],
        ] as const,
        () => together.fill,
        (value) => {
          together.fill = value;
        },
      ),
    ),
  );
}

/** Everybody in a plane, and everybody with a paint gun. */
export function paintScreen(together: TogetherView, back: () => void, begin: () => void) {
  return page(
    '🎨 Paint in the sky',
    back,
    h(
      'p',
      {},
      'Everybody gets the plane they have flown last, with a paint gun. Whoever hits the others often enough has won.',
    ),
    h(
      'div',
      { class: 'row start' },
      button(
        '🙋 Ask the others',
        () => {
          together.start('paint');
          begin();
        },
        'main',
      ),
    ),
    setting(
      'Hits to win',
      choice(
        [...GOALS_OF_PAINT].sort((a, b) => a - b).map((value) => [value, String(value)] as const),
        () => together.goal,
        (value) => {
          together.goal = value;
        },
      ),
    ),
  );
}

/** Which course everybody races on. */
export function raceScreen(together: TogetherView, back: () => void, start: () => void) {
  return page(
    '🏁 Which race?',
    back,
    h('p', {}, 'Everybody starts at the same time. Whoever is through all gates first has won.'),
    setting(
      'Tuned cars',
      choice(
        [
          [false, 'Yes, as they are'],
          [true, 'No, all as they came'],
        ] as const,
        () => together.plain,
        (value) => {
          together.plain = value;
        },
      ),
    ),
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
