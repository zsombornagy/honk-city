import type { MatchState } from '../../link/messages';
import type { MovingBody } from '../../world/motion';
import type { Course } from '../jobs';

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
  /** The police of the computer have stopped this one. */
  stopped: boolean;
  /** How often this player has hit others with paint. */
  hits: number;
  /** Drift points on the course of this game. */
  points: number;
  /** 0 is as good as new, and 1 broken down. */
  damage: number;
}
/** What a referee looks at besides the players. */
export interface Scene {
  /** Goals of both teams in the stadium, since ever. */
  goals: readonly number[];
  /** Cars of the computer. */
  bots: readonly { id: number; damage: number }[];
}

/** One thing that can be chosen before a game. Its place in the list is its place in `MatchState.rules`. */
export interface Choice {
  name: string;
  /** What most will want. */
  usual: number;
  /** In the order in which they stand side by side. */
  values: readonly (readonly [value: number, text: string])[];
  /** Somebody who plays alone is not asked, and gets the usual. */
  onlyTogether?: boolean;
}
/** A row of plain numbers to choose from. */
export const numbers = (values: readonly number[]): Choice['values'] =>
  [...values].sort((a, b) => a - b).map((v) => [v, String(v)]);

/** Everything about one game, except how it looks for a player: that is in `src/game/together/games`. */
export interface GameDefinition {
  icon: string;
  /** In the list of games. */
  name: string;
  /** "Do you play …?" */
  asks: string;
  /** How it goes, for the screen where it is chosen. */
  how: string;
  /** The same in short for whoever is asked, with what the asker has chosen. */
  about(state: Pick<MatchState, 'rules' | 'course'>): string;
  /** While the result is shown. */
  over: string;
  /** Planes and the stadium are only on the island of Honk City, and not on maps of real places. */
  onlyHonkCity?: boolean;
  /** It begins in a street that is picked by chance. */
  inStreet?: boolean;
  choices: readonly Choice[];
  /** One of these has to be chosen as well. */
  courses?: readonly Course[];
  /** Somebody may play it alone, against the computer or against the clock. */
  alone?: boolean;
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

/** Numbers in `MatchState.rules`. */
const RULES = 4;
/** What was chosen. Another computer may ask for anything, and gets the usual then. */
export const readChoices = (choices: readonly Choice[], wanted: readonly number[]): number[] =>
  Array.from({ length: RULES }, (_, i) => {
    const choice = choices[i];
    if (!choice) return 0;
    return choice.values.some(([v]) => v === wanted[i]) ? wanted[i] : choice.usual;
  });

/** Says what happens in one game. What is the same in all of them, such as asking, waiting and ending, is in `Match`, see `together.ts`. Everything that the players have to know is in `state`. */
export abstract class GameReferee {
  constructor(
    protected readonly state: MatchState,
    private readonly street: () => number,
  ) {}

  /** It is decided who plays. */
  begin() {}
  /** In every look before the start: what was counted until now does not belong to the game. */
  remember(_all: readonly Contender[], _scene: Scene) {}
  /** What the clock shows at the start: nothing when it goes up. */
  get clock() {
    return 0;
  }
  /** One look at everybody while it is played. */
  abstract look(dt: number, all: readonly Contender[], scene: Scene): void;
  /** Somebody begins each round, and it goes on with the next one when they leave. */
  get turns() {
    return false;
  }
  /** The result was shown long enough. */
  next() {
    this.stop();
  }
  /** Those who are left can still play against each other. */
  get enough() {
    return true;
  }
  /** With fewer players than this it is no game any more. Usually that depends on how many have begun. */
  get least(): number | undefined {
    return undefined;
  }
  /** There are not enough of them any more. */
  abandoned(_dt: number, _all: readonly Contender[]) {
    this.stop();
  }
  /** Somebody leaves, with so many gates and points: both from the same moment, and maybe newer than the list. */
  left(_id: number, _gates: number, _points: number) {}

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
