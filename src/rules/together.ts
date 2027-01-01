import { clamp } from '../core/math';
import { type MatchState, MOST_PLAYERS } from '../link/messages';
import { gapBetween, type MovingBody } from '../world/motion';
import { GOALS_TO_WIN, teamOf } from './ball';
import { goalOf } from './paint';

/** What the referee knows about somebody who plays. */
export interface Contender {
  id: number;
  /** The model and the paint: that is the name of a player. */
  car: string;
  paint: number;
  /** The whole car, from nose to tail. */
  body: MovingBody;
  /** m/s */
  speed: number;
  paused: boolean;
  /** How often the car was in the water. */
  swims: number;
  gates: number;
  /** Metres to the next gate. */
  ahead: number;
  /** Police cars of the computer at the bumper. */
  grabbed: number;
  /** How often this player has hit others with paint. */
  hits: number;
}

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
  helpers: [0, 1, 2, 3],
};
export const USUAL: CopsRules = { seconds: 0, headStart: 3, grip: 1, helpers: 0 };
const RULE_NAMES = ['seconds', 'headStart', 'grip', 'helpers'] as const;
/** As a row of numbers, for a message. */
export const packRules = (rules: CopsRules): number[] => RULE_NAMES.map((name) => rules[name]);
export const readRules = (row: readonly number[]): CopsRules =>
  Object.fromEntries(
    RULE_NAMES.map((name, i) => [name, COPS_CHOICES[name].includes(row[i]) ? row[i] : USUAL[name]]),
  ) as unknown as CopsRules;

/** Seconds at the start before everybody may go, and seconds in which the result is shown. */
export const READY = 5,
  SHOWN = 8,
  /** So long everybody has time to say yes or no. Who says nothing does not play. */
  ASKED = 20;
/** Seconds that a robber has to get away from one, two or three police cars: against more of them it is harder. */
export const GET_AWAY = [180, 120, 90];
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
/** A police car on the bridge does not catch anybody below it. */
const LEVEL = 4;
/** Seconds that the others still have when the first one has won the race. */
export const LAST_CHANCE = 60;
/** Seconds of cheering after a goal, until the next kick-off, and for a whole game with the ball. */
const CHEERS = 2,
  KICK_OFF = 3.5;
export const LONGEST_BALL = 900;
/** What another computer has asked for, if that is one of the choices. */
export const ballGoal = ([goal]: readonly number[]): number =>
  (GOALS_TO_WIN as readonly number[]).includes(goal) ? goal : GOALS_TO_WIN[0];
/** So many cars the computer drives in the stadium, if everybody wanted that: then there are always two against two. */
export const botsIn = ({ game, phase, rules, players }: MatchState): number =>
  game === 'ball' && rules[1] && phase !== 'ask' && phase !== 'ended' ? Math.max(0, MOST_PLAYERS - players.length) : 0;
/** The team that has more goals, or nobody. */
export const ballWinner = ({ score: [a = 0, b = 0] }: MatchState): 0 | 1 | undefined =>
  a === b ? undefined : a > b ? 0 : 1;
/** A game with paint ends after so many seconds, also when nobody has hit anybody ten times. */
export const LONGEST_PAINT = 600;
/** Nobody has finished after so many seconds: somebody went to have lunch. */
const LONGEST_RACE = 900;

/** For everybody in the team that has won. */
export const TEAM_COINS = 25;
/** Coins for the robber who got away, for each police car when the robber is caught, and in a race for everybody who was beaten. */
export const AWAY_COINS = 30,
  CAUGHT_COINS = 20,
  BEATEN_COINS = 15;

/** "3 minutes · 10 seconds head start · 2 extra police cars" */
export function rulesText({ seconds, headStart, grip, helpers }: CopsRules): string {
  const minutes = seconds / 60;
  return [
    seconds ? `${minutes} minute${minutes === 1 ? '' : 's'}` : 'As long as fits',
    `${headStart} seconds head start`,
    grip > 1 && 'gentle police',
    grip < 1 && 'strict police',
    helpers && `${helpers} extra police car${helpers === 1 ? '' : 's'}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

const roundOf = (
  players: readonly number[],
  round: number,
  robber: number,
  { seconds, helpers }: CopsRules,
): Partial<MatchState> => ({
  phase: 'ready',
  round,
  robber,
  clock: READY,
  total: seconds || GET_AWAY[clamp(players.length - 2 + helpers, 0, GET_AWAY.length - 1)],
  held: 0,
  result: '',
});

/**
 * The referee of a game that several computers play. It looks at where everybody is, keeps the clock and says who has won. All of it is in
 * `state`, which is sent to everybody as it is.
 */
export class Match {
  readonly state: MatchState;
  /** How often each of them had been in the water when the round began. */
  private swims = new Map<number, number>();
  /** The same for the hits with paint. */
  private hits = new Map<number, number>();
  /** Goals of both teams when the game began, and seconds for which everybody cheers after one. */
  private goals?: readonly number[];
  private cheers = 0;
  /** Those who were through all gates and left before anybody looked. */
  private readonly through = new Set<number>();
  private readonly rules: CopsRules;

  /** `place` picks the street where cops and robbers begins, a new one for each round. With an `asker` the others have to say yes first. */
  constructor(
    id: number,
    game: MatchState['game'],
    players: readonly number[],
    private readonly place: () => number,
    course = '',
    cars: MatchState['cars'] = [],
    {
      asker,
      rules = USUAL,
      goal = 0,
      fill = false,
    }: { asker?: number; rules?: CopsRules; goal?: number; fill?: boolean } = {},
  ) {
    this.rules = rules;
    // In the order of their numbers, because the next robber is the next number.
    const all = [...players].sort((a, b) => a - b);
    this.state = {
      kind: 'match',
      id,
      game,
      phase: 'ask',
      asker: asker ?? all[0],
      yes: asker === undefined ? all : [asker],
      rules: game === 'paint' || game === 'ball' ? [goal, Number(fill), 0, 0] : packRules(rules),
      score: game === 'ball' ? [0, 0] : [],
      round: 0,
      clock: ASKED,
      total: 0,
      players: all,
      robber: all[0],
      held: 0,
      result: '',
      place: game === 'cops' ? place() : 0,
      course,
      cars,
      list: [],
    };
    if (asker === undefined) this.begin();
  }
  /** Everybody who wants to play is known. */
  private begin() {
    const { state } = this;
    Object.assign(state, { phase: 'ready', clock: READY, robber: state.players[0] });
    if (state.game === 'cops') Object.assign(state, roundOf(state.players, 0, state.players[0], this.rules));
  }
  /** Somebody says whether they play. Later answers change nothing, and neither does one to an older question. */
  answer(id: number, plays: boolean, about: number) {
    const { state } = this;
    if (state.phase !== 'ask' || state.id !== about || !state.players.includes(id) || state.yes.includes(id)) return;
    if (plays) state.yes = [...state.yes, id];
    else state.players = state.players.filter((p) => p !== id);
  }
  /** Those who are asked: true when it is decided. */
  private ask(dt: number) {
    const { state } = this;
    state.clock -= dt;
    state.yes = state.yes.filter((id) => state.players.includes(id));
    const wanted = state.yes.includes(state.asker) && state.players.length > 1;
    if (wanted && state.clock > 0 && state.yes.length < state.players.length) return;
    state.players = [...state.yes].sort((a, b) => a - b);
    if (wanted && state.players.length > 1) this.begin();
    else {
      state.result = 'nobody';
      this.stop();
    }
  }
  get ended() {
    return this.state.phase === 'ended';
  }
  stop() {
    this.state.phase = 'ended';
  }

  /**
   * Somebody leaves with so many gates. Between two updates they can both finish and leave. The finish counts, or their first place and the last
   * chance for the others would be lost.
   */
  left(id: number, gates: number) {
    const { game, phase, players } = this.state;
    if (game === 'race' && phase === 'run' && gates >= FINISHED && players.includes(id)) this.through.add(id);
  }

  /** `goals`: of both teams in the stadium, since ever. */
  update(dt: number, everybody: readonly Contender[], goals: readonly number[] = [0, 0]) {
    const { state } = this;
    if (this.ended) return;
    const here = state.players.filter((id) => everybody.some((c) => c.id === id)),
      robberLeft = !here.includes(state.robber);
    state.players = here;
    if (state.phase === 'ask') {
      this.ask(dt);
      return;
    }
    const all = everybody.filter((c) => here.includes(c.id)),
      racing = state.game === 'race' && state.phase === 'run';
    // Before anything else: who is through may have left already, and the race may be decided by that.
    if (racing) this.race(dt, all);
    // Nobody plays alone. A result is still shown, but there is no next round.
    if (here.length < 2 && state.phase !== 'over') {
      if (racing && state.list.length) this.raceOver();
      else this.stop();
      return;
    }
    if (racing) return;
    if (state.phase === 'ready') {
      state.clock -= dt;
      for (const c of all) {
        this.swims.set(c.id, c.swims);
        this.hits.set(c.id, c.hits);
      }
      this.goals ??= goals.slice();
      if (state.game === 'cops' && robberLeft) this.nextRound();
      else if (state.clock <= 0) {
        state.phase = 'run';
        state.clock = state.game === 'cops' ? state.total : 0;
      }
    } else if (state.phase === 'run') {
      if (state.game === 'paint') this.paint(dt, all);
      else if (state.game === 'ball') this.ball(dt, goals);
      else this.chase(dt, all, robberLeft);
    } else {
      state.clock -= dt;
      if (state.clock > 0) return;
      if (state.game === 'cops') this.nextRound();
      else this.stop();
    }
  }

  // ---- Cops and robbers -------------------------------------------------------------------------

  private chase(dt: number, all: readonly Contender[], robberLeft: boolean) {
    const { state } = this,
      robber = all.find((c) => c.id === state.robber);
    if (robberLeft || !robber) {
      this.nextRound();
      return;
    }
    // A menu is no hiding place, and nobody can be caught in it.
    if (robber.paused) return;
    state.clock -= dt;
    // The police of the computer are with the robber, who tells how many of them have a hold of the car.
    const people = all.filter(
        (c) =>
          c !== robber &&
          !c.paused &&
          Math.abs(c.body.y - robber.body.y) < LEVEL &&
          gapBetween(c.body, robber.body) < GRIP,
      ).length,
      near = people + Math.min(robber.grabbed, this.rules.helpers),
      usual = robber.speed < STANDS ? STANDS_SECONDS : GRIP_SECONDS / Math.sqrt(near || 1),
      seconds = usual * this.rules.grip;
    state.held = clamp(state.held + (near ? dt / seconds : -dt / LOOSE_SECONDS), 0, 1);
    // The water is no way out: the police have a boat.
    const wet = robber.swims !== (this.swims.get(robber.id) ?? robber.swims);
    if (state.held >= 1 || wet) this.finishRound('caught');
    else if (state.clock <= 0) this.finishRound('away');
  }
  private finishRound(result: 'away' | 'caught') {
    const { state } = this,
      seconds = result === 'away' ? state.total : state.total - state.clock;
    state.list = [...state.list, [state.robber, Math.round(seconds)]].sort((a, b) => b[1] - a[1]);
    Object.assign(state, { phase: 'over', result, clock: SHOWN });
  }
  /** Everybody is the robber once. */
  private nextRound() {
    const { state } = this,
      next = state.players.find((id) => id > state.robber);
    if (next === undefined || state.players.length < 2) this.stop();
    else Object.assign(state, roundOf(state.players, state.round + 1, next, this.rules), { place: this.place() });
  }

  // ---- Ball -------------------------------------------------------------------------------------

  /** A goal, some cheering, and everybody stands at the kick-off again, until one team has enough of them. */
  private ball(dt: number, goals: readonly number[]) {
    const { state } = this;
    state.total += dt;
    state.score = goals.map((n, team) => Math.max(0, n - (this.goals?.[team] ?? n)));
    const all = state.score[0] + state.score[1];
    if (this.cheers) {
      this.cheers = Math.max(0, this.cheers - dt);
      if (this.cheers) return;
      // A game without an end is no fun for whoever has to have lunch.
      if (Math.max(...state.score) >= ballGoal(state.rules) || state.total > LONGEST_BALL)
        Object.assign(state, { phase: 'over', clock: SHOWN });
      else Object.assign(state, { phase: 'ready', round: state.round + 1, clock: KICK_OFF });
      return;
    }
    if (all > state.round || state.total > LONGEST_BALL) this.cheers = CHEERS;
  }

  // ---- Paint ------------------------------------------------------------------------------------

  /**
   * The first one who has hit others so many times has won. What counts is how often one hits and not how often one is hit: so it works for two and for four,
   * and nobody is out and has to watch.
   */
  private paint(dt: number, all: readonly Contender[]) {
    const { state } = this;
    state.clock += dt;
    state.list = all
      .map((c): [number, number] => [c.id, Math.max(0, c.hits - (this.hits.get(c.id) ?? c.hits))])
      .sort((a, b) => b[1] - a[1]);
    if (state.list[0]?.[1] >= goalOf(state.rules) || state.clock > LONGEST_PAINT)
      Object.assign(state, { phase: 'over', clock: SHOWN });
  }

  // ---- The race ---------------------------------------------------------------------------------

  private race(dt: number, all: readonly Contender[]) {
    const { state } = this,
      done = (id: number) => state.list.some(([who]) => who === id);
    // The clock is the same for everybody. In a menu it goes on.
    state.clock += dt;
    for (const c of all) if (c.gates >= FINISHED) this.through.add(c.id);
    // Since the last look: all of them at the same time.
    for (const id of this.through) if (!done(id)) state.list.push([id, short(state.clock)]);
    const first = state.list[0]?.[1];
    if (
      state.players.every(done) ||
      (first !== undefined && state.clock > first + LAST_CHANCE) ||
      state.clock > LONGEST_RACE
    )
      this.raceOver();
  }
  private raceOver() {
    Object.assign(this.state, { phase: 'over', clock: SHOWN });
  }
}
const short = (v: number) => Math.round(v * 100) / 100;

/** So many gates means: through all of them. */
export const FINISHED = 1000;

/**
 * Everybody who counts in a race: those who are still there, and those who were through all gates before they left. Whoever leaves without
 * finishing counts as if they had never been there. Places, coins and "of 4" all use this, or they would contradict each other.
 */
export const racers = ({ list, players }: MatchState): number[] => [
  ...new Set([...list.map(([who]) => who), ...players]),
];
/**
 * The place of somebody in a race, from 1. The referee looks ten times a second, so two who are through between two looks share the better
 * place, and nobody is ahead because of a lower number. Undefined for those who have not finished.
 */
export function placeOf({ list }: MatchState, who: number): number | undefined {
  const own = list.find(([id]) => id === who);
  return own && 1 + list.filter(([, seconds]) => seconds < own[1]).length;
}
/** Everybody in a race, the first one first. Those who have finished keep their place. */
export function standings(state: MatchState, all: readonly Contender[]): number[] {
  const finished = state.list.map(([who]) => who),
    c = (id: number) => all.find((o) => o.id === id);
  return [
    ...finished,
    ...racers(state)
      .filter((id) => !finished.includes(id))
      .sort((a, b) => (c(b)?.gates ?? 0) - (c(a)?.gates ?? 0) || (c(a)?.ahead ?? 0) - (c(b)?.ahead ?? 0)),
  ];
}
/** What a game that is over pays to one of the players. */
export function prize(state: MatchState, me: number): number {
  const { game, robber, result, players } = state;
  if (!players.includes(me)) return 0;
  if (game === 'ball') {
    const winner = ballWinner(state);
    return winner !== undefined && teamOf(players, me) === winner ? TEAM_COINS : 0;
  }
  if (game === 'paint') return (paintPlace(state, me) ?? 0) === 1 ? (players.length - 1) * BEATEN_COINS : 0;
  if (game === 'race') {
    const place = placeOf(state, me);
    // Never less than nothing: this goes into a save, whatever the list says.
    return place ? Math.max(0, racers(state).length - place) * BEATEN_COINS : 0;
  }
  if (result === 'away') return me === robber ? AWAY_COINS : 0;
  return result === 'caught' && me !== robber ? CAUGHT_COINS : 0;
}
/** Who has hit others most often, if anybody has. */
export const paintWinner = ({ list }: MatchState): number | undefined => (list[0]?.[1] ? list[0][0] : undefined);
/** The place in a game with paint, from 1. Nobody who has not hit anybody is the first. */
export function paintPlace({ list }: MatchState, who: number): number | undefined {
  const own = list.find(([id]) => id === who);
  return own && (own[1] ? 1 + list.filter(([, hits]) => hits > own[1]).length : list.length);
}
/** "2nd" */
export const placeText = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`;
