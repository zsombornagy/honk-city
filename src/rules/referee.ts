import { Rhythm } from '../core/rhythm';
import type { MatchState, WishMessage } from '../link/messages';
import { COURSES } from './jobs';
import { goalOf } from './paint';
import { hideSeconds, tagMinutes } from './tag';
import { ballGoal, type Contender, Match, readRules } from './together';

/** Seconds between two messages about a match that goes on. */
const EVERY = 0.2;
/** Seconds that a wish waits for somebody who is just coming in. */
const PATIENCE = 3;

/** Starts, stops and leads the matches of a room. It works on the computer of the referee only, also while a menu is open there. */
export class Referee {
  private match?: Match;
  /** Every match in this room has a number of its own, so nobody mixes up the results of two. */
  private count = 0;
  private said = '';
  /** Who has wished for what, the first one first. One wish for each of them. */
  private readonly wishes = new Map<number, WishMessage & { until: number }>();
  private readonly rhythm = new Rhythm(EVERY);

  /** `place` picks a street for cops and robbers. */
  constructor(private readonly place: () => number) {}

  /** Anybody may wish for something, `from` is their number. The first wish counts, and the next `update` decides. The
   * others wait behind it: whoever was first may leave before the game begins. */
  grant(wish: WishMessage, from: number, now: number) {
    if (wish.wish === 'stop') {
      this.wishes.clear();
      this.match?.stop();
    } else if (wish.wish === 'yes' || wish.wish === 'no') this.match?.answer(from, wish.wish === 'yes', wish.about);
    else if (
      !this.match &&
      !this.wishes.has(from) &&
      (wish.wish !== 'race' || COURSES.some((c) => c.id === wish.course))
    )
      this.wishes.set(from, { ...wish, until: now + PATIENCE });
  }
  /** Somebody has left the room, and had passed so many gates. Their wish needs no word here: `begin` only takes one
   * of somebody who is there. */
  left(id: number, gates: number) {
    this.match?.left(id, gates);
  }
  /**
   * Whoever has just come in may wish before anybody knows where their car is. The wish waits for them, or a match would begin without the
   * one who wanted it. For others it only waits a moment.
   */
  private begin(now: number, everybody: readonly Contender[], coming: boolean) {
    const players = everybody.map((c) => c.id);
    for (const [from, wish] of this.wishes) {
      // Each wish has its own patience: a newer one may be of somebody who is still coming in.
      if (coming && now < wish.until) return;
      this.wishes.delete(from);
      if (players.includes(from)) {
        this.start(wish, from, players, everybody);
        return;
      }
    }
  }
  private start(wish: WishMessage, asker: number, players: readonly number[], everybody: readonly Contender[]) {
    this.wishes.clear();
    const { wish: game, course, rules } = wish;
    if (this.match || game === 'stop' || game === 'yes' || game === 'no' || players.length < 2) return;
    const cars = everybody.map(({ id, car, paint }): [number, string, number] => [id, car, paint]);
    this.match = new Match(++this.count, game, players, this.place, course, cars, {
      asker,
      rules: readRules(rules),
      goal: {
        ball: ballGoal,
        paint: goalOf,
        tag: tagMinutes,
        hide: hideSeconds,
        cops: () => 0,
        race: ([plain]: readonly number[]) => Number(plain === 1),
      }[game](rules),
      fill: game === 'ball' && rules[1] === 1,
    });
  }
  /** `coming`: somebody is in the room, but has not said yet where they are. Returns what everybody has to know now, if there is anything new. */
  update(
    dt: number,
    now: number,
    everybody: readonly Contender[],
    coming = false,
    goals?: readonly number[],
  ): MatchState | undefined {
    this.begin(now, everybody, coming);
    const { match } = this;
    if (!match) return undefined;
    match.update(dt, everybody, goals);
    const phase = `${match.state.id} ${match.state.round} ${match.state.phase}`;
    // A new phase is told at once.
    if (phase !== this.said) this.rhythm.reset();
    this.said = phase;
    if (!this.rhythm.due(now)) return undefined;
    if (match.ended) this.match = undefined;
    // A copy: `Match` goes on changing its own.
    return structuredClone(match.state);
  }
}
