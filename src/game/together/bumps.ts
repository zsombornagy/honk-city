import type { HitMessage } from '../../link/messages';
import { ROOF } from '../../rules/derbyDriver';
import type { PlayerCar } from '../playerCar';
import { type Bumper, bumperOf, type Flat, landsOn, playersTouch } from './contact';
import type { OtherCar } from './otherCar';

/** Seconds between two bumps of the same two cars. */
const PAUSE = 0.3;
/** Each of two cars moves a little more than half of the way apart, because the other one moves a moment later. */
const SHARE = 0.55;

/**
 * After so many seconds nobody knows any more what happened since the last look. The dark screen while a car is put somewhere else takes longer.
 */
const STUTTER = 0.4;
/**
 * Whether two cars came from `last` to `way` by driving. A car that is put back on the road, here or on the other computer, is suddenly somewhere
 * else, and must not have a crash with everybody on the way there.
 */
function drove(last: Flat & { at: number }, way: Flat & { at: number }, own: Bumper, other: Bumper) {
  const time = way.at - last.at,
    // Not the difference: in a long picture the own car moves for a shorter time than the other one.
    speed = Math.hypot(own.vx, own.vz) + Math.hypot(other.vx, other.vz);
  // A metre more, because where the other one is, is partly a guess.
  return time < STUTTER && Math.hypot(way.x - last.x, way.z - last.z) < speed * time * 1.3 + 1;
}

/** Players who bump into each other. Both computers notice it, a moment apart, and each one moves only its own car. */
export class Bumps {
  /** When the last bump with this player was. */
  private readonly last = new Map<number, number>();
  /** The way from each of them to the own car, at the last look. */
  private readonly before = new Map<number, Flat & { at: number }>();
  constructor(private readonly player: PlayerCar) {}

  forget(id: number) {
    this.last.delete(id);
  }
  /** After the own car has moved. Returns what the others have to hear. While a derby runs `fights` says who is still in it: between one of those and somebody else nothing breaks. */
  update(
    now: number,
    me: number,
    others: readonly [number, OtherCar][],
    fights?: (id: number) => boolean,
  ): HitMessage[] {
    const { player } = this,
      before = new Map(this.before);
    this.before.clear();
    if (player.ride) return [];
    const news: HitMessage[] = [];
    for (const [id, other] of others) {
      const both = !!fights?.(me) && fights(id);
      if (both && landsOn(player.physics, other.body) && this.isNew(id, now)) {
        player.bounceOff();
        news.push({ kind: 'hit', to: id, vx: 0, vz: 0, nx: 0, nz: 0, speed: ROOF });
        continue;
      }
      // Asked again for each of them: the bump before has moved the own car already, perhaps out of the way of this one.
      const own = bumperOf(player.spec, player.physics),
        { body } = other,
        way = { x: own.x - body.x, z: own.z - body.z, at: now },
        last = before.get(id),
        hit = playersTouch(own, body, me < id, last && drove(last, way, own, body) ? last : undefined);
      this.before.set(id, way);
      if (!hit) continue;
      const { nx, nz, speed, mine, theirs } = hit,
        fresh = speed > 0 && this.isNew(id, now);
      player.hitPlayer({
        nx,
        nz,
        // Whoever has a break stands like a rock.
        depth: hit.depth * (other.paused ? 1 : SHARE),
        ...(fresh ? mine : { vx: 0, vz: 0 }),
        speed: fresh ? speed : 0,
        harmless: !!fights && fights(me) !== fights(id),
      });
      if (fresh) news.push({ kind: 'hit', to: id, ...theirs, nx: -nx, nz: -nz, speed });
    }
    return news;
  }
  /** Another computer has noticed it first. */
  receive(from: number, hit: HitMessage, now: number, harmless = false) {
    if (!this.player.ride && this.isNew(from, now)) this.player.hitPlayer({ ...hit, depth: 0, harmless });
  }
  /** Not the one that was counted a moment ago. */
  private isNew(id: number, now: number) {
    if (now - (this.last.get(id) ?? -Infinity) < PAUSE) return false;
    this.last.set(id, now);
    return true;
  }
}
