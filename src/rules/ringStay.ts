/** Metres that the middle of the car may be outside of the ring: when it comes, and before it counts as gone. */
const COMES = 0.6,
  LEAVES = 2.6;
/** Slower than this, in m/s, somebody wants to stop here. Nobody has to stand still like a stone. */
export const SLOW = 2.5;
/** What is lost in a second outside, or while driving too fast, in seconds. */
const DRAINS = 0.8;

/**
 * How long somebody has been in a ring. It forgives: whoever rolls over the edge for a moment, or a bit too far, loses a little and not
 * everything. Before, one had to stand still inside, and a metre too far began again from nothing.
 */
export class RingStay {
  /** Seconds that count. */
  seconds = 0;
  /** The ring that the car is in, and the last one that it was in: a short hop out of it does not make it a new one. */
  private ring?: object;
  private last?: object;

  /** Whether a car so many metres from the middle has really left, so that coming back is a new visit. */
  static left(metres: number, radius: number) {
    return metres > radius + LEAVES;
  }
  /** Whether a car so many metres from the middle of this ring is in it. `radius` is what one sees. */
  holds(ring: object, metres: number, radius: number): boolean {
    return metres < radius + (this.ring === ring ? LEAVES : COMES);
  }
  /** `ring` is the one that the car is in now. Returns true when it has been there for `needed` seconds, once. */
  update(dt: number, ring: object | undefined, speed: number, needed: number): boolean {
    if (ring && ring !== this.last) this.seconds = 0;
    this.ring = ring;
    this.last = ring ?? this.last;
    if (!ring || speed > SLOW) {
      this.seconds = Math.max(0, this.seconds - DRAINS * dt);
      return false;
    }
    this.seconds += dt;
    if (this.seconds < needed) return false;
    this.seconds = 0;
    return true;
  }
}
