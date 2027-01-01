import type { MatchState } from '../link/messages';
import { ballGoal } from './ball';
import { COURSES } from './jobs';
import { goalOf } from './paint';
import { hideSeconds, tagMinutes } from './tag';
import { readRules, rulesText } from './together';

/** Every game that several can play. */
export type GameKind = MatchState['game'];

/** What somebody has to know about a game before it begins. How it is played is in `src/game/together/games`. */
export interface GameInfo {
  icon: string;
  /** In the list of games. */
  name: string;
  /** "Do you play …?" */
  asks: string;
  /** What it is about, with what the asker has chosen. */
  about(state: Pick<MatchState, 'rules' | 'course'>): string;
  /** Planes and the stadium are only on the island of Honk City, and not on maps of real places. */
  onlyHonkCity?: boolean;
  /** While the result is shown. */
  over: string;
}
export const GAMES: Record<GameKind, GameInfo> = {
  ball: {
    icon: '⚽',
    name: 'Ball in the stadium',
    asks: 'ball in the stadium',
    about: ({ rules }) =>
      `⚽ Two teams, two goals${rules[1] ? ', and the computer fills up' : ''}. The first team with ${ballGoal(rules)} goals wins.`,
    onlyHonkCity: true,
    over: '⚽ Finished!',
  },
  hide: {
    icon: '🙈',
    name: 'Hide and seek',
    asks: 'hide and seek',
    about: ({ rules }) => `🙈 ${hideSeconds(rules)} seconds to hide. Whoever is found helps to seek.`,
    over: '🙈 Hide and seek',
  },
  tag: {
    icon: '😈',
    name: 'Tag',
    asks: 'tag',
    about: ({ rules }) =>
      `😈 ${tagMinutes(rules)} minutes. Whoever is "it" has to touch somebody. Who was it for the shortest time wins.`,
    over: '😈 Finished!',
  },
  cops: {
    icon: '🚓',
    name: 'Cops and robbers',
    asks: 'cops and robbers',
    about: ({ rules }) => rulesText(readRules(rules)),
    over: '🚨 Cops and robbers',
  },
  race: {
    icon: '🏁',
    name: 'Race',
    asks: 'along',
    about: ({ rules, course }) =>
      `🏁 A race: ${COURSES.find((c) => c.id === course)?.name}${rules[0] ? ', all cars as they came' : ''}`,
    over: '🏁 Finished!',
  },
  paint: {
    icon: '🎨',
    name: 'Paint in the sky',
    asks: 'with paint',
    about: ({ rules }) => `🎨 Everybody in a plane. The first one with ${goalOf(rules)} hits wins.`,
    onlyHonkCity: true,
    over: '🎨 Finished!',
  },
};
/** In this order they are in the list. */
export const GAME_KINDS = Object.keys(GAMES) as GameKind[];
