import { huntReward } from '../hunt';
import { type Contender, type GameDefinition, GameReferee, numbers, oneOf } from './game';

/** Minutes until the gang has got away for good. The first is what most will want. */
export const GANG_MINUTES = [5, 3, 10] as const;
export const gangMinutes = ([v]: readonly number[]) => oneOf(GANG_MINUTES, v);
/**
 * A friend frees somebody who was stopped: so near, in metres from car to car, for so many seconds. They must have driven some metres since the police came: two who only
 * park side by side would free each other for ever.
 */
export const RESCUE = { metres: 3, seconds: 1.5, moves: 6 };

/**
 * All of them flee together, each from police of their own. Whether somebody is stopped or free again is known to their own computer, which drives those police. The
 * referee only looks whether anybody is still on the way.
 */
class GangReferee extends GameReferee {
  override begin() {
    this.state.total = gangMinutes(this.state.rules) * 60;
  }
  look(dt: number, all: readonly Contender[]) {
    const { state } = this;
    state.found = all.filter((c) => c.stopped).map((c) => c.id);
    if (state.found.length < all.length) {
      // The last one who could help has a menu open: that is no way to get more time.
      if (all.every((c) => c.stopped || c.paused)) return;
      state.clock += dt;
    }
    state.list = all.map((c) => [c.id, Math.round(state.clock)]);
    if (state.found.length === all.length) this.over({ result: 'caught' });
    else if (state.clock >= state.total) this.over({ result: 'away' });
  }
}

export const GANG: GameDefinition = {
  icon: '🦝',
  name: 'Getaway gang',
  asks: 'getaway gang',
  how: 'All of you flee from the police together. Whoever is stopped waits until a friend comes close. It is over when nobody is left who could help.',
  about: ({ rules }) => `🦝 All of us against the police, for ${gangMinutes(rules)} minutes. Free whoever they stop!`,
  over: '🦝 The chase is over',
  inStreet: true,
  choices: [{ name: 'Minutes', usual: GANG_MINUTES[0], values: numbers(GANG_MINUTES) }],
  // The same for all: whoever gets away last does it for the others as well.
  prize: ({ list }, me) => huntReward((list.find(([id]) => id === me)?.[1] ?? 0) / 60),
  referee: GangReferee,
};
