import type { HitMessage } from '../../link/messages';
import type { PlayerCar } from '../playerCar';
import { bumperOf, type Flat, playersTouch } from './contact';
import type { OtherCar } from './otherCar';

/** Seconds between two bumps of the same two cars. */
const PAUSE = 0.3;
/** Each of two cars moves a little more than half of the way apart, because the other one moves a moment later. */
const SHARE = 0.55;

/** Players who bump into each other. Both computers notice it, a moment apart, and each one moves only its own car. */
export class Bumps {
  /** When the last bump with this player was. */
  private readonly last = new Map<number, number>();
  /** The way from each of them to the own car, at the last look. */
  private readonly before = new Map<number, Flat>();
  constructor(private readonly player: PlayerCar) {}

  forget(id: number) {
    this.last.delete(id);
  }
  /** The own car was put somewhere else, so nobody knows from where it came. */
  placed() {
    this.before.clear();
  }
  /** After the own car has moved. Returns what the others have to hear. */
  update(now: number, me: number, others: readonly [number, OtherCar][]): HitMessage[] {
    const { player } = this,
      before = new Map(this.before);
    this.before.clear();
    if (player.ride) return [];
    const news: HitMessage[] = [];
    for (const [id, other] of others) {
      // Asked again for each of them: the bump before has moved the own car already, perhaps out of the way of this one.
      const own = bumperOf(player.spec, player.physics),
        { body } = other,
        hit = playersTouch(own, body, me < id, before.get(id));
      this.before.set(id, { x: own.x - body.x, z: own.z - body.z });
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
      });
      if (fresh) news.push({ kind: 'hit', to: id, ...theirs, nx: -nx, nz: -nz, speed });
    }
    return news;
  }
  /** Another computer has noticed it first. */
  receive(from: number, hit: HitMessage, now: number) {
    if (!this.player.ride && this.isNew(from, now)) this.player.hitPlayer({ ...hit, depth: 0 });
  }
  /** Not the one that was counted a moment ago. */
  private isNew(id: number, now: number) {
    if (now - (this.last.get(id) ?? -Infinity) < PAUSE) return false;
    this.last.set(id, now);
    return true;
  }
}
