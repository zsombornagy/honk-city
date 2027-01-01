import { gapBetween } from '../../world/motion';
import { BEATEN_COINS, type Contender, type GameDefinition, GameReferee, LEVEL, numbers, oneOf, short } from './game';
import { placeOf } from './places';

/** Minutes of tag. The first is what most will want. */
export const TAG_MINUTES = [3, 2, 5] as const;
export const tagMinutes = ([v]: readonly number[]) => oneOf(TAG_MINUTES, v);
/** Two cars that are so near, in metres, have touched. They bounce off each other, and nobody sees a hand's breadth. */
export const TOUCH = 0.9;
/** Seconds in which whoever was just tagged cannot tag anybody: or the same two would do it to and fro. */
export const SAFE = 3;
/** Seconds that "it" waits at the start. */
export const HEAD_START = 3;

/** Whoever is "it" touches somebody, and then that one is. Who was it for the shortest time has won. */
class TagReferee extends GameReferee {
  /** Seconds until whoever is "it" may touch somebody. */
  private safe = 0;

  override begin() {
    const { state } = this;
    state.total = tagMinutes(state.rules) * 60;
    state.list = state.players.map((id) => [id, 0]);
  }
  override get clock() {
    return this.state.total;
  }
  look(dt: number, all: readonly Contender[]) {
    const { state } = this,
      it = all.find((c) => c.id === state.robber);
    if (!it) {
      // Gone. Then whoever was it for the shortest time takes over: that is fair, and it is not always the same one.
      const here = state.list.filter(([id]) => all.some((c) => c.id === id));
      state.robber = here.reduce((a, b) => (b[1] < a[1] ? b : a), here[0])?.[0] ?? state.robber;
      this.safe = SAFE;
      return;
    }
    // Somebody with a menu open cannot run after anybody, and the others would only wait.
    if (it.paused) return;
    state.clock -= dt;
    this.safe = Math.max(0, this.safe - dt);
    state.held = this.safe / SAFE;
    state.list = state.list
      // Whoever has left cannot win any more.
      .filter(([id]) => state.players.includes(id))
      .map(([id, seconds]): [number, number] => [id, id === it.id ? short(seconds + dt) : seconds])
      .sort((a, b) => a[1] - b[1]);
    const caught =
      !this.safe && state.clock < state.total - HEAD_START
        ? all.find(
            (c) =>
              c !== it && !c.paused && Math.abs(c.body.y - it.body.y) < LEVEL && gapBetween(c.body, it.body) < TOUCH,
          )
        : undefined;
    if (caught) {
      state.robber = caught.id;
      this.safe = SAFE;
    }
    if (state.clock <= 0) this.over();
  }
}

export const TAG: GameDefinition = {
  icon: '😈',
  name: 'Tag',
  asks: 'tag',
  how: 'One is "it" and has to touch somebody with the car. Then that one is "it". Who was it for the shortest time has won.',
  about: ({ rules }) =>
    `😈 ${tagMinutes(rules)} minutes. Whoever is "it" has to touch somebody. Who was it for the shortest time wins.`,
  over: '😈 Finished!',
  inStreet: true,
  choices: [{ name: 'Minutes', usual: TAG_MINUTES[0], values: numbers(TAG_MINUTES) }],
  // Two who were never "it" have both won.
  prize: (state, me) => (placeOf(state, me) === 1 ? (state.players.length - 1) * BEATEN_COINS : 0),
  referee: TagReferee,
};
