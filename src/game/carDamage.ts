import * as THREE from 'three';
import type { CarInput } from '../core/controls';
import { clamp } from '../core/math';
import { Signal } from '../core/signal';
import { SMOKE, STEAM } from '../effects';
import { derbyHarm, SPARED, WALL_HARM } from '../rules/derbyDriver';
import type { CarMesh } from '../vehicles/carMesh';
import type { CarPhysics } from '../vehicles/carPhysics';
import type { CarSpec } from '../vehicles/catalog';
import type { Surroundings } from '../vehicles/looseMotion';
import { crashAt } from '../vehicles/wreck';
import type { GameContext } from './context';

/** Crashes below this speed only make a noise. */
export const HARMLESS = 4.5;
/** Seven changes without the clutch in a row. */
const GEAR_WEAR = 0.15;
/** Metres a second: 30 km/h. Faster than that no car is mended. */
const MEND_BELOW = 30 / 3.6;
const REPAIR_SECONDS = 1.4,
  /** The pieces are back on the car when this much of it is left. */
  WHOLE_AGAIN = 0.45;
const SCRATCH = new THREE.Vector3();

/** Where the car was hit: (nx, nz) points from the obstacle to the car, `end` is 1 for the front, -1 for the back. */
export interface Hit {
  speed: number;
  nx: number;
  nz: number;
  end?: number;
  /** How much of the usual damage it does. */
  harm?: number;
  /** It was another car, and not a wall. */
  car?: boolean;
  /** The damage of the car never gets higher than this because of it. */
  most?: number;
}

/** What the damage has to know of the car that it belongs to. */
interface DamagedCar {
  readonly physics: CarPhysics;
  readonly mesh: CarMesh;
  readonly spec: CarSpec;
  readonly paint: number;
  readonly around: Surroundings;
  /** Speed over the ground in m/s. */
  readonly groundSpeed: number;
  /** Nothing breaks. */
  readonly tough: boolean;
  /** The derby runs. */
  readonly fights: boolean;
  readonly paintwork: { spots(): number; clean(): void };
  shake: number;
  squash: number;
}

/** What is broken on the car of the player: dents, pieces that hang or are gone, smoke, a worn gearbox. And how all that is mended. */
export class CarDamage {
  /** 0 is new, 1 is broken: the car stops until somebody presses the button. */
  amount = 0;
  /** How loud a hanging bumper scratches along the road. */
  scrape = 0;
  /** Every dent, also from a tree, about which nobody else hears. */
  readonly dented = new Signal();
  /** 0 is new, at 1 the gearbox breaks. */
  private gearWear = 0;
  private repairTime = 0;
  private smokePause = 0;
  /** Seconds after a hit in the derby in which no other one counts. */
  private spared = 0;

  constructor(
    private readonly game: GameContext,
    private readonly car: DamagedCar,
  ) {}

  get broken() {
    return this.amount >= 1;
  }
  get repairing() {
    return this.repairTime > 0;
  }
  /** Another car: nothing of the old one counts. */
  forget() {
    this.amount = this.repairTime = this.gearWear = 0;
  }
  /** Time goes by for whoever has just been hit in the derby. */
  rest(dt: number) {
    this.spared -= dt;
  }
  /** What is left to do for whoever sits in a broken car, or in one that is being mended: roll and stop. */
  limp(controls: CarInput) {
    const { physics } = this.car;
    if (this.repairing) {
      controls.gas = 0;
      controls.handbrake = true;
      // The pedal helps as long as the car rolls. For an automatic car that stands it would mean "backwards please".
      if (physics.speed < 1 || physics.gearbox.gear < 0) controls.brake = 0;
    } else if (this.broken) {
      controls.gas = 0;
      if (physics.speed > 1 && physics.gearbox.gear >= 0) controls.brake = Math.max(controls.brake, 0.25);
      else {
        // An automatic car that stands takes the brake for "backwards please".
        controls.brake = 0;
        controls.handbrake = true;
      }
    }
  }

  // ---- What breaks ------------------------------------------------------------------------------

  /** Dents, pieces that come off, and in the end a car that does not go any more. */
  crash({ speed, nx, nz, end, harm = 1, most = 1, car = false }: Hit) {
    const force = (speed - HARMLESS) * harm;
    if (force <= 0 || this.repairing || this.car.tough) return;
    this.dented.emit();
    const { effects, hud, sound } = this.game,
      c = this.car.physics,
      before = this.amount,
      crash = crashAt(this.car.spec, c.yaw, { nx, nz, end }, force);
    this.car.mesh.crash(crash, c.vx, c.vz, this.car.around);
    const { damage } = this.car.spec.crash,
      hurts = car ? derbyHarm(speed, c.yaw, nx, nz, damage) : (speed - HARMLESS) * damage * WALL_HARM,
      // The cars of the computer are spared for the same moment. A wall spares nobody, or one would be safe beside it.
      broken = !this.car.fights ? crash.harm : car && this.spared > 0 ? 0 : hurts;
    if (this.car.fights && car && broken > 0) this.spared = SPARED;
    this.amount = Math.max(before, Math.min(most, before + broken));
    this.car.mesh.body.localToWorld(SCRATCH.copy(crash.at));
    effects.debris.burst(
      SCRATCH.x,
      c.y + crash.at.y,
      SCRATCH.z,
      c.vx,
      c.vz,
      Math.min(26, 4 + Math.round(force * 1.3)),
      this.car.paint,
    );
    if (this.broken && before < 1) {
      this.car.mesh.breakDown(crash.left, c.vx, c.vz);
      sound.breakDown();
      this.car.shake = 1;
      for (let i = 0; i < 14; i++)
        effects.puffs.add(SCRATCH.x, c.y + 0.4 + i * 0.06, SCRATCH.z, 1.6, i % 2 ? SMOKE : STEAM, 1.6);
      // In the derby that means something else, and there it is told.
      if (!this.car.fights) hud.toast('💥 CRASH! The car is broken', 'One button and it is as good as new.', true, 4);
    } else if (force > 7 && !this.car.fights) hud.toast('💥 Crash!', '', false, 1.4);
  }
  /** A change with the clutch makes good for some bad ones. */
  changedWell() {
    this.gearWear = Math.max(0, this.gearWear - 0.04);
  }
  /** Time to say so, and to offer the repair button. */
  private get gearsWorn() {
    return this.gearWear > 0.5;
  }
  /** Teeth of the gearbox that are left: every change without the clutch costs some, and in the end it breaks. */
  wearGears() {
    const { effects, hud, sound } = this.game,
      c = this.car.physics;
    if (this.broken || this.repairing) return;
    sound.grind();
    this.game.input.rumble(0.3, 0.8, 0.2);
    // In the derby only hits count.
    if (this.car.tough || this.car.fights) return;
    this.gearWear += GEAR_WEAR;
    if (this.gearWear < 1) {
      const often = this.gearsWorn;
      hud.toast(
        often ? '😖 CRUNCH! The gearbox will not take this much longer' : '😬 Crunch!',
        'Press the clutch while you change gears.',
        often,
        2.4,
      );
      return;
    }
    this.amount = 1;
    this.car.shake = 0.6;
    sound.knock(true);
    sound.breakDown();
    for (let i = 0; i < 10; i++) effects.puffs.add(c.x, c.y + 0.3 + i * 0.05, c.z, 1.3, i % 2 ? SMOKE : STEAM, 1.6);
    hud.toast(
      '⚙️ The gearbox is broken!',
      'Too many gears without the clutch. One button and it is as good as new.',
      true,
      5,
    );
  }

  // ---- How it is mended -------------------------------------------------------------------------

  /** One button mends everything, for free, but not while the car is racing along. */
  repair() {
    if (this.repairing) return;
    if (this.car.fights) {
      this.game.hud.toast('🔧 No repairs in the derby!', '', false, 1.5);
      return;
    }
    if (!this.amount && !this.gearWear) {
      // Only dirty: that needs no workshop.
      this.car.paintwork.clean();
      return;
    }
    // Over the ground, whichever way: backwards and sideways count as well.
    if (this.car.groundSpeed > MEND_BELOW) {
      this.game.hud.toast('🐢 Slow down to fix the car!', 'It has to be slower than 30 km/h.', false, 2);
      return;
    }
    this.startRepair();
  }
  startRepair() {
    if ((!this.amount && !this.gearWear) || this.repairing) return;
    this.repairTime = REPAIR_SECONDS;
    this.game.sound.repair();
    if (this.amount > 0.25) this.game.save.stats.repairs++;
  }
  /** Without waiting: the garage does it. */
  repairAtOnce() {
    this.gearWear = 0;
    if (!this.amount) return;
    this.car.mesh.repair();
    this.amount = this.repairTime = 0;
  }
  update(dt: number) {
    if (this.repairing) this.mend(dt);
    this.smoke(dt);
    this.loosePieces();
    // In the derby nobody mends a car, so nothing may offer it.
    this.game.hud.showFix(this.car.fights ? '' : this.offer, this.broken && !this.car.fights);
  }
  private mend(dt: number) {
    const c = this.car.physics,
      { effects, hud, time } = this.game,
      before = this.repairTime;
    this.repairTime -= dt;
    this.car.squash = 0.12 + Math.sin(time * 40) * 0.06;
    if (Math.random() < 0.5)
      effects.puffs.add(
        c.x + (Math.random() - 0.5) * 3,
        c.y + 0.4 + Math.random(),
        c.z + (Math.random() - 0.5) * 3,
        1.3,
      );
    this.car.mesh.wreck?.mend(clamp((REPAIR_SECONDS - this.repairTime) / (REPAIR_SECONDS - WHOLE_AGAIN), 0, 1));
    // The car is whole again while the dust still hides it.
    if (before > WHOLE_AGAIN && this.repairTime <= WHOLE_AGAIN) {
      this.car.mesh.repair();
      this.amount = this.gearWear = 0;
      this.car.paintwork.clean();
    }
    if (this.repairTime <= 0) {
      this.repairTime = 0;
      hud.toast('🔧 Good as new!', '', false, 1.8);
    }
  }
  /** First steam, then dark smoke, and a thick cloud from a broken engine. */
  private smoke(dt: number) {
    this.smokePause -= dt * this.amount;
    if (this.amount < 0.3 || this.smokePause > 0) return;
    this.smokePause = 0.07;
    const c = this.car.physics,
      front = this.car.spec.length * 0.4,
      dark = this.amount > 0.6 && Math.random() < 0.8;
    this.game.effects.puffs.add(
      c.x + Math.sin(c.yaw) * front,
      c.y + this.car.spec.smokeHeight,
      c.z + Math.cos(c.yaw) * front,
      0.6 + this.amount * 0.8,
      dark ? SMOKE : STEAM,
      this.broken ? 2.6 : 1 + this.amount,
    );
  }
  private loosePieces() {
    const { wreck } = this.car.mesh,
      { effects, sound } = this.game,
      c = this.car.physics;
    this.scrape = 0;
    if (!wreck) return;
    const knock = wreck.takeKnock();
    if (knock > 1.5) sound.knock(true, Math.min(1, knock * 0.12));
    if (this.car.groundSpeed < 3 || c.airborne || !wreck.scratching(SCRATCH)) return;
    this.scrape = Math.min(1, this.car.groundSpeed / 15);
    if (Math.random() < 0.6) effects.debris.spark(SCRATCH.x, c.y + 0.12, SCRATCH.z, c.vx, c.vz);
  }
  /** What the repair button says, or nothing when there is nothing to do. */
  private get offer(): string {
    const { input } = this.game,
      button = input.controllerButton('fix'),
      wheel = input.wheelConnected && !button,
      touch = input.byTouch && !wheel && !button,
      key = button ?? (wheel ? (input.bindings?.actions.fix ? 'your 🔧 button' : 'the horn') : input.keyName('fix')),
      // Whoever holds a wheel or a phone has no key to look for.
      which = wheel || touch ? '' : ` (${key})`;
    if (this.repairing) return '🔧 …';
    if (this.broken) return touch ? '🔧 Tap to fix the car' : `🔧 Press ${key} to fix the car`;
    if (this.amount > 0.12 || this.gearsWorn) return `🔧 Fix${which}`;
    return this.car.paintwork.spots() ? `🧽 Wash${which}` : '';
  }
}
