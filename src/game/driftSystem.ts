import { Drifts, driftCoins, slideOf, WORTH_IT } from '../rules/drift';
import type { Job, Stop } from '../rules/jobs';
import type { GameContext } from './context';
import type { JobDirector } from './jobDirector';
import type { PlayerCar } from './playerCar';

/** Seconds for which a slide counts on a course without coming nearer to the next gate: a wide bend does that for a moment. */
const ASTRAY = 0.5;

/** Counts the drift points of the player, shows them, and pays for them: with coins anywhere, and with medals on a course that is made for it. The rules are in `rules/drift.ts`. */
export class DriftSystem {
  private readonly drifts = new Drifts();
  /** The course on which the points are collected, the gate that is next, and how near it the car has been. */
  private job?: Job;
  private gate?: Stop;
  private least = Infinity;
  /** Seconds since it was nearer than ever before. */
  private since = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly jobs: JobDirector,
  ) {
    player.bumped.on(() => this.crash());
    player.dented.on(() => this.crash());
  }
  /** The car was put somewhere else. Points are for those who have saved themselves. */
  drop() {
    this.drifts.crash();
    if (this.job) this.job.sliding = 0;
  }
  /** The car slides at this moment, and more than a little. */
  get slides() {
    return this.drifts.sliding && this.drifts.worth > 0;
  }
  private crash() {
    const lost = this.drifts.crash();
    // Behind the last gate everything is safe already.
    if (this.job?.done) return;
    if (this.job) this.job.sliding = 0;
    if (lost >= WORTH_IT) this.game.hud.streak('💥 Oh no!', `${lost} drift points are gone`);
  }
  update(dt: number) {
    const { drifts, player, jobs } = this,
      { current } = jobs,
      job = current?.definition.course?.points ? current : undefined;
    if (job !== this.job) {
      // What was begun before belongs to neither of them.
      drifts.finish();
      this.job = job;
      this.gate = undefined;
    }
    if (player.ride) drifts.finish();
    else this.bank(drifts.update(dt, slideOf(player.physics), !job || this.nearer(job, dt)));
    if (job) job.sliding = drifts.worth;
    this.show();
  }
  /** On a course each piece of road counts once. Turning around in one place would be the easiest way to gold. */
  private nearer(job: Job, dt: number): boolean {
    if (job.stop !== this.gate) {
      this.gate = job.stop;
      this.least = Infinity;
      this.since = 0;
    }
    const left = this.jobs.wayTo(job.stop.spot);
    // The way is looked for now and then, and not in every frame. Until it is there nobody can say that somebody is astray.
    if (left === undefined) return true;
    this.since += dt;
    // By half a metre: a circle is never quite the same.
    if (left < this.least - 0.5) {
      this.least = left;
      this.since = 0;
    }
    return this.since < ASTRAY;
  }
  private bank(points: number) {
    if (points < WORTH_IT) {
      if (this.job) this.job.points += points;
      return;
    }
    const { save, hud, sound } = this.game,
      { stats } = save,
      record = points > stats.bestDrift;
    stats.bestDrift = Math.max(stats.bestDrift, points);
    sound.coin(Math.min(4, Math.floor(points / 500)));
    if (this.job) {
      this.job.points += points;
      hud.streak(`🌀 +${points}`, record ? 'Your best drift so far!' : 'points');
      return;
    }
    const coins = driftCoins(points);
    save.money += coins;
    hud.streak(
      `🌀 ${points} points${record ? ', your best drift!' : ''}`,
      coins ? `+${coins} ${coins === 1 ? 'coin' : 'coins'}` : 'The next bend multiplies them!',
    );
    this.game.store();
  }
  private show() {
    const { worth, times, points, patience } = this.drifts;
    // In steps of ten: nobody can read faster, and each step is a new picture.
    this.game.hud.chain(
      worth < WORTH_IT ? undefined : `🌀 ${Math.round(points / 10) * 10}${times > 1 ? ` × ${times}` : ''}`,
      patience,
    );
  }
}
