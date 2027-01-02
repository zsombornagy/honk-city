import { wrapAngle } from '../core/math';

/** Something that another computer moves, as it was at the time `t` of that computer, in seconds. */
export interface Moment {
  t: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  /** Radians a second. */
  turn: number;
}
export interface Shown {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
/** Seconds that a message needs at least: until the next frame of the sender, and through the network of a home. */
const ON_THE_WAY = 0.02;
/** Nobody can guess further ahead than that, in seconds. Then the car stops until there is news. */
const LONGEST_GUESS = 0.25;
/** How fast a wrong guess is put right, as a share in a second, and from how many metres on it is no mistake but a jump. */
const RIGHT_AGAIN = 9,
  JUMP = 12;
/** The clocks of two computers drift apart, a few millionths of a second in a second. */
const DRIFT = 2e-4;

/**
 * Moves something that is really moved by another computer. News comes about sixty times a second, but some of it late and some
 * never. So this goes on from the last news with the speed and the turn it had then. When the next news shows that this was a little wrong, the
 * mistake is not corrected in one jump but over the next moments.
 */
export class Track {
  private last?: Moment;
  /** When the last news came, on the own clock. */
  private came = 0;
  /**
   * The own clock minus that of the sender, for the message that was the fastest so far. All others were held up on the way, so their
   * place is older than it seems.
   */
  private apart = Infinity;
  private wrong: Shown = { x: 0, y: 0, z: 0, yaw: 0 };

  get known() {
    return !!this.last;
  }
  /** The time of the last news, on the clock of whoever sent it. */
  get newest() {
    return this.last?.t ?? -Infinity;
  }
  /** Returns false for news that is older than what is known already. */
  receive(news: Moment, now: number): boolean {
    if (this.last && news.t <= this.last.t) return false;
    const before = this.last && this.at(now);
    this.apart = Math.min(this.apart + DRIFT, now - news.t);
    this.last = news;
    this.came = now;
    const there = this.guess(now);
    this.wrong = { x: 0, y: 0, z: 0, yaw: 0 };
    if (before && Math.hypot(before.x - there.x, before.y - there.y, before.z - there.z) < JUMP)
      this.wrong = {
        x: before.x - there.x,
        y: before.y - there.y,
        z: before.z - there.z,
        yaw: wrapAngle(before.yaw - there.yaw),
      };
    return true;
  }
  /** Where it is now, as far as anybody can know. */
  at(now: number): Shown {
    const { x, y, z, yaw } = this.guess(now),
      left = Math.exp(-RIGHT_AGAIN * Math.max(0, now - this.came)),
      { wrong } = this;
    return {
      x: x + wrong.x * left,
      y: y + wrong.y * left,
      z: z + wrong.z * left,
      yaw: wrapAngle(yaw + wrong.yaw * left),
    };
  }
  private guess(now: number): Shown {
    const { t, x, y, z, vx, vy, vz, yaw, turn } = this.last!,
      age = Math.min(LONGEST_GUESS, Math.max(0, now - this.apart - t) + ON_THE_WAY),
      // Through a bend: on average it has turned half as far as at the end.
      bend = (turn * age) / 2,
      sin = Math.sin(bend),
      cos = Math.cos(bend);
    return {
      x: x + (vx * cos + vz * sin) * age,
      y: y + vy * age,
      z: z + (vz * cos - vx * sin) * age,
      yaw: wrapAngle(yaw + turn * age),
    };
  }
}
