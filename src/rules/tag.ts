import type { MatchState } from '../link/messages';

/** Tag, and hide and seek: two games for which one needs nothing but cars and a city. */

/** Minutes of tag, and seconds to hide. The first of each is what most will want. */
export const TAG_MINUTES = [3, 2, 5] as const,
  HIDE_SECONDS = [45, 30, 75] as const;
const oneOf = <T extends number>(all: readonly T[], v: number | undefined): T => all.find((a) => a === v) ?? all[0];
/** What another computer has asked for, if that is one of the choices. */
export const tagMinutes = ([v]: readonly number[]) => oneOf(TAG_MINUTES, v);
export const hideSeconds = ([v]: readonly number[]) => oneOf(HIDE_SECONDS, v);

/** Two cars that are so near, in metres, have touched. They bounce off each other, and nobody sees a hand's breadth. */
export const TOUCH = 0.9;
/** Seconds in which whoever was just tagged cannot tag anybody: or the same two would do it to and fro. */
export const SAFE = 3;
/** Seconds that "it" waits at the start. */
export const HEAD_START = 3;

/** Seconds to look for everybody. */
export const SEEK = 210;
/** So near, in metres, a seeker has found somebody, and it takes so many seconds: nobody is found by a car that races past. */
export const FOUND = 10,
  LOOK = 0.5;
/** Whoever hides further away from the start than this, in metres, can be seen on the map. */
export const AREA = 230;
/** Seconds between two honks of everybody who is hidden. The seekers hear from where they come. */
export const HONK_EVERY = 25;

/** In hide and seek: there is still time to hide, and the seeker sees nothing. */
export const hiding = ({ game, phase, clock }: MatchState): boolean =>
  game === 'hide' && phase === 'run' && clock > SEEK;
/** Whether somebody looks for the others: who began, and everybody who was found. */
export const seeks = ({ robber, found }: MatchState, id: number): boolean => id === robber || found.includes(id);
