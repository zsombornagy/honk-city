import { Color } from 'three';
import { clamp } from '../core/math';
import { STEAM } from '../effects/puffs';
import { drownsAt } from '../vehicles/carPhysics';
import { fromCity, type Point } from '../world/plan';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';

const SOAP = new Color(0xffd9ea);
/**
 * Where somebody runs after somebody, the water ends for all of them at the same depth, in metres. Otherwise a high car would stand where nobody else can come, and the sea would be the best
 * place to hide from the police.
 */
export const SHARED_DEPTH = 1.45;
/** Jumps shorter than this are not worth a message, metres. */
const REAL_JUMP = 7;

/** Jumps, drifts, top speed and swimming: everything a driver does for fun. */
export class Stunts {
  /** The car is in the water and has to be put back on the road. */
  onSwim: () => void = () => {};
  /** In a chase or a game with others the rescue comes sooner, see `SHARED_DEPTH`. */
  limit = Infinity;
  private takeOff?: Point;
  /** In the river since the last splash, drops that are due, and seconds on dry land. */
  private wet = false;
  private spray = 0;
  private dry = 0;
  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {}

  forgetJump() {
    this.player.hopped = false;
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
    if (!c.airborne && c.spins) this.smokeTyres();
    if (!c.airborne && c.spec.shows?.tyres === 'hard') this.bubble(dt, speed);
    if (!c.airborne && this.deep) this.splash();
    this.wade(dt, speed);
  }
  /** In the sea, or in the lake; not on the wet edge of the beach. */
  private get deep() {
    const c = this.player.physics,
      { x, y, z } = c,
      s = fromCity(x, z);
    return (
      (this.game.ground.surface(x, z, y) === 'water' || c.depth > Math.min(this.limit, drownsAt(c.spec))) &&
      (s > 1 || s < -20)
    );
  }

  /** Through a river: water to both sides, the more the faster. */
  private wade(dt: number, speed: number) {
    const c = this.player.physics,
      { sound, effects } = this.game;
    this.dry = c.wading ? 0 : this.dry + dt;
    if (!c.wading) {
      // At the edge one is in and out again in the same moment, and that is one splash.
      if (this.dry > 0.6) this.wet = false;
      return;
    }
    if (!this.wet) sound.splash(Math.min(0.9, 0.2 + speed * 0.05));
    this.wet = true;
    // Drops for each metre, so that a slow computer shows as many as a fast one
    // The deeper, the larger the wave that it pushes
    this.spray += Math.min(9, dt * speed * 11 * (1 + c.sunk * 4));
    if (c.sunk > 0.45) this.gurgle(dt);
    const fx = Math.sin(c.yaw),
      fz = Math.cos(c.yaw),
      { length, width } = c.spec;
    for (; this.spray > 1; this.spray--)
      for (const s of [-1, 1]) {
        const at = (Math.random() < 0.7 ? 0.36 : -0.3) * length;
        effects.spray.add(
          c.x + fx * at + (fz * s * width) / 2,
          // Out of the water, and not out of the ground below it
          c.y + Math.max(0.6, c.depth + 0.08),
          c.z + fz * at - (fx * s * width) / 2,
          { x: fz * s, z: -fx * s },
          c,
          speed,
        );
      }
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
    if (far > REAL_JUMP && !player.hopped) {
      const record = far > stats.bestJump;
      stats.bestJump = Math.max(stats.bestJump, far);
      hud.toast(`🛫 ${far.toFixed(1)} metres!`, record ? 'Your longest jump so far' : '', record);
      if (record) sound.fanfare();
    }
    c.landed = 0;
    player.hopped = false;
    this.takeOff = undefined;
  }
  private air = 0;
  /** Air comes up around a car that is deep in the water. */
  private gurgle(dt: number) {
    const c = this.player.physics;
    this.air += dt * 9 * c.sunk;
    for (; this.air > 1; this.air--) {
      const a = Math.random() * 6.28;
      this.game.effects.puffs.add(c.x + Math.sin(a) * 1.1, c.y + c.depth, c.z + Math.cos(a) * 1.5, 0.19, STEAM, 1.3);
    }
  }
  private soap = 0;
  /** Tyres of bath soap leave bubbles behind, more of them in a slide. */
  private bubble(dt: number, speed: number) {
    const c = this.player.physics;
    this.soap += dt * Math.min(9, speed * 0.5 + c.slip);
    for (; this.soap > 1; this.soap--) {
      const s = Math.random() < 0.5 ? -1 : 1;
      this.game.effects.puffs.add(
        c.x - Math.sin(c.yaw) * c.spec.length * 0.36 + Math.cos(c.yaw) * s * 0.7,
        c.y + 0.12,
        c.z - Math.cos(c.yaw) * c.spec.length * 0.36 - Math.sin(c.yaw) * s * 0.7,
        0.3 + Math.random() * 0.25,
        SOAP,
        1.7,
      );
    }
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
