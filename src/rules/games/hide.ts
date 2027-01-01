import type { MatchState } from '../../link/messages';
import { gapBetween } from '../../world/motion';
import { AWAY_COINS } from './cops';
import { type Contender, type GameDefinition, GameReferee, LEVEL, numbers, oneOf, READY } from './game';

/** Seconds to hide. The first is what most will want. */
export const HIDE_SECONDS = [45, 30, 75] as const;
export const hideSeconds = ([v]: readonly number[]) => oneOf(HIDE_SECONDS, v);
/** Seconds to look for everybody. */
export const SEEK = 210;
/** So near, in metres, a seeker has found somebody, and it takes so many seconds: nobody is found by a car that races past. */
export const FOUND = 10,
  LOOK = 0.5;
/** Whoever hides further away from the start than this, in metres, can be seen on the map. */
export const AREA = 230;
/** Seconds between two honks of everybody who is hidden. The seekers hear from where they come. */
export const HONK_EVERY = 25;

/** There is still time to hide, and the seeker sees nothing. */
export const hiding = ({ game, phase, clock }: MatchState): boolean =>
  game === 'hide' && phase === 'run' && clock > SEEK;
/** Whether somebody looks for the others: who began, and everybody who was found. */
export const seeks = ({ robber, found }: MatchState, id: number): boolean => id === robber || found.includes(id);

/** Everybody seeks once, and whoever is found helps. */
class HideReferee extends GameReferee {
  /** For how long each of them has been seen. */
  private readonly seen = new Map<number, number>();

  override begin() {
    this.round(this.state.players[0], 0);
  }
  private round(seeker: number, round: number) {
    const { state } = this;
    this.seen.clear();
    Object.assign(state, {
      ...{ phase: 'ready', clock: READY, round, robber: seeker, found: [] },
      total: hideSeconds(state.rules) + SEEK,
    });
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
    const { state } = this;
    state.clock -= dt;
    if (state.clock > SEEK) return;
    const seekers = all.filter((c) => seeks(state, c.id) && !c.paused),
      hidden = all.filter((c) => !seeks(state, c.id));
    for (const c of hidden) {
      // A menu is no hiding place either.
      const near = seekers.some((s) => Math.abs(s.body.y - c.body.y) < LEVEL && gapBetween(s.body, c.body) < FOUND - 3),
        time = near ? (this.seen.get(c.id) ?? 0) + dt : 0;
      this.seen.set(c.id, time);
      if (time < LOOK) continue;
      state.found = [...state.found, c.id];
      this.hidFor(c.id, SEEK - state.clock);
    }
    const left = hidden.filter((c) => !state.found.includes(c.id));
    if (left.length && state.clock > 0) return;
    for (const c of left) this.hidFor(c.id, SEEK);
    this.over({ result: left.length ? 'away' : 'caught' });
  }
  /** All rounds count together. */
  private hidFor(id: number, seconds: number) {
    const { state } = this,
      before = state.list.find(([who]) => who === id)?.[1] ?? 0;
    state.list = [...state.list.filter(([who]) => who !== id), [id, Math.round(before + seconds)]].sort(
      (a, b) => b[1] - a[1],
    );
  }
}

export const HIDE: GameDefinition = {
  icon: '🙈',
  name: 'Hide and seek',
  asks: 'hide and seek',
  how: 'One sees nothing while all others hide. Whoever is found helps to seek. Everybody seeks once.',
  about: ({ rules }) => `🙈 ${hideSeconds(rules)} seconds to hide. Whoever is found helps to seek.`,
  over: '🙈 Hide and seek',
  inStreet: true,
  choices: [{ name: 'Seconds to hide', usual: HIDE_SECONDS[0], values: numbers(HIDE_SECONDS) }],
  // For each round: who was not found at all
  prize: (state, me) => (state.result === 'away' && !seeks(state, me) ? AWAY_COINS : 0),
  referee: HideReferee,
};
