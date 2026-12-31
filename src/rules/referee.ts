import { Rhythm } from '../core/rhythm';
import type { MatchState, WishMessage } from '../link/messages';
import { COURSES } from './jobs';
import { type Contender, Match } from './together';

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
  private wished?: WishMessage & { from: number; until: number };
  private readonly rhythm = new Rhythm(EVERY);

  /** `place` picks a street for cops and robbers. */
  constructor(private readonly place: () => number) {}

  /** Anybody may wish for something, `from` is their number. The first wish counts, and the next `update` decides. */
  grant(wish: WishMessage, from: number, now: number) {
    if (wish.wish === 'stop') {
      this.wished = undefined;
      this.match?.stop();
    } else if (!this.match && !this.wished && (wish.wish === 'cops' || COURSES.some((c) => c.id === wish.course)))
      this.wished = { ...wish, from, until: now + PATIENCE };
  }
  /** Somebody has left the room, and had passed so many gates. Their wish goes with them: nobody else has asked for that game. */
  left(id: number, gates: number) {
    if (this.wished?.from === id) this.wished = undefined;
    this.match?.left(id, gates);
  }
  /**
   * Whoever has just come in may wish before anybody knows where their car is. The wish waits for them, or a match would begin without the
   * one who wanted it. For others it only waits a moment.
   */
  private begin(now: number, players: readonly number[], coming: boolean) {
    const { wished } = this;
    if (!wished || (coming && now < wished.until)) return;
    this.wished = undefined;
    if (this.match || wished.wish === 'stop' || players.length < 2 || !players.includes(wished.from)) return;
    this.match = new Match(++this.count, wished.wish, players, this.place, wished.course);
  }
  /** `coming`: somebody is in the room, but has not said yet where they are. Returns what everybody has to know now, if there is anything new. */
  update(dt: number, now: number, everybody: readonly Contender[], coming = false): MatchState | undefined {
    this.begin(
      now,
      everybody.map((c) => c.id),
      coming,
    );
    const { match } = this;
    if (!match) return undefined;
    match.update(dt, everybody);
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
