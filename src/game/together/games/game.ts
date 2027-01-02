import type { CarState, MatchState } from '../../../link/messages';
import type { BallState } from '../../../rules/ball';
import type { Move } from '../../../rules/ballPlayer';
import type { Contender } from '../../../rules/games/game';
import type { Point, Stand } from '../../../world/plan';
import type { GameContext } from '../../context';
import type { JobDirector } from '../../jobDirector';
import type { PlayerCar } from '../../playerCar';
import type { BotAt, BotSeat } from '../botCars';

export interface Question {
  title: string;
  text: string;
  answer(plays: boolean): void;
}
/** Police of the computer for one player: how many, and when they come. `stops`: they decide by themselves when they have somebody. `since`: so long it has been going on already. */
export interface Helpers {
  cars: number;
  headStart: number;
  stops?: boolean;
  since?: number;
}
/** What the games need from everything around them. */
export interface MatchWorld {
  readonly me: number;
  /** Everybody, also this player. */
  readonly contenders: Contender[];
  nameOf(id: number): string;
  stateOf(id: number): (Point & { y: number } & Pick<CarState, 'paused'>) | undefined;
  /** Every police car that is after this player, also those of the computer. */
  police(): Point[];
  /** Out of every menu, job, plane and chase, and to this place. With `flying` into a plane that waits there in the air. */
  gather(place: Stand, flying: boolean): void;
  /** Shows a question with two answers, or takes it away when it is too late for one. */
  ask(question?: Question): void;
  /** The horn of this car, also when nobody presses it. */
  honk(): void;
  /** Police cars of the computer come after this player, or drive home. */
  help(wanted?: Helpers): void;
  /** How it stands between this player and the police of the computer. */
  readonly chase: { caught: number; found: number; level: number; arrest?: unknown };
}
/** Whom the cars of the computer see. */
export interface BotScene {
  ball: BallState;
  /** Players of this game. */
  people: readonly (Point & { id: number; vx: number; vz: number; speed: number; damage: number })[];
  bots: readonly BotAt[];
}
/** What the referee has to know from the computer of a player. */
export type Progress = Pick<CarState, 'gates' | 'ahead' | 'points' | 'stopped'>;
export const STANDS: Progress = { gates: 0, ahead: 0, points: 0, stopped: false };
/** Where a player sits: everything that a game can reach from there. */
export interface Seat {
  game: GameContext;
  player: PlayerCar;
  jobs: JobDirector;
  world: MatchWorld;
}

/**
 * One game, as it is seen by one of its players: what stands in the display, what is said at the start and at the end, and what is special about it. The rules are with the
 * referee (`rules/together.ts`), and what is the same in every game is in `matchPlay.ts`. There is a new one for every match, so it may remember what it likes.
 */
export abstract class GameView {
  constructor(protected readonly seat: Seat) {}

  /** Where this player stands at the start. */
  abstract place(state: MatchState): Stand | undefined;
  /** Everybody is at the start of a round. */
  abstract announce(state: MatchState): void;
  /** In every frame of the game. */
  abstract show(state: MatchState, dt: number): void;
  /** What is said when it is over. `more` is what it has brought, such as " +25 coins". */
  abstract tell(state: MatchState, more: string): void;

  /** Over the roof of a car, and on the map. */
  badge(_state: MatchState, _id: number): string {
    return '';
  }
  /** Before the start, when that is not the one of the game. */
  icon(_state: MatchState): string | undefined {
    return undefined;
  }
  /** Below "Start in 3". */
  ready(_state: MatchState): string {
    return 'Ready …';
  }
  /** Out with all parts of the tuning shop. */
  plain(_state: MatchState): boolean {
    return false;
  }
  get flies(): boolean {
    return false;
  }
  /** Everybody may go. */
  go(_state: MatchState) {}
  /** This player still has to wait, although the game has begun. */
  holds(_state: MatchState): boolean {
    return false;
  }
  /** Somebody is hidden, and may not be seen on the map or over the roofs. */
  hides(_state: MatchState, _id: number): boolean {
    return false;
  }
  /** A hit with paint counts, by this one on this player. */
  paintCounts(_state: MatchState, _id: number): boolean {
    return true;
  }
  /** Somebody else has a hand on the car already. */
  held(_state: MatchState): boolean {
    return false;
  }
  /** Written over everything, for somebody who may see nothing yet. */
  curtain(_state: MatchState): string {
    return '';
  }
  /** Police cars of the computer that this player needs now. */
  helpers(_state: MatchState): Helpers | undefined {
    return undefined;
  }
  /** Cars that the computer drives in this game. */
  bots(_state: MatchState): BotSeat[] {
    return [];
  }
  /** What one of them does now. Only the computer that leads asks. */
  drive(_state: MatchState, bot: BotAt, _scene: BotScene): Move {
    return { to: bot, speed: 0 };
  }
  /** Hits break cars, also in the stadium. */
  get fights(): boolean {
    return false;
  }
  /** How far this player is, for the referee. */
  get progress(): Progress {
    return STANDS;
  }
  /** The result is shown: nothing of the game itself is needed any more. */
  rest() {}
  /** It is over, or this player has left. `before` is how it stood. */
  end(_before?: MatchState) {}

  protected get hud() {
    return this.seat.game.hud;
  }
  protected get sound() {
    return this.seat.game.sound;
  }
  protected get me() {
    return this.seat.world.me;
  }
  /** "You", or "The Red Bean". */
  protected nameOf(id: number) {
    return id === this.me ? 'You' : `The ${this.seat.world.nameOf(id)}`;
  }
  /** In the middle of a sentence: "Red Bean". */
  protected robber(state: MatchState) {
    return this.seat.world.nameOf(state.robber);
  }
}
