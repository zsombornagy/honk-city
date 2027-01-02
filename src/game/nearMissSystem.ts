import { NearMisses, type Passed } from '../rules/nearMiss';
import type { Driver } from '../world/driver';
import { gapBetween, wholeOf } from '../world/motion';
import { LANE, land, ROAD_HALF, type Road, THIRD_LANE } from '../world/plan';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';

/** Nobody further away than this, in metres, is a near miss in the next moment. */
const NEAR = 24;
/** From the middle of one lane to the middle of the next one, in metres. */
const lanesApart = ({ kind, half }: Road) => (kind === 'highway' ? THIRD_LANE * 2 : half * 2 * (LANE / ROAD_HALF));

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
    player.dented.on(() => this.misses.crash());
  }
  /** The player touches a car of the traffic, perhaps so gently that nobody hears it. */
  touch(mesh: object) {
    const d = this.traffic().find((o) => o.mesh === mesh);
    if (d) this.misses.touched(d.visit);
  }

  update(dt: number) {
    const { player } = this,
      { x, y, z, vx, vz, yaw } = player.physics,
      speed = player.groundSpeed,
      own = wholeOf(player.spec, { x, y, z, vx, vz, yaw }),
      // Which way it really drives, also in a slide
      [fx, fz] = speed > 1 ? [vx / speed, vz / speed] : [Math.sin(yaw), Math.cos(yaw)],
      road = land.roads.near(x, z, 1)?.road ?? land.roads.overAt(x, z, 1)?.road,
      around: Passed[] = [];
    for (const d of this.traffic()) {
      const dx = d.x - x,
        dz = d.z - z;
      // Somebody who slides after a bump is no near miss, and neither is the bridge above.
      if (Math.abs(dx) > NEAR || Math.abs(dz) > NEAR || Math.abs(d.y - y) > 2 || d.dizzy > 0) continue;
      const ox = Math.sin(d.yaw) * d.speed,
        oz = Math.cos(d.yaw) * d.speed;
      around.push({
        who: d.visit,
        gap: gapBetween(own, wholeOf(d.mesh.spec, { x: d.x, y: d.y, z: d.z, vx: ox, vz: oz, yaw: d.yaw })),
        ahead: dx * fx + dz * fz,
        speed: d.speed,
        closing: Math.hypot(vx - ox, vz - oz),
        reach: (player.spec.length + d.mesh.spec.length) / 2,
        usual: road && lanesApart(road) - (player.spec.width + d.mesh.spec.width) / 2,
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
    hud.streak(row > 1 ? `🔥 Near miss × ${row}!` : '😮 Near miss!', `+${coins} ${coins === 1 ? 'coin' : 'coins'}`);
    this.game.store();
  }
}
