import type { MatchState } from '../../link/messages';
import { RACES } from '../jobs';
import { BEATEN_COINS, type Contender, type GameDefinition, GameReferee, short } from './game';
import { placeOf } from './places';

/** So many gates means: through all of them. */
export const FINISHED = 1000;
/** Seconds that the others still have when the first one has won. */
export const LAST_CHANCE = 60;
/** Nobody has finished after so many seconds: somebody went to have lunch. */
const LONGEST_RACE = 900;

/** The clock is the same for everybody. In a menu it goes on. */
class RaceReferee extends GameReferee {
  /** Those who were through all gates and left before anybody looked. */
  private readonly through = new Set<number>();

  look(dt: number, all: readonly Contender[]) {
    const { state } = this,
      done = (id: number) => state.list.some(([who]) => who === id);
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
      this.over();
  }
  /** Between two looks somebody can both finish and leave. The finish counts, or their first place and the last chance for the others would be lost. */
  override left(id: number, gates: number) {
    const { phase, players } = this.state;
    if (phase === 'run' && gates >= FINISHED && players.includes(id)) this.through.add(id);
  }
  /** Who is through may have left already, and the race may be decided by that. */
  override abandoned(dt: number, all: readonly Contender[]) {
    const { state } = this;
    if (state.phase === 'run') this.look(dt, all);
    if (state.phase === 'over') return;
    if (state.phase === 'run' && state.list.length) this.over();
    else this.stop();
  }
}

/**
 * Everybody who counts in a race: those who are still there, and those who were through all gates before they left. Whoever leaves without
 * finishing counts as if they had never been there. Places, coins and "of 4" all use this, or they would contradict each other.
 */
export const racers = ({ list, players }: MatchState): number[] => [
  ...new Set([...list.map(([who]) => who), ...players]),
];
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

export const RACE: GameDefinition = {
  icon: '🏁',
  name: 'Race',
  asks: 'along',
  how: 'Everybody starts at the same time. Whoever is through all gates first has won.',
  about: ({ rules, course }) =>
    `🏁 A race: ${RACES.find((c) => c.id === course)?.name}${rules[0] ? ', all cars as they came' : ''}`,
  over: '🏁 Finished!',
  courses: RACES,
  choices: [
    {
      name: 'Tuned cars',
      usual: 0,
      values: [
        [0, 'Yes, as they are'],
        [1, 'No, all as they came'],
      ],
    },
  ],
  alone: true,
  prize(state, me) {
    const place = placeOf(state, me);
    // Never less than nothing: this goes into a save, whatever the list says.
    return place ? Math.max(0, racers(state).length - place) * BEATEN_COINS : 0;
  },
  referee: RaceReferee,
};
