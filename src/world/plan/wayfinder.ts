import { wrapAngle } from '../../core/math';
import type { Point } from './grid';
import { pathLength, route } from './network';
import { type Arrow, Guide } from './trail';

type Car = Point & { yaw: number };

/** The car may be so many metres beside the way before it needs another one: the whole road, and the pavement. */
const ASTRAY = 13;
/** Another way has to be shorter by so many metres, or two that are equally long would take turns. */
const BETTER = 12;
/** Having to turn around counts as so many metres, as in `route`. */
const TURNING = 50;
/** Looks for the car so many metres back and ahead of where it was on the way. */
const LOOK = { back: 40, ahead: 60 };
/** Radians between the car and the way: from the first on it looks the wrong way, below the second it is right again. */
const WRONG = 2,
  RIGHT = 1.2;
/** Nothing drives so many metres between two looks: that is another target. */
const LEAP = 20;
/** The arrows that turn around lie still until the car is so far from where they were laid. */
const TURN_AGAIN = 16;
/**
 * Seconds that arrows stay before others take their place. Somebody who drives around for fun would otherwise see them change their mind
 * all the time, and a way that is a moment too old does no harm.
 */
const PATIENCE = 2.5;
/** Metres to look ahead, to see whether two ways begin with the same arrows. */
const SAME = [10, 20, 30, 40];

/**
 * The way from the car to a target, and the arrows for it. It keeps a way as long as that is a good one: a new one in every
 * moment would be right as well, and the arrows would never lie still.
 */
export class Wayfinder {
  /** Begins at the car itself, so it is right in every moment. In the middle of the road. */
  path: Point[] = [];
  private guide = new Guide([]);
  /** Where the car is on the guide. */
  private s = 0;
  private target = { x: Infinity, z: Infinity };
  /** Metres that the arrows are moved, because the target has moved and they are counted from there. */
  private shift = 0;
  /** The way back, while the car looks the wrong way. */
  private back?: { arrows: Arrow[]; x: number; z: number };
  /** When the arrows changed the last time, and where the target was at the last look. */
  private changed = -Infinity;
  private seen = { x: Infinity, z: Infinity };
  /** A new target: the next arrows may turn around at once. */
  private open = true;

  clear() {
    this.path = [];
    this.guide = new Guide([]);
    this.target = { x: Infinity, z: Infinity };
    this.s = this.shift = 0;
    this.back = undefined;
    this.changed = -Infinity;
    this.seen = { x: Infinity, z: Infinity };
  }
  /** Looks for a better way. Now and then is enough. `time` is in seconds; without it, it does not wait before it takes one. */
  look(car: Car, to: Point, time = Infinity) {
    const fresh = route(car, to, { x: Math.sin(car.yaw), z: Math.cos(car.yaw) }),
      far = Math.hypot(to.x - this.target.x, to.z - this.target.z),
      moved = far > 0.5,
      // A thief moves a little between two looks. Everything else is a new target, and gets its arrows at once.
      other = Math.hypot(to.x - this.seen.x, to.z - this.seen.z) > LEAP,
      guide = Guide.along(fresh);
    this.seen = { x: to.x, z: to.z };
    const same = !other && this.beginsLike(guide, car);
    if ((!moved && this.stillGood(car, fresh)) || (!other && !same && time - this.changed < PATIENCE)) {
      this.path = [car, ...this.ahead(car, to)];
      return;
    }
    if (!same) this.changed = time;
    if (other) this.open = true;
    const known = Number.isFinite(this.target.x),
      left = this.guide.length + this.shift - this.s;
    this.path = fresh;
    this.guide = guide;
    this.s = this.guide.nearest(car, 0, LOOK.ahead).s;
    // A thief drives on, and must not pull the arrows along.
    this.shift = !known ? 0 : moved ? left - (this.guide.length - this.s) : this.shift;
    this.target = { x: to.x, z: to.z };
    // Whoever turns around after a thief needs the same curve until it is done.
    if (!moved || other) this.back = undefined;
  }
  /** Whoever follows the one or the other does not see a difference yet. */
  private beginsLike(other: Guide, car: Car) {
    if (!this.guide.length || !other.length) return false;
    const { s } = this.find(car);
    return SAME.every((m) => {
      if (s + m > this.guide.length) return true;
      return other.nearest(this.guide.at(s + m), 0, m + LOOK.ahead).d < 2;
    });
  }
  private stillGood(car: Car, fresh: Point[]) {
    if (!this.guide.length) return false;
    const { d } = this.find(car),
      left = this.guide.length - this.s + (this.wrong(car) > WRONG ? TURNING : 0),
      [here, next] = fresh,
      turns = next && Math.abs(wrapAngle(Math.atan2(next.x - here.x, next.z - here.z) - car.yaw)) > WRONG;
    return d < ASTRAY && left < pathLength(fresh) + (turns ? TURNING : 0) + BETTER;
  }
  private find(car: Point) {
    const found = this.guide.nearest(car, this.s - LOOK.back, this.s + LOOK.ahead);
    this.s = found.s;
    return found;
  }
  private wrong(car: Car) {
    return Math.abs(wrapAngle(this.guide.yaw(this.s + 2) - car.yaw));
  }
  /** The rest of the way as points, for the maps. */
  private ahead(car: Point, to: Point): Point[] {
    const rest = this.guide.after(this.s + 1);
    return [...rest.filter((p) => Math.hypot(p.x - car.x, p.z - car.z) > 0.5), to];
  }
  /** `bumper` is where the first arrow may lie, and they end `before` metres before the target. `time` as in `look`. */
  arrows(car: Car, bumper: Point, before: number, time = Infinity): Arrow[] {
    if (!this.guide.length) return [];
    this.find(car);
    const wrong = this.wrong(car),
      { back } = this,
      patient = !this.open && time - this.changed < PATIENCE,
      turn = wrong > WRONG || (!!back && wrong > RIGHT);
    this.open = false;
    if (patient ? !!back : turn) {
      if (!back || (!patient && Math.hypot(back.x - car.x, back.z - car.z) > TURN_AGAIN)) {
        this.changed = time;
        this.back = {
          x: car.x,
          z: car.z,
          arrows: this.guide.turnBack({ ...bumper, yaw: car.yaw }, this.s, before),
        };
      }
      return this.back!.arrows;
    }
    if (back) this.changed = time;
    this.back = undefined;
    return this.guide.arrows(this.s + Math.hypot(bumper.x - car.x, bumper.z - car.z), before, this.shift);
  }
}
