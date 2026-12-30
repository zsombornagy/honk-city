import type { Stats } from './save';

/** A chase against the clock, started in the menu. How long it may take, in minutes. */
export const HUNT_MINUTES = [1, 2, 3, 5, 10, 15];
/** For each whole minute of a chase that was lost. */
const COMFORT = 3;

/** Coins for a chase that was won. A minute pays about as much as a minute of delivering pizzas. */
export const huntReward = (minutes: number) => Math.round((minutes * 12) / 5) * 5;

/** The clock ran out and nobody has caught the player. Returns the coins. */
export function winHunt(stats: Stats, minutes: number): number {
  stats.hunts++;
  stats.escapes++;
  stats.longestHunt = Math.max(stats.longestHunt, minutes);
  return huntReward(minutes);
}
/** Coins for somebody who was caught after so many seconds: trying costs nothing. */
export const comfort = (seconds: number) => Math.floor(seconds / 60) * COMFORT;
