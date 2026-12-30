import type { CarInput } from '../core/controls';
import { clamp } from '../core/math';
import type { TrainPhysics } from './trainPhysics';

/** How fast the driver goes, m/s, and how hard they brake for a station, m/s². */
const CRUISE = 17,
  SOFT = 1.5;
/** Seconds at a platform. */
const WAIT = 11;
/** This near to its mark the engine has arrived, metres. */
const THERE = 1.5;

/** Whoever drives the train when the player does not: from station to station, all day long. */
export class TrainDriver {
  /** Seconds that the train still waits. */
  private waits = 0;
  private wasStopped = false;

  constructor(
    private readonly train: TrainPhysics,
    /** Where the engine stops at each station, in metres along the line. */
    private readonly stops: readonly number[],
  ) {}

  /** Gets in. Whoever gets out there needs a moment. */
  takeOver(seconds = WAIT) {
    this.waits = seconds;
    this.wasStopped = this.nextStop() < THERE;
  }
  /** Metres to the next place to stop. */
  private nextStop() {
    const { s, line } = this.train;
    return (
      Math.min(...this.stops.map((stop) => (((stop - s + THERE) % line.length) + line.length) % line.length)) - THERE
    );
  }
  /** `free` is how many metres of the rails in front of the engine are empty. */
  drive(free: number, dt: number): CarInput {
    const { train } = this,
      input = { steer: 0, gas: 0, brake: 0, clutch: 0, shiftUp: false, shiftDown: false, handbrake: false };
    let far = this.nextStop();
    if (Math.abs(far) < THERE && train.speed === 0 && !this.wasStopped) {
      this.wasStopped = true;
      this.waits = WAIT;
    }
    if (this.waits > 0) {
      this.waits -= dt;
      return { ...input, handbrake: true };
    }
    // Away from here, to the one after it
    if (this.wasStopped && far < THERE) far = Infinity;
    else this.wasStopped = false;
    const room = Math.min(far, free),
      want = Math.min(CRUISE, room > 0 ? Math.sqrt(2 * SOFT * room) : 0),
      lack = want - train.speed;
    if (room < 0.6) return { ...input, handbrake: true };
    if (lack > 0) return { ...input, gas: clamp(lack * 0.8, 0.12, 0.8) };
    return { ...input, brake: train.speed > 0 ? clamp(-lack * 0.6, 0, 1) : 0 };
  }
}
