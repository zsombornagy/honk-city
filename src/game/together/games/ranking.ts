import { clockText } from '../../../core/text';
import type { MatchState } from '../../../link/messages';
import { placeOf } from '../../../rules/games/places';

/** "1. You 1:02 · 2. The Red Bean 1:09" */
export const ranking = (state: MatchState, nameOf: (id: number) => string) =>
  state.list
    .map(([who, seconds]) => `${placeOf(state, who)}. ${nameOf(who)} ${clockText(Math.round(seconds))}`)
    .join(' · ');
