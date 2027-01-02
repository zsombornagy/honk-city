import type { MatchState } from '../../../link/messages';
import type { GameKind } from '../../../rules/games';
import type { Stand } from '../../../world/plan';
import { BallGame } from './ballGame';
import { CopsGame } from './copsGame';
import { DerbyGame } from './derbyGame';
import { DriftGame } from './driftGame';
import type { GameView, Seat } from './game';
import { GangGame } from './gangGame';
import { HideGame } from './hideGame';
import { PaintGame } from './paintGame';
import { RaceGame } from './raceGame';
import { TagGame } from './tagGame';

export type { BotScene, GameView, MatchWorld, Progress, Question, Seat } from './game';
export { STANDS } from './game';
/** A new game needs a line here, one in `GAMES` (`rules/games.ts`), and a referee who knows its rules. */
export const VIEWS: Record<GameKind, new (seat: Seat) => GameView> = {
  ball: BallGame,
  derby: DerbyGame,
  hide: HideGame,
  tag: TagGame,
  cops: CopsGame,
  gang: GangGame,
  race: RaceGame,
  drift: DriftGame,
  paint: PaintGame,
};
/** Where somebody stands at the start of a game: everybody has a place of their own. */
export const startPlace = (state: MatchState, me: number): Stand | undefined =>
  new VIEWS[state.game]({ world: { me } } as Seat).place(state);
