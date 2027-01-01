import type { MatchState } from '../../../link/messages';
import type { GameKind } from '../../../rules/games';
import type { Stand } from '../../../world/plan';
import { BallGame } from './ballGame';
import { CopsGame } from './copsGame';
import { DerbyGame } from './derbyGame';
import type { GameView, Seat } from './game';
import { HideGame } from './hideGame';
import { PaintGame } from './paintGame';
import { RaceGame } from './raceGame';
import { TagGame } from './tagGame';

export type { BotScene, GameView, MatchWorld, Question, Seat } from './game';
/** A new game needs a line here, one in `GAMES` (`rules/games.ts`), and a referee who knows its rules. */
export const VIEWS: Record<GameKind, new (seat: Seat) => GameView> = {
  ball: BallGame,
  derby: DerbyGame,
  hide: HideGame,
  tag: TagGame,
  cops: CopsGame,
  race: RaceGame,
  paint: PaintGame,
};
/** Where somebody stands at the start of a game: everybody has a place of their own. */
export const startPlace = (state: MatchState, me: number): Stand | undefined =>
  new VIEWS[state.game]({ world: { me } } as Seat).place(state);
