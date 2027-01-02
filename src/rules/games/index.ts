import { BALL } from './ball';
import { COPS } from './cops';
import { DERBY } from './derby';
import { DRIFT } from './drift';
import type { GameDefinition, GameKind } from './game';
import { GANG } from './gang';
import { HIDE } from './hide';
import { PAINT } from './paint';
import { RACE } from './race';
import { TAG } from './tag';

export type { Choice, Contender, GameDefinition, GameKind, Scene } from './game';
export { readChoices } from './game';
/** All games, in the order of the menu. A new one needs a file here and a line in this list, and one in `src/game/together/games` for what a player sees. */
export const GAMES: Record<GameKind, GameDefinition> = {
  ball: BALL,
  derby: DERBY,
  hide: HIDE,
  tag: TAG,
  cops: COPS,
  gang: GANG,
  race: RACE,
  drift: DRIFT,
  paint: PAINT,
};
export const GAME_KINDS = Object.keys(GAMES) as GameKind[];
