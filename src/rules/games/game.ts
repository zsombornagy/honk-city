import type { MatchState } from '../../link/messages';
import type { MovingBody } from '../../world/motion';

/** Every game that several can play. */
export type GameKind = MatchState['game'];

/** What the referee knows about somebody who plays. */
export interface Contender {
  id: number;
  /** The model and the paint: that is the name of a player. */
  car: string;
  paint: number;
  /** The whole car, from nose to tail. */
  body: MovingBody;
  /** m/s */
  speed: number;
  paused: boolean;
  /** How often the car was in the water. */
  swims: number;
  gates: number;
  /** Metres to the next gate. */
  ahead: number;
  /** Police cars of the computer at the bumper. */
  grabbed: number;
  /** How often this player has hit others with paint. */
  hits: number;
}

/** Everything about one game, except how it looks for a player: that is in `src/game/together/games`. */
export interface GameDefinition {
  icon: string;
  /** In the list of games. */
  name: string;
  /** "Do you play …?" */
  asks: string;
  /** What it is about, with what the asker has chosen. */
  about(state: Pick<MatchState, 'rules' | 'course'>): string;
  /** While the result is shown. */
  over: string;
  /** Planes and the stadium are only on the island of Honk City, and not on maps of real places. */
  onlyHonkCity?: boolean;
  /** It begins in a street that is picked by chance. */
  inStreet?: boolean;
  /** What was chosen, as four numbers. Another computer may ask for anything, and gets the usual then. */
  read(wanted: readonly number[]): number[];
  /** Coins for one of the players when a round is over. */
  prize(state: MatchState, me: number): number;
  referee: new (state: MatchState, street: () => number) => GameReferee;
}

/** Seconds at the start before everybody may go, and seconds in which the result is shown. */
export const READY = 5,
  SHOWN = 8;
/** Coins for everybody who was beaten. */
export const BEATEN_COINS = 15;
/** Metres: a car on the bridge does not touch anybody below it. */
export const LEVEL = 4;
export const short = (v: number) => Math.round(v * 100) / 100;
/** One of the choices, or the first of them. */
export const oneOf = <T extends number>(all: readonly T[], v: number | undefined): T =>
  all.find((a) => a === v) ?? all[0];

/** Says what happens in one game. What is the same in all of them, such as asking, waiting and ending, is in `Match`, see `together.ts`. Everything that the players have to know is in `state`. */
export abstract class GameReferee {
  constructor(
    protected readonly state: MatchState,
    private readonly street: () => number,
  ) {}

  /** It is decided who plays. */
  begin() {}
  /** In every look before the start: what was counted until now does not belong to the game. */
  remember(_all: readonly Contender[], _goals: readonly number[]) {}
  /** What the clock shows at the start: nothing when it goes up. */
  get clock() {
    return 0;
  }
  /** One look at everybody while it is played. */
  abstract look(dt: number, all: readonly Contender[], goals: readonly number[]): void;
  /** Somebody begins each round, and it goes on with the next one when they leave. */
  get turns() {
    return false;
  }
  /** The result was shown long enough. */
  next() {
    this.stop();
  }
  /** Nobody plays alone. */
  get enough() {
    return this.state.players.length > 1;
  }
  /** There are not enough of them any more. */
  abandoned(_dt: number, _all: readonly Contender[]) {
    this.stop();
  }
  /** Somebody leaves, with so many gates. */
  left(_id: number, _gates: number) {}

  stop() {
    this.state.phase = 'ended';
  }
  protected over(more: Partial<MatchState> = {}) {
    Object.assign(this.state, { phase: 'over', clock: SHOWN }, more);
  }
  /** Whose turn it is after this one. Everybody has one. */
  protected get following(): number | undefined {
    const { players, robber } = this.state;
    return players.length > 1 ? players.find((id) => id > robber) : undefined;
  }
  /** Each round begins somewhere else. */
  protected move() {
    this.state.place = this.street();
  }
}
