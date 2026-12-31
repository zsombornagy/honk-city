import { Rhythm } from '../core/rhythm';
import type { MatchState, WishMessage } from '../link/messages';
import { COURSES } from './jobs';
import { type Contender, Match } from './together';

/** Seconds between two messages about a match that goes on. */
const EVERY = 0.2;

/** Starts, stops and leads the matches of a room. It works on the computer of the referee only, also while a menu is open there. */
export class Referee {
  private match?: Match;
  /** Every match in this room has a number of its own, so nobody mixes up the results of two. */
  private count = 0;
  private said = '';
  private readonly rhythm = new Rhythm(EVERY);

  /** `place` picks a street for cops and robbers. */
  constructor(private readonly place: () => number) {}

  /** Anybody may wish for something. It is not granted when a match goes on, or when nobody else is there. */
  grant({ wish, course }: WishMessage, players: readonly number[]) {
    if (wish === 'stop') this.match?.stop();
    else if (!this.match && players.length > 1 && (wish === 'cops' || COURSES.some((c) => c.id === course)))
      this.match = new Match(++this.count, wish, players, this.place, course);
  }
  /** Returns what everybody has to know now, if there is anything new. */
  update(dt: number, now: number, everybody: readonly Contender[]): MatchState | undefined {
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
