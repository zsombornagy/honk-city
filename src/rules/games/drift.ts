import type { MatchState } from '../../link/messages';
import { SLIDES } from '../jobs';
import { BEATEN_COINS, type Contender, type GameDefinition, GameReferee } from './game';
import { placeByMost } from './places';
import { FINISHED, LAST_CHANCE, racers } from './race';

/** Nobody has come to the last gate after so many seconds: somebody went to have lunch. */
export const LONGEST_DRIFT = 600;

/**
 * Everybody on the same course at the same time, and whoever has the most drift points at the end has won. The first one who is through does not win by that, but the others
 * have only so much time from then on.
 */
class DriftReferee extends GameReferee {
  /** Seconds at which the first one was through. */
  private first?: number;
  /** Those who were through all gates and have left: what they had counts. */
  private readonly gone = new Map<number, number>();

  look(dt: number, all: readonly Contender[]) {
    const { state, gone } = this;
    state.clock += dt;
    state.list = [...gone, ...all.filter((c) => !gone.has(c.id)).map((c): [number, number] => [c.id, c.points])].sort(
      (a, b) => b[1] - a[1],
    );
    const through = all.filter((c) => c.gates >= FINISHED).length;
    if (through) this.first ??= state.clock;
    if (through === all.length || state.clock > Math.min(LONGEST_DRIFT, (this.first ?? Infinity) + LAST_CHANCE))
      this.over();
  }
  override left(id: number, gates: number) {
    const { phase, list } = this.state,
      points = list.find(([who]) => who === id)?.[1];
    if (phase !== 'run' || gates < FINISHED || points === undefined) return;
    this.gone.set(id, points);
    // Nobody may have looked since they were through.
    this.first ??= this.state.clock;
  }
  /** As in a race: who is through may have left, and whoever is still there gets a result. */
  override abandoned(dt: number, all: readonly Contender[]) {
    if (this.state.phase !== 'run' || !this.gone.size || !all.length) {
      this.stop();
      return;
    }
    this.look(dt, all);
    this.over();
  }
}

/** Who has the most points, if anybody has any. */
export const driftWinner = ({ list }: MatchState): number | undefined => (list[0]?.[1] ? list[0][0] : undefined);

export const DRIFT: GameDefinition = {
  icon: '🌀',
  name: 'Drift duel',
  asks: 'drift duel',
  how: 'All of you on the same course at once. Slide through the bends with the handbrake: the most points win, and not the first one at the end.',
  about: ({ course }) => `🌀 Who drifts best? ${SLIDES.find((c) => c.id === course)?.name}`,
  over: '🌀 Finished!',
  onlyHonkCity: true,
  choices: [],
  courses: SLIDES,
  prize: (state, me) => (placeByMost(state, me) === 1 ? (racers(state).length - 1) * BEATEN_COINS : 0),
  referee: DriftReferee,
};
