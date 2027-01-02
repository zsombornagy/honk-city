import { damp, wrapAngle } from '../../core/math';
import type { Point } from '../plan';
import type { Feet } from './feet';
import { squash, type Walker } from './walker';

/** Who sees somebody fall from so far away comes running, in metres, and how fast. */
const SEES = 24,
  RUNS = 4.4;
/** So near somebody can reach a hand, in metres, and after so many seconds whoever lies there gets up alone. */
const REACH = 1.25,
  ALONE = 6;
/** Seconds of lying there before somebody gets up, and until they stand. */
export const LIES = 0.7,
  STANDS = 1.7;
/** And so long the two talk about it. */
const TALKS = 3.5;
/** A car that slides is so near that one runs away, in metres, and for so many seconds at least. */
const WILD = 13,
  FLIGHT = 1.1;

/** What people do for each other, and what they do when somebody drives like mad: they run away in time, and help whoever was too slow. */
export class Kindness {
  /** A car that slides, as long as it does. */
  wild?: Point & { y: number };
  constructor(private readonly feet: Feet) {}

  /** Somebody has just come to lie there. The nearest one who has time runs over. */
  call(p: Walker, all: readonly Walker[]) {
    let least = SEES;
    for (const q of all) {
      // Only who is near by has hands, and whoever is on a zebra goes on.
      if (
        q === p ||
        q.state !== 'walk' ||
        !q.body ||
        q.seat ||
        q.round ||
        q.bus ||
        q.helps ||
        Math.abs(q.floor - p.floor) > 2
      )
        continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d >= least) continue;
      least = d;
      if (p.helper) p.helper.helps = undefined;
      p.helper = q;
      q.helps = p;
    }
    if (p.helper) p.helper.rest = undefined;
  }
  /** As long as help is on the way, somebody stays where they are. Returns how long they lie there by now, as their pose counts it. */
  lies(p: Walker, dt: number): number {
    const { helper } = p;
    p.alone = helper ? (p.alone ?? 0) + dt : undefined;
    if (!helper || helper.helps !== p || helper.state !== 'walk' || p.alone! > ALONE) {
      this.end(p);
      return p.time;
    }
    return Math.hypot(helper.x - p.x, helper.z - p.z) > REACH ? Math.min(p.time, LIES) : p.time;
  }
  /** They stand again, and have something to talk about. */
  thank(p: Walker) {
    const { helper } = p;
    if (helper?.state !== 'walk') return this.end(p);
    const yaw = Math.atan2(helper.x - p.x, helper.z - p.z);
    p.rest = { does: 'talk', left: TALKS, yaw };
    helper.rest = { does: 'talk', left: TALKS, yaw: yaw + Math.PI };
    this.end(p);
  }
  private end(p: Walker) {
    if (p.helper?.helps === p) p.helper.helps = undefined;
    p.helper = p.alone = undefined;
  }
  /** Moves somebody who helps, or who runs away. Returns false when there is no reason for either. */
  move(p: Walker, dt: number): boolean {
    const { helps } = p;
    if (helps) {
      if (helps.helper !== p) p.helps = undefined;
      else {
        const far = Math.hypot(helps.x - p.x, helps.z - p.z);
        if (far > REACH * 0.9) this.step(p, helps.x, helps.z, RUNS, dt);
        else this.turn(p, Math.atan2(helps.x - p.x, helps.z - p.z), dt);
        return true;
      }
    }
    const { wild } = this;
    if (wild && Math.abs(wild.y - p.floor) < 2 && Math.hypot(wild.x - p.x, wild.z - p.z) < WILD) p.flees = FLIGHT;
    if (!p.flees) return false;
    p.flees = Math.max(0, p.flees - dt);
    const from = wild ?? p.was,
      d = Math.hypot(p.x - from.x, p.z - from.z) || 1;
    if (wild) p.away = { x: (p.x - from.x) / d, z: (p.z - from.z) / d };
    if (!p.away) return false;
    p.rest = undefined;
    this.step(p, p.x + p.away.x * 3, p.z + p.away.z * 3, RUNS, dt);
    return true;
  }
  private step(p: Walker, x: number, z: number, speed: number, dt: number) {
    const yaw = this.feet.stepTo(p, x, z, speed, dt),
      wall = this.feet.wall(p.x, p.z, 0.35, p.floor + 0.6);
    if (wall) {
      p.x += wall.nx * wall.depth;
      p.z += wall.nz * wall.depth;
    }
    p.floor = damp(p.floor, this.feet.floorAt(p), 14, dt);
    this.turn(p, yaw, dt);
  }
  private turn(p: Walker, yaw: number, dt: number) {
    const r = p.mesh.rotation;
    r.set(0, r.y + wrapAngle(yaw - r.y) * Math.min(1, dt * 7), 0, 'XYZ');
    p.y = p.floor;
    squash(p, 1, 1);
  }
}
