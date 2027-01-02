import { clockText } from '../../../core/text';
import type { MatchState } from '../../../link/messages';
import { placeOf, placeText } from '../../../rules/games/places';
import { FINISHED, racers, standings } from '../../../rules/games/race';
import { COURSES, type Job, jobById } from '../../../rules/jobs';
import { onTheCourse } from '../startPlaces';
import { GameView, STANDS } from './game';
import { ranking } from './ranking';

/** All at the same time through the gates of a course. It is the same job as alone, and the place counts as well. */
export class RaceGame extends GameView {
  private job?: Job;

  place(state: MatchState) {
    return onTheCourse(state, this.me);
  }
  override plain({ rules }: MatchState) {
    return rules[0] === 1;
  }
  announce(state: MatchState) {
    this.hud.toast(
      `🏁 ${COURSES.find((c) => c.id === state.course)?.name ?? 'A race'}`,
      state.players.length > 1 ? 'Everybody at once. Ready …' : 'Against the clock. Ready …',
      true,
      4,
    );
  }
  override go({ course }: MatchState) {
    const { jobs } = this.seat;
    jobs.start(jobById(`race:${course}`));
    this.job = jobs.current;
  }
  override get progress() {
    const { job } = this;
    if (!job) return STANDS;
    return job.done
      ? { ...STANDS, gates: FINISHED }
      : { ...STANDS, gates: job.index, ahead: Math.min(1e5, Math.round(this.seat.jobs.distance())) };
  }
  show(state: MatchState) {
    const { job, me } = this,
      place = placeOf(state, me) ?? standings(state, this.seat.world.contenders).indexOf(me) + 1,
      all = racers(state).length,
      // Against the clock there are no places.
      where = all > 1 ? `${placeText(place)} of ${all}` : 'Against the clock';
    if (!job || job.done) this.hud.showJob(`🏁 Finished: ${where}`, 'The others are still on their way.');
    else this.hud.showJob(`🏁 ${where}`, `Gate ${job.index + 1} of ${job.stops.length} · ${clockText(state.clock)}`);
  }
  tell(state: MatchState, more: string) {
    const place = placeOf(state, this.me);
    // Alone the medal says it all, and that comes from the job.
    if (racers(state).length > 1)
      this.hud.toast(
        place === 1
          ? `🏆 You have won!${more}`
          : place
            ? `🏁 You are ${placeText(place)}!${more}`
            : '🏁 The race is over',
        ranking(state, (id) => this.nameOf(id)),
        true,
        7,
      );
    this.end();
  }
  override end() {
    const { jobs } = this.seat;
    if (this.job && jobs.current === this.job) jobs.end('🏁 The race is over');
    this.job = undefined;
  }
}
