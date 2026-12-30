/** Seconds that the camera takes to come closer, and to go back again. */
const IN = 0.18,
  OUT = 0.9;
/** Seconds that the way has to be free before it goes back: between two houses it stays where it is. */
const WAIT = 0.4;
/** It never comes closer to the car than this, and it looks for walls in steps of so many metres. */
const NEAREST = 3,
  STEP = 0.5;

/**
 * How far the camera is behind the car. A wall between the two makes it come closer, but never in a jump: a picture that jumps back and
 * forth beside every house is worse than one that looks through the corner of a house for a moment.
 */
export class Leash {
  private metres?: number;
  private wait = 0;
  /** Metres per second. The camera has a weight: it neither starts nor stops at once. */
  private speed = 0;

  /** The next picture is of another place: begin at the right distance at once. */
  drop() {
    this.metres = undefined;
    this.speed = 0;
  }
  /** `most` is how far it likes to be, and `blocked` says whether a wall is in the way so far behind the car. */
  update(most: number, blocked: (metres: number) => boolean, dt: number): number {
    const free = freeWay(most, blocked);
    this.metres ??= free;
    // Also when it has arrived at the wall: the waiting begins when the wall ends.
    const closer = free < most - 0.05 && free < this.metres + 0.05;
    this.wait = closer ? WAIT : this.wait - dt;
    // While it waits it comes to rest where it is.
    this.pull(closer || this.wait <= 0 ? free : this.metres, closer || this.wait > 0 ? IN : OUT, dt);
    return this.metres;
  }
  /** A spring that does not swing. */
  private pull(to: number, seconds: number, dt: number) {
    const stiff = 2 / seconds,
      off = this.metres! - to,
      push = (this.speed + stiff * off) * dt,
      rest = Math.exp(-stiff * dt);
    this.speed = (this.speed - stiff * push) * rest;
    this.metres = Math.max(NEAREST, to + (off + push) * rest);
  }
}

/** Metres to the first wall, to the centimetre: with only the steps, the camera would climb a staircase beside a wall. */
function freeWay(most: number, blocked: (metres: number) => boolean): number {
  let free = NEAREST;
  if (blocked(free)) return free;
  while (free < most) {
    let wall = Math.min(most, free + STEP);
    if (!blocked(wall)) {
      free = wall;
      continue;
    }
    while (wall - free > 0.01) {
      const middle = (wall + free) / 2;
      if (blocked(middle)) wall = middle;
      else free = middle;
    }
    break;
  }
  return free;
}
