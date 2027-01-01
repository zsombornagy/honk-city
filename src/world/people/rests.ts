import { lerp, makeRng } from '../../core/math';
import type { Point } from '../plan';
import type { Feet } from './feet';
import { type Walker, way } from './walker';

/** Seconds between two things to do, and how long one of them takes. */
const WALKS = [9, 26] as const,
  RESTS = [5, 12] as const;
/** Somebody takes a picture of a funny car that is so near, in metres, and then none for so many seconds. */
const FUNNY = 14,
  SNAPS = 45;
/** A shop window is nearer than this. */
const WINDOW = 3.2;

/** What people stop for now and then. */
export class Rests {
  /** A car that one does not see every day, when it is not too fast for a picture. */
  star?: Point;
  /** Chance of their own, so that a test sees the same people every time. */
  private readonly dice = makeRng(31);

  constructor(private readonly feet: Feet) {}
  private between([from, to]: readonly [number, number]) {
    return lerp(from, to, this.dice());
  }
  /** Seconds until somebody stops for the first time. */
  first() {
    return this.between(WALKS);
  }
  /** No more rest, whatever it was, and the next one later. Nobody goes on talking alone. */
  goOn(p: Walker) {
    for (const q of [p, p.friend])
      if (q?.rest) {
        q.rest = undefined;
        q.next = this.between(WALKS);
      }
  }
  /** Now and then somebody stops. Whoever has company talks, whoever stands at a shop looks into its window, and the others have a phone. */
  stop(p: Walker, dt: number): boolean {
    const { rest, friend } = p,
      { star } = this;
    p.snapped += dt;
    const both = friend ? [p, friend] : [p],
      // Not in the middle of the road, after a leap
      ready = () =>
        both.every((q) => {
          const at = way(q);
          return q.state === 'walk' && Math.hypot(at.x - q.x, at.z - q.z) < 0.5;
        });
    if (
      star &&
      p.body &&
      p.leads &&
      p.snapped > SNAPS &&
      p.free >= 1 &&
      Math.hypot(star.x - p.x, star.z - p.z) < FUNNY &&
      ready()
    ) {
      const left = 3 + this.dice() * 4;
      // Two who are together do that together.
      for (const q of both)
        Object.assign(q, { snapped: this.dice() * 9, rest: { does: 'photo', left, yaw: q.mesh.rotation.y } });
      return true;
    }
    if (rest) {
      rest.left -= dt;
      if (rest.does === 'photo' && star) rest.yaw = Math.atan2(star.x - p.x, star.z - p.z);
      else if (friend) rest.yaw = Math.atan2(friend.x - p.x, friend.z - p.z);
      if (rest.left <= 0) this.goOn(p);
      return true;
    }
    p.next -= dt;
    // Nobody sees what people do far away, and two stop together.
    if (p.next > 0 || !p.body || !p.leads || p.free < 1) return false;
    if (!ready()) return false;
    const left = this.between(RESTS);
    if (friend) {
      if (friend.state !== 'walk' || Math.hypot(friend.x - p.x, friend.z - p.z) > 2) return false;
      for (const q of [p, friend]) q.rest = { does: 'talk', left, yaw: q.mesh.rotation.y };
      return true;
    }
    const { yaw } = p.walk.at(p.s),
      // Is there a wall on one of the two sides?
      side = [Math.PI / 2, -Math.PI / 2].find((s) =>
        this.feet.wall(p.x + Math.sin(yaw + s) * WINDOW, p.z + Math.cos(yaw + s) * WINDOW, 0.4, p.floor + 1),
      );
    p.rest =
      side !== undefined && this.dice() < 0.6
        ? { does: 'look', left, yaw: yaw + side }
        : { does: 'phone', left, yaw: p.mesh.rotation.y };
    return true;
  }
}
