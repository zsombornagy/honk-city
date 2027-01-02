import { type MatchState, MOST_CARS } from '../../link/messages';
import { type Contender, type GameDefinition, GameReferee, numbers, oneOf, type Scene } from './game';

/** Demolition derby: everybody against everybody in the stadium. Whose car is broken is out, and the last one that still drives has won. */

/** So many cars there are, with those of the computer. */
export const DERBY_CARS = [6, 4, MOST_CARS] as const;
/** The numbers of the cars of the computer begin here. No player ever has one of these. */
export const FIRST_BOT = 100;
/** Seconds after which the one with the best car has won: two who only run away from each other are no fun to watch. */
export const LONGEST_DERBY = 240;
/**
 * Seconds that somebody may have a menu open or another window in front, all in all. A car that rests stands like a rock and cannot be hit, so without an end that would be the best way to win.
 */
export const LONGEST_BREAK = 15;
const carsOf = ([cars]: readonly number[]) => oneOf(DERBY_CARS, cars);

/** The numbers of all cars that the computer drives. Nobody comes in for somebody who leaves. */
export const derbyBots = ({ phase, rules, yes }: MatchState): number[] =>
  rules[1] && phase !== 'ask' && phase !== 'ended'
    ? Array.from({ length: Math.max(0, carsOf(rules) - yes.length) }, (_, i) => FIRST_BOT + i)
    : [];

class DerbyReferee extends GameReferee {
  /** For how long everybody was away. */
  private readonly breaks = new Map<number, number>();
  override begin() {
    this.state.total = LONGEST_DERBY;
    this.breaks.clear();
  }
  override get clock() {
    return this.state.total;
  }
  /** The computer is always there to fight against. */
  override get least() {
    return derbyBots(this.state).length ? 1 : undefined;
  }
  /** Who has left the room since the last look, and was still driving. */
  private gone?: number;
  override left(id: number) {
    const { players, list } = this.state;
    if (players.includes(id) && !list.some(([who]) => who === id)) this.gone = id;
  }
  /** Only one is left. They have won, but only if they have beaten somebody: two who begin, and one leaves at once, is no derby. */
  override abandoned(dt: number, all: readonly Contender[]) {
    const beaten = this.state.list.length || all.some(({ damage }) => damage >= 1);
    if (this.state.phase === 'run' && beaten && all.length) this.look(dt, all, { goals: [0, 0], bots: [] });
    else this.stop();
  }
  private awayFor(id: number) {
    return this.breaks.get(id) ?? 0;
  }
  /** `list` is the order in which they end: who has won comes first, and who was out first is the last one. Until it is over only those are in it who are out. */
  look(dt: number, all: readonly Contender[], { bots }: Scene) {
    const { state } = this,
      fighters = [
        ...all.map(({ id, damage }) => ({ id, damage })),
        // Whoever has not been heard of yet still drives.
        ...derbyBots(state).map((id) => bots.find((b) => b.id === id) ?? { id, damage: 0 }),
      ],
      out = (id: number) => state.list.some(([who]) => who === id);
    for (const { id, paused } of all) if (paused) this.breaks.set(id, this.awayFor(id) + dt);
    state.clock = Math.max(0, state.clock - dt);
    const lasted = Math.round(state.total - state.clock);
    // Two in the same moment: the one that looks worse was first.
    const broken = fighters
      .filter((f) => (f.damage >= 1 || this.awayFor(f.id) > LONGEST_BREAK) && !out(f.id))
      .sort((a, b) => b.damage - a.damage);
    for (const { id } of broken) state.list = [[id, lasted], ...state.list];
    const left = fighters.filter((f) => !out(f.id)).sort((a, b) => a.damage - b.damage);
    // The last one that still drove has just left. Nobody who was beaten gets that place.
    if (!left.length && this.gone !== undefined) state.list = [[this.gone, lasted], ...state.list];
    this.gone = undefined;
    // When only the computer still drives nobody wants to wait for the end.
    if (left.length > 1 && left.some((f) => f.id < FIRST_BOT) && state.clock > 0) return;
    state.list = [...left.map(({ id }): [number, number] => [id, lasted]), ...state.list];
    this.over();
  }
}

/** How many cars are in it, with those of the computer, and with those who were out and have left. */
export const derbyCars = (state: MatchState): number =>
  state.players.length +
  derbyBots(state).length +
  state.list.filter(([id]) => id < FIRST_BOT && !state.players.includes(id)).length;
/** The place of somebody when it is over, or when they are out: 1 has won. */
export function derbyPlace(state: MatchState, id: number): number | undefined {
  const { list, phase } = state,
    at = list.findIndex(([who]) => who === id);
  if (at < 0) return undefined;
  return phase === 'over' ? at + 1 : Math.max(derbyCars(state), list.length) - list.length + at + 1;
}
/** Coins for everybody who was beaten, and some more for who has won. */
export const DERBY_COINS = { beaten: 5, won: 15 };

export const DERBY: GameDefinition = {
  icon: '💥',
  name: 'Demolition derby',
  asks: 'demolition derby',
  how: 'Everybody against everybody in the stadium. Hit the others from the side, or jump onto their roof. Whose car is broken is out, and who is away for too long as well. The last one that still drives has won.',
  about: ({ rules }) =>
    `💥 Everybody against everybody${rules[1] ? `, ${carsOf(rules)} cars` : ''}. The last car that still drives wins.`,
  over: '💥 Finished!',
  onlyHonkCity: true,
  choices: [
    { name: 'Cars', usual: DERBY_CARS[0], values: numbers(DERBY_CARS) },
    {
      name: 'The computer plays too',
      usual: 1,
      values: [
        [1, 'Until there are so many'],
        [0, 'No, only we'],
      ],
      onlyTogether: true,
    },
  ],
  alone: true,
  prize({ list }, me) {
    const at = list.findIndex(([who]) => who === me);
    return at < 0 ? 0 : (list.length - 1 - at) * DERBY_COINS.beaten + (at ? 0 : DERBY_COINS.won);
  },
  referee: DerbyReferee,
};
