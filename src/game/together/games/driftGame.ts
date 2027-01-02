import type { MatchState } from '../../../link/messages';
import { driftWinner } from '../../../rules/games/drift';
import { placeByMost } from '../../../rules/games/places';
import { FINISHED } from '../../../rules/games/race';
import { type Job, jobById, SLIDES } from '../../../rules/jobs';
import { onTheCourse } from '../startPlaces';
import { GameView, STANDS } from './game';

/** All at the same time on a course for drifting. It is the same job as alone, with its medals, and the points of all are in the display. */
export class DriftGame extends GameView {
  private job?: Job;

  place(state: MatchState) {
    return onTheCourse(state, this.me);
  }
  /** "You 1200 · The Red Bean 900" */
  private score({ list }: MatchState) {
    return list.map(([who, points]) => `${this.nameOf(who)} ${points}`).join(' · ');
  }
  announce({ course }: MatchState) {
    this.hud.toast(
      `🌀 ${SLIDES.find((c) => c.id === course)?.name ?? 'Drift duel'}`,
      'The most points win. Ready …',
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
    return job
      ? { ...STANDS, gates: job.done ? FINISHED : job.index, points: Math.round(job.points + job.sliding) }
      : STANDS;
  }
  show(state: MatchState) {
    const { job } = this,
      score = this.score(state);
    if (!job || job.done) this.hud.showJob('🌀 Finished! The others still slide.', score);
    else
      this.hud.showJob(`🌀 Gate ${job.index + 1} of ${job.stops.length}`, score || 'Pull the handbrake in the bends!');
  }
  tell(state: MatchState, more: string) {
    const winner = driftWinner(state);
    this.hud.toast(
      winner === undefined
        ? '🌀 Nobody has drifted!'
        : placeByMost(state, this.me) === 1
          ? `🏆 You have won!${more}`
          : `🌀 ${this.nameOf(winner)} has won!`,
      this.score(state),
      true,
      8,
    );
    this.end();
  }
  override end() {
    const { jobs } = this.seat;
    if (this.job && jobs.current === this.job) jobs.end('🌀 The duel is over');
    this.job = undefined;
  }
}
