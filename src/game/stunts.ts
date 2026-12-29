import { clamp } from '../core/math';
import { fromCity, type Point } from '../world/plan';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';

/** Jumps shorter than this are not worth a message, metres. */
const REAL_JUMP = 7;

/** Jumps, drifts, top speed and swimming: everything a driver does for fun. */
export class Stunts {
  /** The car is in the water and has to be put back on the road. */
  onSwim: () => void = () => {};
  private takeOff?: Point;
  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {}

  forgetJump() {
    this.takeOff = undefined;
  }

  update(dt: number, speed: number) {
    const c = this.player.physics,
      { stats } = this.game.save;
    if (c.airborne && !this.takeOff) this.takeOff = { x: c.x, z: c.z };
    if (c.landed) this.land();
    stats.topSpeed = Math.max(stats.topSpeed, speed * 3.6);
    if (!c.airborne && c.slip > 2.5 && speed > 6) {
      stats.drift += dt;
      this.smokeTyres();
    }
    if (!c.airborne && this.deep) this.splash();
  }
  /** In the sea, or in the lake; not on the wet edge of the beach. */
  private get deep() {
    const { x, y, z } = this.player.physics,
      s = fromCity(x, z);
    return this.game.ground.surface(x, z, y) === 'water' && (s > 1 || s < -20);
  }

  private land() {
    const { player } = this,
      c = player.physics,
      {
        sound,
        hud,
        effects,
        save: { stats },
      } = this.game;
    const far = this.takeOff ? Math.hypot(c.x - this.takeOff.x, c.z - this.takeOff.z) : 0;
    if (c.landed > 3) {
      sound.crash(c.landed * 0.5);
      player.shake = Math.max(player.shake, 0.4);
      player.squash = Math.min(0.3, c.landed * 0.03);
      player.mesh.wreck?.shake(c.landed * 0.6);
      for (let i = 0; i < 10; i++) effects.puffs.add(c.x + Math.cos(i) * 1.5, c.y + 0.3, c.z + Math.sin(i) * 1.5, 1.4);
    }
    if (far > REAL_JUMP) {
      const record = far > stats.bestJump;
      stats.bestJump = Math.max(stats.bestJump, far);
      hud.toast(`🛫 ${far.toFixed(1)} metres!`, record ? 'Your longest jump so far' : '', record);
      if (record) sound.fanfare();
    }
    c.landed = 0;
    this.takeOff = undefined;
  }
  private smokeTyres() {
    const c = this.player.physics,
      fx = Math.sin(c.yaw),
      fz = Math.cos(c.yaw),
      back = c.spec.length * 0.33;
    for (const s of [-1, 1])
      this.game.effects.puffs.add(
        c.x - fx * back + fz * s * 0.8,
        c.y + 0.2,
        c.z - fz * back - fx * s * 0.8,
        clamp(c.slip * 0.13, 0.4, 1.3),
      );
  }
  private splash() {
    const c = this.player.physics,
      { sound, hud, effects, save } = this.game;
    save.stats.splashes++;
    sound.splash();
    for (let i = 0; i < 25; i++)
      effects.puffs.add(c.x + Math.cos(i) * (i % 4), c.y + 0.2 + (i % 5) * 0.5, c.z + Math.sin(i) * (i % 4), 1.7);
    hud.toast('🏊 Splash!', 'A friendly whale pushed you back to the road.', false, 3);
    this.onSwim();
  }
}
