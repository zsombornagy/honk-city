import type { MatchState } from '../../link/messages';

/**
 * The place of somebody in a list of seconds, from 1. The referee looks ten times a second, so two who are through between two looks share the better
 * place, and nobody is ahead because of a lower number. Undefined for those who are not in it.
 */
export function placeOf({ list }: MatchState, who: number): number | undefined {
  const own = list.find(([id]) => id === who);
  return own && 1 + list.filter(([, seconds]) => seconds < own[1]).length;
}
/** The same for points, where more is better. Whoever has none is not the first. */
export function placeByMost({ list }: MatchState, who: number): number | undefined {
  const own = list.find(([id]) => id === who);
  return own && (own[1] ? 1 + list.filter(([, points]) => points > own[1]).length : list.length);
}
/** "2nd" */
export const placeText = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`;
