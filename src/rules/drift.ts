import { clamp } from '../core/math';

/** From this angle on between where the car looks and where it goes, in radians, it is a drift. In a bend without the handbrake it is less than 5°, and with it 15° to 60°. */
const BEGINS = (12 * Math.PI) / 180,
  /** More than this brings no more points. */
  BEST = (45 * Math.PI) / 180,
  /** And from here on the car has only spun around. */
  SPINS = (100 * Math.PI) / 180;
/** Slower than this it is no drift, in m/s, and faster than this brings no more points. */
const SLOW = 7,
  FAST = 30;
/** Points for a second of the best angle at 10 m/s. */
const A_SECOND = 100;
/** Seconds between two slides of the same chain: the way from one bend to the next. */
export const BREATH = 2.2;
/** A bend counts when the car has slid to that side for so many seconds. */
const A_BEND = 0.3;
export const MOST_TIMES = 5;
/** Fewer points than this are an accident, and nobody has to hear of them. One good bend brings about 100. */
export const WORTH_IT = 60;

/** What a car does at this moment. */
export interface Slide {
  /** From where the car looks to where it goes, in radians. To the left and to the right it has different signs. */
  angle: number;
  speed: number;
  /** On its wheels. */
  grounded: boolean;
}
/** How it slides, from how fast and where to. */
export function slideOf({ vx, vz, yaw, airborne }: { vx: number; vz: number; yaw: number; airborne: boolean }): Slide {
  const forward = vx * Math.sin(yaw) + vz * Math.cos(yaw),
    side = vz * Math.sin(yaw) - vx * Math.cos(yaw);
  return { angle: Math.atan2(side, forward), speed: Math.hypot(vx, vz), grounded: !airborne };
}

/**
 * Points for drifting. They grow with the angle and with the speed. Slides that follow each other closely are a chain, and each bend to the other side multiplies
 * all of it. They are only safe when the chain has ended well: whoever touches something loses them.
 */
export class Drifts {
  /** Of this chain, before they are multiplied. */
  points = 0;
  /** 1 for the first bend, and one more for each that follows to the other side. */
  times = 1;
  /** Seconds that are left to slide again. */
  private breath = 0;
  /** To which side it slides, -1 or 1, and for how long. */
  private side = 0;
  private held = 0;
  private counted = 0;
  /** It slides at this moment. */
  sliding = false;

  /** What the chain would bring now. */
  get worth(): number {
    return Math.round(this.points) * this.times;
  }
  get running(): boolean {
    return this.breath > 0;
  }
  /** From 1 to 0 while nobody slides: so much time is left for the next bend. */
  get patience(): number {
    return clamp(this.breath / BREATH, 0, 1);
  }
  /** Something was touched. Returns what is lost. */
  crash(): number {
    const lost = this.worth;
    this.reset();
    return lost;
  }
  /** Ends the chain now, and returns what it has brought. */
  finish(): number {
    return this.crash();
  }
  private reset() {
    this.points = this.breath = this.side = this.held = this.counted = 0;
    this.times = 1;
    this.sliding = false;
  }
  /** Returns the points of a chain that has just ended well, or 0. Without `counts` it is as if the car did not slide. */
  update(dt: number, { angle, speed, grounded }: Slide, counts = true): number {
    const wide = Math.abs(angle);
    this.sliding = grounded && speed > SLOW && wide > BEGINS && wide < SPINS;
    // What does not count does not keep the chain alive either, and cannot multiply it: otherwise somebody could dance in one place for five times the points.
    if (!this.sliding || !counts) {
      this.held = 0;
      if (!this.running) return 0;
      // In the air the clock stands still: a jump in the middle of a chain is no reason to lose it.
      if (grounded) this.breath -= dt;
      return this.running ? 0 : this.finish();
    }
    this.breath = BREATH;
    const side = Math.sign(angle);
    this.held = side === this.side ? this.held + dt : dt;
    this.side = side;
    if (this.held > A_BEND && this.counted !== side) {
      if (this.counted) this.times = Math.min(MOST_TIMES, this.times + 1);
      this.counted = side;
    }
    this.points += A_SECOND * clamp(wide / BEST, 0, 1) * (Math.min(speed, FAST) / 10) * dt;
    return 0;
  }
}
/** Coins for a chain while one just drives around. Few, and nothing for a single bend, because one can do it everywhere and as often as one likes. */
export const driftCoins = (points: number): number => Math.min(10, Math.floor(points / 250));
