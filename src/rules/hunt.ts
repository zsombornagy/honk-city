import type { Stats } from './save';

/** A chase against the clock, started in the menu. How long it may take, in minutes. */
export const HUNT_MINUTES = [1, 2, 3, 5, 10, 15];

/** How much the police want somebody. Each level has all that the one before has. */
export interface Level {
  /** Seconds after which it begins. */
  from: number;
  /** Cars that chase. */
  cars: number;
  /** How fast and how hard they drive, 1 is as usual. */
  eager: number;
  /** Seconds from one surprise on the road to the next. Nothing for none at all. */
  surprise?: number;
  /** Strips with spikes, and not only cars across the road. */
  spikes?: boolean;
  /** A helicopter with a searchlight. */
  helicopter?: boolean;
  /** Coins for each minute. */
  pays: number;
  /** What is said when it begins. */
  says: string;
}
/** The first two and a half minutes are as they have always been, apart from the road blocks. How hard all of it is, `tests/huntRobot.test.ts` measures. */
export const LEVELS: readonly Level[] = [
  { from: 0, cars: 1, eager: 1, pays: 10, says: '' },
  { from: 18, cars: 2, eager: 1, pays: 12, says: 'A second car joins in.' },
  { from: 60, cars: 3, eager: 1, surprise: 26, pays: 16, says: 'Three cars, and road blocks.' },
  {
    from: 150,
    cars: 4,
    eager: 1.12,
    surprise: 20,
    spikes: true,
    pays: 20,
    says: 'Faster cars, and spikes on the road!',
  },
  {
    ...{ from: 270, cars: 4, eager: 1.2, surprise: 16, spikes: true, helicopter: true, pays: 26 },
    says: 'A helicopter! Its light finds you, but not under a roof.',
  },
];
/** From 1 to 5, after so many seconds of a chase. */
export const levelAt = (seconds: number) => LEVELS.filter(({ from }) => seconds >= from).length || 1;
/** "★★★☆☆" */
export const starsOf = (level: number) => '★'.repeat(level) + '☆'.repeat(Math.max(0, LEVELS.length - level));

/** What so many seconds are worth: the longer somebody gets away, the more each minute brings. */
const worth = (seconds: number) =>
  LEVELS.reduce((sum, { from, pays }, i) => {
    const until = Math.min(seconds, LEVELS[i + 1]?.from ?? Infinity);
    return sum + (Math.max(0, until - from) / 60) * pays;
  }, 0);
const inFives = (coins: number) => Math.round(coins / 5) * 5;
/** Coins for a chase that was won. A minute pays about as much as a minute of delivering pizzas, and later more. */
export const huntReward = (minutes: number) => inFives(worth(minutes * 60));
/** Coins for a chase without an end. Less than for one with a clock, because there nobody can lose them. */
export const runReward = (seconds: number) => (seconds < 30 ? 0 : inFives(worth(seconds) * 0.6));

/** The clock ran out and nobody has caught the player. Returns the coins. */
export function winHunt(stats: Stats, minutes: number): number {
  stats.hunts++;
  stats.escapes++;
  stats.longestHunt = Math.max(stats.longestHunt, minutes);
  return huntReward(minutes);
}
/** For each whole minute of a chase that was lost. */
const COMFORT = 3;
/** Coins for somebody who was caught after so many seconds: trying costs nothing. */
export const comfort = (seconds: number) => Math.floor(seconds / 60) * COMFORT;
