import type { MatchState } from '../../link/messages';
import { BEATEN_COINS, type Contender, type GameDefinition, GameReferee, numbers, oneOf } from './game';

/** Hits that win the game: the first is what most will want. */
export const GOALS_OF_PAINT = [10, 5, 20] as const;
export const goalOf = ([goal]: readonly number[]): number => oneOf(GOALS_OF_PAINT, goal);
/** It ends after so many seconds, also when nobody has hit anybody ten times. */
export const LONGEST_PAINT = 600;

/**
 * The first one who has hit others so many times has won. What counts is how often one hits and not how often one is hit: so it works for two and for four,
 * and nobody is out and has to watch.
 */
class PaintReferee extends GameReferee {
  /** Hits of everybody before the game began. */
  private readonly before = new Map<number, number>();

  override remember(all: readonly Contender[]) {
    for (const c of all) this.before.set(c.id, c.hits);
  }
  look(dt: number, all: readonly Contender[]) {
    const { state } = this;
    state.clock += dt;
    state.list = all
      .map((c): [number, number] => [c.id, Math.max(0, c.hits - (this.before.get(c.id) ?? c.hits))])
      .sort((a, b) => b[1] - a[1]);
    if (state.list[0]?.[1] >= goalOf(state.rules) || state.clock > LONGEST_PAINT) this.over();
  }
}

/** Who has hit others most often, if anybody has. */
export const paintWinner = ({ list }: MatchState): number | undefined => (list[0]?.[1] ? list[0][0] : undefined);
/** The place in a game with paint, from 1. Nobody who has not hit anybody is the first. */
export function paintPlace({ list }: MatchState, who: number): number | undefined {
  const own = list.find(([id]) => id === who);
  return own && (own[1] ? 1 + list.filter(([, hits]) => hits > own[1]).length : list.length);
}

export const PAINT: GameDefinition = {
  icon: '🎨',
  name: 'Paint in the sky',
  asks: 'with paint',
  how: 'Everybody gets the plane they have flown last, with a paint gun. Whoever hits the others often enough has won.',
  about: ({ rules }) => `🎨 Everybody in a plane. The first one with ${goalOf(rules)} hits wins.`,
  over: '🎨 Finished!',
  onlyHonkCity: true,
  choices: [{ name: 'Hits to win', usual: GOALS_OF_PAINT[0], values: numbers(GOALS_OF_PAINT) }],
  prize: (state, me) => (paintPlace(state, me) === 1 ? (state.players.length - 1) * BEATEN_COINS : 0),
  referee: PaintReferee,
};
