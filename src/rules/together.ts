import type { MatchState } from '../link/messages';
import { GAMES } from './games';
import { type Contender, type GameReferee, READY, readChoices, type Scene } from './games/game';

/** So many seconds everybody has time to say yes or no. Who says nothing does not play. */
export const ASKED = 20;

/**
 * The referee of a game that several computers play. It looks at where everybody is, keeps the clock and says who has won. All of it is in
 * `state`, which is sent to everybody as it is. Here is what all games have in common: asking, waiting for the start, and what happens when somebody leaves.
 * The rules of each game are in `games/`.
 */
export class Match {
  readonly state: MatchState;
  private readonly rules: GameReferee;
  /** Somebody who has begun alone may also end alone. Everybody else needs others. */
  private readonly least: number;

  /** `street` picks where a round begins, if the game needs a street. With an `asker` the others have to say yes first. */
  constructor(
    id: number,
    game: MatchState['game'],
    players: readonly number[],
    street: () => number,
    course = '',
    cars: MatchState['cars'] = [],
    { asker, rules = [] }: { asker?: number; rules?: readonly number[] } = {},
  ) {
    // In the order of their numbers, because the next robber is the next number.
    const all = [...players].sort((a, b) => a - b),
      { inStreet, choices, referee } = GAMES[game];
    this.state = {
      kind: 'match',
      id,
      game,
      phase: 'ask',
      asker: asker ?? all[0],
      yes: asker === undefined ? all : [asker],
      rules: readChoices(choices, rules),
      found: [],
      teams: [],
      score: [],
      round: 0,
      clock: ASKED,
      total: 0,
      players: all,
      robber: all[0],
      held: 0,
      result: '',
      place: inStreet ? street() : 0,
      course,
      cars,
      list: [],
    };
    this.rules = new referee(this.state, street);
    this.least = Math.min(2, all.length);
    if (asker === undefined || all.length < 2) this.begin();
  }
  /** Everybody who wants to play is known. */
  private begin() {
    const { state } = this;
    Object.assign(state, { phase: 'ready', clock: READY, robber: state.players[0] });
    this.rules.begin();
  }
  /** Somebody says whether they play. Later answers change nothing, and neither does one to an older question. */
  answer(id: number, plays: boolean, about: number) {
    const { state } = this;
    if (state.phase !== 'ask' || state.id !== about || !state.players.includes(id) || state.yes.includes(id)) return;
    if (plays) state.yes = [...state.yes, id];
    else state.players = state.players.filter((p) => p !== id);
  }
  /** Until it is decided who plays. */
  private ask(dt: number) {
    const { state } = this;
    state.clock -= dt;
    state.yes = state.yes.filter((id) => state.players.includes(id));
    const wanted = state.yes.includes(state.asker) && state.players.length > 1;
    if (wanted && state.clock > 0 && state.yes.length < state.players.length) return;
    state.players = [...state.yes].sort((a, b) => a - b);
    if (wanted && state.players.length > 1) this.begin();
    else {
      state.result = 'nobody';
      this.stop();
    }
  }
  get ended() {
    return this.state.phase === 'ended';
  }
  stop() {
    this.rules.stop();
  }
  /** Somebody leaves with so many gates and points. */
  left(id: number, gates: number, points: number) {
    this.rules.left(id, gates, points);
  }

  update(dt: number, everybody: readonly Contender[], { goals = [0, 0], bots = [] }: Partial<Scene> = {}) {
    const { state, rules } = this,
      scene = { goals, bots };
    if (this.ended) return;
    state.players = state.players.filter((id) => everybody.some((c) => c.id === id));
    if (state.phase === 'ask') {
      this.ask(dt);
      return;
    }
    const all = everybody.filter((c) => state.players.includes(c.id));
    if (state.phase === 'over') {
      state.clock -= dt;
      if (state.clock <= 0) rules.next();
      // A result is still shown to somebody who is left alone. Before that there is no game without others.
    } else if (state.players.length < (rules.least ?? this.least) || !rules.enough) rules.abandoned(dt, all);
    else if (rules.turns && !state.players.includes(state.robber)) rules.next();
    else if (state.phase === 'run') rules.look(dt, all, scene);
    else this.wait(dt, all, scene);
  }
  /** Everybody is at the start. */
  private wait(dt: number, all: readonly Contender[], scene: Scene) {
    const { state, rules } = this;
    state.clock -= dt;
    rules.remember(all, scene);
    if (state.clock > 0) return;
    state.phase = 'run';
    state.clock = rules.clock;
  }
}

/** What a round that is over pays to one of the players. */
export const prize = (state: MatchState, me: number): number =>
  state.players.includes(me) ? GAMES[state.game].prize(state, me) : 0;
