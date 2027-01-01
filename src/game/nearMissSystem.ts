import { NearMisses, type Passed } from '../rules/nearMiss';
import type { Driver } from '../world/driver';
import { gapBetween, wholeOf } from '../world/motion';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';

/** Nobody further away than this, in metres, is a near miss in the next moment. */
const NEAR = 24;

/** Looks at every car that the player passes, and tells and pays for near misses. The rules are in `rules/nearMiss.ts`. */
export class NearMissSystem {
  private readonly misses = new NearMisses();

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    /** Calm people on the roads. */
    private readonly traffic: () => readonly Driver[],
  ) {
    player.bumped.on(() => this.misses.crash());
  }

  update(dt: number) {
    const { player } = this,
      { x, y, z, vx, vz, yaw } = player.physics,
      speed = player.velocity,
      own = wholeOf(player.spec, { x, y, z, vx, vz, yaw }),
      // Which way it really drives, also in a slide
      [fx, fz] = speed > 1 ? [vx / speed, vz / speed] : [Math.sin(yaw), Math.cos(yaw)],
      around: Passed[] = [];
    for (const d of this.traffic()) {
      const dx = d.x - x,
        dz = d.z - z;
      // Somebody who slides after a bump is no near miss, and neither is the bridge above.
      if (Math.abs(dx) > NEAR || Math.abs(dz) > NEAR || Math.abs(d.y - y) > 2 || d.dizzy > 0) continue;
      const ox = Math.sin(d.yaw) * d.speed,
        oz = Math.cos(d.yaw) * d.speed;
      around.push({
        who: d,
        gap: gapBetween(own, wholeOf(d.mesh.spec, { x: d.x, y: d.y, z: d.z, vx: ox, vz: oz, yaw: d.yaw })),
        ahead: dx * fx + dz * fz,
        speed: d.speed,
        closing: Math.hypot(vx - ox, vz - oz),
      });
    }
    for (const { coins, row } of this.misses.update(dt, speed, around)) this.pay(coins, row);
  }
  private pay(coins: number, row: number) {
    const { save, sound, hud } = this.game,
      { stats } = save;
    save.money += coins;
    stats.nearMisses++;
    stats.missRow = Math.max(stats.missRow, row);
    sound.whoosh(row);
    hud.toast(
      row > 1 ? `🔥 Near miss × ${row}!` : '😮 Near miss!',
      `+${coins} ${coins === 1 ? 'coin' : 'coins'}`,
      false,
      1.5,
    );
  }
}
