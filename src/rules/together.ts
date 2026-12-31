import { clamp } from '../core/math';
import type { MatchState } from '../link/messages';
import { gapBetween, type MovingBody } from '../world/motion';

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
}

/** Seconds at the start before everybody may go, and seconds in which the result is shown. */
export const READY = 5,
  SHOWN = 8;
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
/** Nobody has finished after so many seconds: somebody went to have lunch. */
const LONGEST_RACE = 900;

/** Coins for the robber who got away, for each police car when the robber is caught, and in a race for everybody who was beaten. */
export const AWAY_COINS = 30,
  CAUGHT_COINS = 20,
  BEATEN_COINS = 15;

const roundOf = (players: readonly number[], round: number, robber: number): Partial<MatchState> => ({
  phase: 'ready',
  round,
  robber,
  clock: READY,
  total: GET_AWAY[clamp(players.length - 2, 0, GET_AWAY.length - 1)],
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
  /** Those who were through all gates and left before anybody looked. */
  private readonly through = new Set<number>();

  /** `place` picks the street where cops and robbers begins, a new one for each round. */
  constructor(
    id: number,
    game: MatchState['game'],
    players: readonly number[],
    private readonly place: () => number,
    course = '',
    cars: MatchState['cars'] = [],
  ) {
    // In the order of their numbers, because the next robber is the next number.
    const all = [...players].sort((a, b) => a - b);
    this.state = {
      kind: 'match',
      id,
      game,
      phase: 'ready',
      round: 0,
      clock: READY,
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
    if (game === 'cops') Object.assign(this.state, roundOf(all, 0, all[0]));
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

  update(dt: number, everybody: readonly Contender[]) {
    const { state } = this;
    if (this.ended) return;
    const here = state.players.filter((id) => everybody.some((c) => c.id === id)),
      robberLeft = !here.includes(state.robber);
    state.players = here;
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
      for (const c of all) this.swims.set(c.id, c.swims);
      if (state.game === 'cops' && robberLeft) this.nextRound();
      else if (state.clock <= 0) {
        state.phase = 'run';
        state.clock = state.game === 'cops' ? state.total : 0;
      }
    } else if (state.phase === 'run') {
      this.chase(dt, all, robberLeft);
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
    const near = all.filter(
        (c) =>
          c !== robber &&
          !c.paused &&
          Math.abs(c.body.y - robber.body.y) < LEVEL &&
          gapBetween(c.body, robber.body) < GRIP,
      ).length,
      seconds = robber.speed < STANDS ? STANDS_SECONDS : GRIP_SECONDS / Math.sqrt(near || 1);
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
    else Object.assign(state, roundOf(state.players, state.round + 1, next), { place: this.place() });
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
  if (game === 'race') {
    const place = placeOf(state, me);
    // Never less than nothing: this goes into a save, whatever the list says.
    return place ? Math.max(0, racers(state).length - place) * BEATEN_COINS : 0;
  }
  if (result === 'away') return me === robber ? AWAY_COINS : 0;
  return result === 'caught' && me !== robber ? CAUGHT_COINS : 0;
}
/** "2nd" */
export const placeText = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`;
