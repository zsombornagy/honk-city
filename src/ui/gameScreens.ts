import { type Choice, GAME_KINDS, GAMES, type GameKind } from '../rules/games';
import { button, choice, h, setting, tile } from './dom';
import { page } from './page';

/** What the menu knows about the games. */
export interface GamesView {
  /** There is an airport and a stadium on this map. */
  readonly honkCity: boolean;
  /** Several computers can play in one world here. */
  readonly rooms: boolean;
  /** Those to choose from, for a game that is played on one. */
  coursesOf(kind: GameKind): { id: string; name: string }[] | undefined;
  /** Everybody else in the room. */
  readonly others: { id: number; icon: string; name: string }[];
  /** Why no game can begin now, if there is a reason. */
  readonly busy: string | undefined;
  /** What was chosen last. The screens change it. */
  readonly chosen: Record<GameKind, number[]>;
  /** `without` are those who go on driving around and are not asked. */
  start(game: GameKind, course?: string, without?: number[]): void;
}
/** Where the buttons lead. */
export interface GameWays {
  back(): void;
  /** Out of the menu: the game begins, or the others are asked. Before that somebody may have to give up a job. */
  begin(start: () => void): void;
  /** To the screen for playing with others. */
  room(): void;
}
export interface ListWays extends GameWays {
  game(kind: GameKind): void;
  /** The police of the computer. */
  chase(): void;
}

/** "1 to 4 players" */
const howMany = (kind: GameKind) => (GAMES[kind].alone ? '1 to 4 players' : '2 to 4 players');
/** All games, for one or for several. First of all those that one can play alone. */
export function gamesScreen(games: GamesView, { back, game, chase }: ListWays, closed?: string) {
  const all = GAME_KINDS.filter((kind) => games.honkCity || !GAMES[kind].onlyHonkCity),
    tileOf = (kind: GameKind) => {
      const { icon, name } = GAMES[kind],
        it = tile(icon, name, () => game(kind));
      it.append(h('small', {}, ` ${howMany(kind)}`));
      return it;
    },
    police = tile('🚨', 'Police chase', chase, closed);
  if (!closed) police.append(h('small', {}, ' 1 player'));
  return page(
    '🎲 What shall we play?',
    back,
    h(
      'div',
      { class: 'tiles' },
      ...all.filter((kind) => GAMES[kind].alone).map(tileOf),
      police,
      ...(games.rooms ? all.filter((kind) => !GAMES[kind].alone).map(tileOf) : []),
    ),
  );
}

const choiceOf = ({ name, values }: Choice, rules: number[], at: number) =>
  setting(
    name,
    choice(
      values,
      () => rules[at],
      (value) => {
        rules[at] = value;
      },
    ),
  );
/** One game: who plays, how, and go. */
/** `without` is kept outside: the screen is drawn again when somebody comes or leaves. */
export function gameScreen(
  kind: GameKind,
  games: GamesView,
  { back, begin: go, room }: GameWays,
  without: Set<number>,
) {
  const { icon, name, how, alone, choices } = GAMES[kind],
    { others, busy } = games,
    /** Only for those who are not alone. */
    together: HTMLElement[] = [],
    starts: HTMLElement[] = [],
    nobody = () => others.every(({ id }) => without.has(id)),
    begin = (course?: string) => () => {
      if (games.busy || (!alone && nobody())) return;
      go(() => games.start(kind, course, [...without]));
    },
    /** One button for each course, and what is said when nobody is left to play with. */
    cards: HTMLButtonElement[] = [],
    lonely = h('p', { role: 'status' }, 'Choose somebody first'),
    draw = () => {
      const only = nobody();
      for (const b of cards) b.disabled = !alone && only;
      lonely.classList.toggle('hidden', !!alone || !only || !cards.length);
      for (const e of together) e.classList.toggle('hidden', only);
      for (const b of starts)
        b.textContent = only ? (alone ? '🏁 Start' : 'Choose somebody first') : '🙋 Ask the others';
    };
  if (!alone && !others.length)
    return page(
      `${icon} ${name}`,
      back,
      h('p', {}, how),
      h('p', {}, 'This game needs somebody else, on another computer in the same Wi-Fi.'),
      h('div', { class: 'row start' }, button('👥 Play together', room, 'main')),
    );
  const rows = choices.map((c, i) => {
    const row = choiceOf(c, games.chosen[kind], i);
    if (c.onlyTogether) together.push(row);
    return row;
  });
  const start = button('', begin(), 'main');
  // With a race the button is the course.
  const courses = games.coursesOf(kind);
  if (!courses) starts.push(start);
  else if (!busy)
    for (const { id, name } of courses)
      cards.push(h('button', { class: 'btn card', onclick: begin(id) }, h('b', {}, name)));
  const screen = page(
    `${icon} ${name}`,
    back,
    h('p', {}, how),
    !!busy && h('p', { role: 'status' }, busy),
    // First of all: on a phone the end of the page is out of sight.
    !busy && !courses && h('div', { class: 'row start' }, start),
    !!others.length && setting('Who plays?', whoPlays(others, without, draw)),
    ...rows,
    lonely,
    !busy && !!courses && h('div', { class: 'cards start' }, ...cards),
  );
  draw();
  return screen;
}
/** Everybody is in at first. Whoever is out is not asked, and drives around as before. */
function whoPlays(others: GamesView['others'], without: Set<number>, changed: () => void) {
  return h(
    'div',
    { class: 'row' },
    h('button', { class: 'btn on', disabled: true }, '🚗 You'),
    ...others.map(({ id, icon, name }) => {
      const b = button(
          '',
          () => {
            if (!without.delete(id)) without.add(id);
            draw();
            changed();
          },
          'who',
        ),
        draw = () => {
          const plays = !without.has(id);
          b.textContent = `${plays ? icon : '🚫'} ${name}`;
          b.setAttribute('aria-pressed', String(plays));
          b.classList.toggle('on', plays);
        };
      draw();
      return b;
    }),
  );
}
