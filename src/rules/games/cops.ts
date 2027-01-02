import { clamp } from '../../core/math';
import type { MatchState } from '../../link/messages';
import { gapBetween } from '../../world/motion';
import { type Contender, type GameDefinition, GameReferee, LEVEL, numbers, READY } from './game';

/** What somebody can choose about cops and robbers before it begins. */
export interface CopsRules {
  /** To get away. 0 is what fits the number of police cars. */
  seconds: number;
  /** Seconds that the police wait at the start. */
  headStart: number;
  /** How long the police have to hold the robber: 1 is as usual, more is easier for the robber. */
  grip: number;
  /** Police cars that the computer drives. */
  helpers: number;
}
/** Everything that can be chosen. Another computer may ask for anything, and gets the usual then. */
export const COPS_CHOICES: { readonly [K in keyof CopsRules]: readonly number[] } = {
  seconds: [0, 60, 120, 180, 300],
  headStart: [3, 10, 20],
  grip: [1.7, 1, 0.6],
  // Five: as many as the stars say, with road blocks and all that.
  helpers: [0, 1, 2, 3, 5],
};
export const USUAL: CopsRules = { seconds: 0, headStart: 3, grip: 1, helpers: 0 };
const RULE_NAMES = ['seconds', 'headStart', 'grip', 'helpers'] as const;
/** As a row of numbers, for a message. */
export const packRules = (rules: CopsRules): number[] => RULE_NAMES.map((name) => rules[name]);
export const readRules = (row: readonly number[]): CopsRules =>
  Object.fromEntries(
    RULE_NAMES.map((name, i) => [name, COPS_CHOICES[name].includes(row[i]) ? row[i] : USUAL[name]]),
  ) as unknown as CopsRules;
/** "3 minutes · 10 seconds head start · 2 extra police cars" */
export function rulesText({ seconds, headStart, grip, helpers }: CopsRules): string {
  const minutes = seconds / 60;
  return [
    seconds ? `${minutes} minute${minutes === 1 ? '' : 's'}` : 'As long as fits',
    `${headStart} seconds head start`,
    grip > 1 && 'gentle police',
    grip < 1 && 'strict police',
    helpers === 5
      ? 'police with up to five stars'
      : helpers && `${helpers} extra police car${helpers === 1 ? '' : 's'}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Seconds that a robber has to get away from one, two or three police cars: against more of them it is harder. */
export const GET_AWAY = [180, 120, 90],
  BY_STARS = 240;
/**
 * The police have the robber when the gap between the two cars stays that small, in metres, for so many seconds. Two or three are
 * faster.
 */
const GRIP = 2.2,
  GRIP_SECONDS = 5,
  LOOSE_SECONDS = 3;
/** Whoever stands next to a police car is caught sooner, in seconds. Slower than this counts as standing, m/s. */
const STANDS_SECONDS = 2,
  STANDS = 3;
/** Coins for the robber who got away, and for each police car when the robber is caught. */
export const AWAY_COINS = 30,
  CAUGHT_COINS = 20;

/** Everybody is the robber once. */
class CopsReferee extends GameReferee {
  /** How often each of them had been in the water when the round began. */
  private readonly swims = new Map<number, number>();
  private get rules() {
    return readRules(this.state.rules);
  }

  override begin() {
    this.round(this.state.players[0], 0);
  }
  private round(robber: number, round: number) {
    const { seconds, helpers } = this.rules,
      cars = this.state.players.length - 2 + helpers;
    Object.assign(this.state, {
      ...{ phase: 'ready', clock: READY, round, robber, held: 0, result: '' },
      // With one star after the other it begins gently, and has to last until there are some.
      total: seconds || (helpers === 5 ? BY_STARS : GET_AWAY[clamp(cars, 0, GET_AWAY.length - 1)]),
    });
  }
  override remember(all: readonly Contender[]) {
    for (const c of all) this.swims.set(c.id, c.swims);
  }
  override get clock() {
    return this.state.total;
  }
  override get turns() {
    return true;
  }
  override next() {
    const { following } = this;
    if (following === undefined) this.stop();
    else {
      this.round(following, this.state.round + 1);
      this.move();
    }
  }
  look(dt: number, all: readonly Contender[]) {
    const { state, rules } = this,
      robber = all.find((c) => c.id === state.robber);
    // A menu is no hiding place, and nobody can be caught in it.
    if (!robber || robber.paused) return;
    state.clock -= dt;
    // The police of the computer are with the robber, who tells how many of them have a hold of the car.
    const people = all.filter(
        (c) =>
          c !== robber &&
          !c.paused &&
          Math.abs(c.body.y - robber.body.y) < LEVEL &&
          gapBetween(c.body, robber.body) < GRIP,
      ).length,
      near = people + Math.min(robber.grabbed, rules.helpers),
      usual = robber.speed < STANDS ? STANDS_SECONDS : GRIP_SECONDS / Math.sqrt(near || 1),
      seconds = usual * rules.grip;
    state.held = clamp(state.held + (near ? dt / seconds : -dt / LOOSE_SECONDS), 0, 1);
    // The water is no way out: the police have a boat.
    const wet = robber.swims !== (this.swims.get(robber.id) ?? robber.swims);
    if (state.held >= 1 || wet) this.finish('caught');
    else if (state.clock <= 0) this.finish('away');
  }
  private finish(result: 'away' | 'caught') {
    const { state } = this,
      seconds = result === 'away' ? state.total : state.total - state.clock;
    state.list = [...state.list, [state.robber, Math.round(seconds)]].sort((a, b) => b[1] - a[1]);
    this.over({ result });
  }
}

export const COPS: GameDefinition = {
  icon: '🚓',
  name: 'Cops and robbers',
  asks: 'cops and robbers',
  how: 'One drives away, all others try to stay at the bumper. Everybody is the robber once.',
  about: ({ rules }) => rulesText(readRules(rules)),
  over: '🚨 Cops and robbers',
  inStreet: true,
  choices: [
    {
      name: 'Minutes to get away',
      usual: USUAL.seconds,
      values: COPS_CHOICES.seconds.map((v) => [v, v ? String(v / 60) : 'As it fits']),
    },
    { name: 'Head start in seconds', usual: USUAL.headStart, values: numbers(COPS_CHOICES.headStart) },
    {
      name: 'The police are',
      usual: USUAL.grip,
      values: [
        [1.7, 'Gentle'],
        [1, 'Normal'],
        [0.6, 'Strict'],
      ],
    },
    {
      name: 'Extra police cars',
      usual: USUAL.helpers,
      values: COPS_CHOICES.helpers.map((v) => [v, v === 5 ? '★ to ★★★★★' : v ? String(v) : 'None']),
    },
  ],
  prize({ result, robber }: MatchState, me) {
    if (result === 'away') return me === robber ? AWAY_COINS : 0;
    return result === 'caught' && me !== robber ? CAUGHT_COINS : 0;
  },
  referee: CopsReferee,
};
