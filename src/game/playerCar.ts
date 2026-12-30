import * as THREE from 'three';
import type { CarInput } from '../core/controls';
import { clamp, damp, wrapAngle } from '../core/math';
import { Signal } from '../core/signal';
import { SMOKE, STEAM } from '../effects';
import { CarMesh } from '../vehicles/carMesh';
import { CarPhysics } from '../vehicles/carPhysics';
import { type CarSpec, carSpec } from '../vehicles/catalog';
import type { Surroundings } from '../vehicles/looseMotion';
import { crashAt } from '../vehicles/wreck';
import { wreckParts } from '../vehicles/wreckParts';
import type { TrafficContact } from '../world/driver';
import type { Contact, MovingBody } from '../world/motion';
import type { GameContext } from './context';
import type { ChaseContact, PlayerBody } from './pursuit/roadCar';

/** Physics always moves in steps of this many seconds, so the car drives the same on every computer. */
const STEP = 1 / 120;
/** Seven changes without the clutch in a row. */
const GEAR_WEAR = 0.15;
/** Longer cars than this, in metres, need more than two circles for their shape. */
const LONG = 5;
/** Crashes below this speed only make a noise. */
const HARMLESS = 4.5;
/** How high a thing may be, in metres, so that a car rolls over it. A big wheel climbs higher than its axle, a small one hardly over a stone. */
export const climbs = ({ wheelRadius, offroad }: CarSpec) => wheelRadius * (offroad ? 1.5 : 1.2);
const REPAIR_SECONDS = 1.4,
  /** The pieces are back on the car when this much of it is left. */
  WHOLE_AGAIN = 0.45;
/** Engine speed at full gas while the car hardly moves yet. */
const SETTING_OFF = 0.4;
const SCRATCH = new THREE.Vector3();

/** Where the car was hit: (nx, nz) points from the obstacle to the car, `end` is 1 for the front, -1 for the back. */
interface Hit {
  speed: number;
  nx: number;
  nz: number;
  end?: number;
  /** How much of the usual damage it does. */
  harm?: number;
}

/** The car of the player: how it moves, what it hits, how it breaks and how it is mended. */
export class PlayerCar {
  readonly physics: CarPhysics;
  mesh: CarMesh;
  /** 0 is new, 1 is broken: the car stops until somebody presses the button. */
  damage = 0;
  /** 0 is new, at 1 the gearbox breaks. */
  private gearWear = 0;
  /** Shakes the camera, 0..1. */
  shake = 0;
  /** Presses the car together for a moment, after a landing. */
  squash = 0;
  /** Metres that the car stands higher because it rolls over something. */
  private lift = 0;
  /** Every bump: how fast, and whether the car is broken now. */
  readonly bumped = new Signal<[speed: number, broken: boolean]>();
  private repairTime = 0;
  private smokePause = 0;
  private bumpPause = 0;
  private stepTime = 0;
  /** How far the car went in its last step. */
  private moved = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  /** Gear changes that no step has seen yet: a fast screen has frames without one. */
  private shift = { up: false, down: false };

  private readonly around: Surroundings;

  constructor(private readonly game: GameContext) {
    this.around = {
      scene: game.stage.scene,
      ground: (x, z) => game.ground.height(x, z, this.physics.y + 1),
      wall: (x, z, radius) => game.obstacles.hit(x, z, radius, this.physics.y + 0.5),
    };
    this.physics = new CarPhysics(carSpec(game.save.car), game.ground);
    this.mesh = this.makeMesh();
  }

  get spec() {
    return this.physics.spec;
  }
  get paint() {
    return this.game.save.colors[this.spec.id] ?? this.spec.defaultPaint;
  }
  /** Speed over the ground in m/s, also sideways. */
  get velocity() {
    return Math.hypot(this.physics.vx, this.physics.vz);
  }
  get broken() {
    return this.damage >= 1;
  }
  get repairing() {
    return this.repairTime > 0;
  }
  /** The car as a circle that others can run into. */
  body(radius: number): MovingBody {
    const { x, y, z, vx, vz } = this.physics;
    return { x, y, z, vx, vz, r: radius };
  }
  /** What other cars can touch. A bus is more than its middle. */
  get outline(): MovingBody {
    const { length, width } = this.spec,
      { yaw } = this.physics,
      r = width * 0.6,
      reach = length / 2 - r;
    return {
      ...this.body(r),
      long: length > LONG ? { x: Math.sin(yaw) * reach, z: Math.cos(yaw) * reach } : undefined,
    };
  }
  /** What knocks over cones and makes people jump. In front of a long car that is its nose, and not the middle. */
  get nose(): MovingBody {
    const { length } = this.spec,
      { yaw } = this.physics,
      r = Math.min(length * 0.36, 1.7),
      ahead = length > LONG ? (length / 2 - 0.65 - r) * (this.physics.speed < 0 ? -1 : 1) : 0,
      body = this.body(r);
    return { ...body, x: body.x + Math.sin(yaw) * ahead, z: body.z + Math.cos(yaw) * ahead };
  }
  get chaseBody(): PlayerBody {
    return { ...this.outline, yaw: this.physics.yaw, mass: this.spec.mass };
  }

  private makeMesh() {
    const spec = carSpec(this.game.save.car),
      mesh = new CarMesh(spec, this.game.save.colors[spec.id] ?? spec.defaultPaint);
    this.game.stage.scene.add(mesh.root);
    return mesh;
  }
  /** Takes the car and the paint that are chosen in the save. */
  change() {
    this.damage = this.repairTime = this.gearWear = 0;
    this.physics.spec = carSpec(this.game.save.car);
    // Now there is time to saw it into pieces, and in its first crash there is none.
    wreckParts(this.physics.spec);
    this.mesh.dispose();
    this.mesh = this.makeMesh();
    this.game.sound.setEngine(this.spec.engine);
  }
  stop() {
    this.physics.vx = this.physics.vz = 0;
  }
  /** Takes away a share of the speed, `share` in a second. */
  holdBack(share: number, dt: number) {
    const c = this.physics,
      left = Math.exp(-share * dt);
    c.vx *= left;
    c.vz *= left;
  }

  // ---- Driving ----------------------------------------------------------------------------------

  drive(controls: CarInput, dt: number) {
    if (this.broken || this.repairing) {
      controls.gas = 0;
      if (this.physics.speed > 1 && this.physics.gearbox.gear >= 0) controls.brake = Math.max(controls.brake, 0.25);
      else {
        // An automatic car that stands takes the brake for "backwards please".
        controls.brake = 0;
        controls.handbrake = true;
      }
    }
    this.shift.up ||= controls.shiftUp;
    this.shift.down ||= controls.shiftDown;
    this.stepTime += dt;
    while (this.stepTime >= STEP) {
      const { x, y, z, yaw, pitch, roll } = this.physics;
      this.physics.step({ ...controls, shiftUp: this.shift.up, shiftDown: this.shift.down }, STEP);
      this.shift.up = this.shift.down = false;
      this.hitObstacles();
      this.hearGears();
      this.stepTime -= STEP;
      // Here and not later: when another car pushes this one aside, that is no movement that goes on.
      const c = this.physics;
      this.moved = {
        x: c.x - x,
        y: c.y - y,
        z: c.z - z,
        yaw: wrapAngle(c.yaw - yaw),
        pitch: c.pitch - pitch,
        roll: c.roll - roll,
      };
    }
    this.bumpPause -= dt;
  }
  /**
   * Time does not stop between two steps: a picture shows the car as far on as it is by now. Without that it would
   * jump a little too far in one picture and not far enough in the next, even when all frames have the same length.
   */
  atThisMoment(show: () => void) {
    const c = this.physics,
      { moved } = this,
      part = this.stepTime / STEP;
    const { x, y, z, yaw, pitch, roll } = c;
    c.x += moved.x * part;
    c.y += moved.y * part;
    c.z += moved.z * part;
    c.yaw = wrapAngle(yaw + moved.yaw * part);
    c.pitch += moved.pitch * part;
    c.roll += moved.roll * part;
    show();
    Object.assign(c, { x, y, z, yaw, pitch, roll });
  }
  private hearGears() {
    const { gearbox, speed, spec } = this.physics,
      { sound, save } = this.game;
    if (gearbox.grind) this.wearGears();
    else if (gearbox.shifted) {
      sound.shift();
      // Good changes are forgiven some old ones.
      if (gearbox.mode === 'clutch') this.gearWear = Math.max(0, this.gearWear - 0.04);
    }
    if (gearbox.mode !== 'auto' && gearbox.gear === 6 && speed > spec.gears[4] * 0.8) save.stats.sixth = 1;
  }

  /** Time to say so, and to offer the repair button. */
  private get gearsWorn() {
    return this.gearWear > 0.5;
  }
  /** Teeth of the gearbox that are left: every change without the clutch costs some, and in the end it breaks. */
  private wearGears() {
    const { effects, hud, sound } = this.game,
      c = this.physics;
    if (this.broken || this.repairing) return;
    sound.grind();
    this.game.input.rumble(0.3, 0.8, 0.2);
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
    this.damage = 1;
    this.shake = 0.6;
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

  // ---- Collisions -------------------------------------------------------------------------------

  private hitObstacles() {
    const c = this.physics,
      wheels = { climbs: climbs(c.spec), over: 0 };
    if (c.bumped) {
      this.bump({ speed: c.bumped, nx: -Math.sin(c.yaw), nz: -Math.cos(c.yaw) });
      c.bumped = 0;
    }
    // In the air over the roofs.
    if (c.airborne && c.y - this.game.ground.height(c.x, c.z, c.y) > 4) return;
    const fx = Math.sin(c.yaw),
      fz = Math.cos(c.yaw),
      radius = c.spec.width * 0.55,
      offset = Math.max(c.spec.length * 0.28, c.spec.length / 2 - radius);
    // Between the two ends of a long car there would be room for a lamp post.
    for (const end of c.spec.length > LONG ? [1, -1, 0] : [1, -1]) {
      const hit = this.game.obstacles.hit(c.x + fx * offset * end, c.z + fz * offset * end, radius, c.y + 0.5, wheels);
      if (!hit) continue;
      c.x += hit.nx * hit.depth;
      c.z += hit.nz * hit.depth;
      const into = -(c.vx * hit.nx + c.vz * hit.nz);
      if (into <= 0) continue;
      c.vx += hit.nx * into * 1.3;
      c.vz += hit.nz * into * 1.3;
      c.vx *= 0.985;
      c.vz *= 0.985;
      // The end that hits is pushed aside, which turns the car along the wall.
      c.yawRate += clamp((fz * hit.nx - fx * hit.nz) * end * into * 0.12, -2, 2);
      this.bump({ speed: into, nx: hit.nx, nz: hit.nz, end });
    }
    this.rollOver(c.airborne ? 0 : wheels.over);
  }
  /** Stones and rails that are low enough for these wheels: one feels them, and that is all. */
  private rollOver(high: number) {
    if (high && this.lift < 0.05 && this.velocity > 2) {
      this.shake = Math.max(this.shake, 0.25);
      this.game.sound.knock(false);
      this.game.input.rumble(0.3, 0.3, 0.12);
    }
    this.lift = damp(this.lift, high * 0.5, 14, STEP);
  }
  /** Both cars are pushed away, the lighter one further. */
  hitTraffic({ nx, nz, depth, vx, vz, push, mesh, yaw }: TrafficContact) {
    const c = this.physics,
      into = -((c.vx - vx) * nx + (c.vz - vz) * nz);
    c.x += nx * depth;
    c.z += nz * depth;
    if (into <= 0.5) return;
    const share = this.spec.mass / (this.spec.mass + 1.1);
    c.vx += nx * into * 1.3 * (1 - share);
    c.vz += nz * into * 1.3 * (1 - share);
    push(vx - nx * into * 1.3 * share, vz - nz * into * 1.3 * share);
    this.bump({ speed: into, nx, nz, harm: 0.7 });
    this.dentOther(mesh, yaw, nx, nz, into, vx, vz);
    if (into > 3) this.game.sound.horn('beep', 0.4);
  }
  /** Something that moves and does not mind being hit, such as a train: only the car of the player is pushed. */
  hitThing({ nx, nz, depth, vx, vz }: Contact & { vx: number; vz: number }) {
    const c = this.physics,
      into = -((c.vx - vx) * nx + (c.vz - vz) * nz);
    c.x += nx * depth;
    c.z += nz * depth;
    if (into <= 0) return;
    c.vx += nx * into * 1.25;
    c.vz += nz * into * 1.25;
    this.bump({ speed: into, nx, nz, harm: 0.7 });
  }
  /** Police or thief; returns how fast they hit each other. Being hit from behind makes the car faster only if `pushes`. */
  hitChaser(hit: ChaseContact | undefined, harm: number, pushes = true): number {
    if (!hit) return 0;
    const c = this.physics;
    c.x += hit.nx * hit.depth;
    c.z += hit.nz * hit.depth;
    if (hit.into > 0) {
      const share = (0.55 / this.spec.mass) * hit.into,
        speed = Math.hypot(c.vx, c.vz),
        ahead = speed < 1 || pushes ? 0 : Math.max(0, (hit.nx * c.vx + hit.nz * c.vz) / speed);
      c.vx += (hit.nx - (ahead * c.vx) / (speed || 1)) * share;
      c.vz += (hit.nz - (ahead * c.vz) / (speed || 1)) * share;
      this.bump({ speed: hit.into, nx: hit.nx, nz: hit.nz, harm });
      const { mesh, yaw } = hit.car;
      this.dentOther(mesh, yaw, hit.nx, hit.nz, hit.into, 0, 0);
    }
    return hit.into;
  }

  // ---- Damage -----------------------------------------------------------------------------------

  private bump(hit: Hit) {
    if (hit.speed < 1.5 || this.bumpPause > 0) return;
    this.bumpPause = 0.25;
    this.game.sound.crash(hit.speed);
    this.shake = Math.min(1, hit.speed / 14);
    this.game.input.rumble(hit.speed / 16, 0.3 + hit.speed / 30, 0.15 + Math.min(0.35, hit.speed / 50));
    this.crash(hit);
    this.bumped.emit(hit.speed, this.broken);
  }
  /** Dents, pieces that come off, and in the end a car that does not go any more. */
  private crash({ speed, nx, nz, end, harm = 1 }: Hit) {
    const force = (speed - HARMLESS) * harm;
    if (force <= 0 || this.repairing) return;
    const { effects, hud, sound } = this.game,
      c = this.physics,
      before = this.damage,
      crash = crashAt(this.spec, c.yaw, { nx, nz, end }, force);
    this.mesh.crash(crash, c.vx, c.vz, this.around);
    this.damage = Math.min(1, before + crash.harm);
    this.mesh.body.localToWorld(SCRATCH.copy(crash.at));
    effects.debris.burst(
      SCRATCH.x,
      c.y + crash.at.y,
      SCRATCH.z,
      c.vx,
      c.vz,
      Math.min(26, 4 + Math.round(force * 1.3)),
      this.paint,
    );
    if (this.broken && before < 1) {
      this.mesh.breakDown(crash.left, c.vx, c.vz);
      sound.breakDown();
      this.shake = 1;
      for (let i = 0; i < 14; i++)
        effects.puffs.add(SCRATCH.x, c.y + 0.4 + i * 0.06, SCRATCH.z, 1.6, i % 2 ? SMOKE : STEAM, 1.6);
      hud.toast('💥 CRASH! The car is broken', 'One button and it is as good as new.', true, 4);
    } else if (force > 7) hud.toast('💥 Crash!', '', false, 1.4);
  }
  /** The other car gets its share. It never breaks down, because its driver wants to go on. */
  private dentOther(mesh: CarMesh, yaw: number, nx: number, nz: number, speed: number, vx: number, vz: number) {
    const force = (speed - HARMLESS) * 0.8;
    if (force > 0) mesh.crash(crashAt(mesh.spec, yaw, { nx: -nx, nz: -nz }, force), vx, vz, this.around);
  }
  /** One button mends everything, for free. */
  repair() {
    if ((!this.damage && !this.gearWear) || this.repairing) return;
    this.repairTime = REPAIR_SECONDS;
    this.game.sound.repair();
    if (this.damage > 0.25) this.game.save.stats.repairs++;
  }
  /** Without waiting: the garage does it. */
  repairAtOnce() {
    this.gearWear = 0;
    if (!this.damage) return;
    this.mesh.repair();
    this.damage = this.repairTime = 0;
  }
  updateDamage(dt: number) {
    if (this.repairing) this.mend(dt);
    this.smoke(dt);
    this.loosePieces();
    this.showRepairButton();
  }
  private mend(dt: number) {
    const c = this.physics,
      { effects, hud, time } = this.game,
      before = this.repairTime;
    this.repairTime -= dt;
    this.squash = 0.12 + Math.sin(time * 40) * 0.06;
    if (Math.random() < 0.5)
      effects.puffs.add(
        c.x + (Math.random() - 0.5) * 3,
        c.y + 0.4 + Math.random(),
        c.z + (Math.random() - 0.5) * 3,
        1.3,
      );
    this.mesh.wreck?.mend(clamp((REPAIR_SECONDS - this.repairTime) / (REPAIR_SECONDS - WHOLE_AGAIN), 0, 1));
    // The car is whole again while the dust still hides it.
    if (before > WHOLE_AGAIN && this.repairTime <= WHOLE_AGAIN) {
      this.mesh.repair();
      this.damage = this.gearWear = 0;
    }
    if (this.repairTime <= 0) {
      this.repairTime = 0;
      hud.toast('🔧 Good as new!', '', false, 1.8);
    }
  }
  /** First steam, then dark smoke, and a thick cloud from a broken engine. */
  private smoke(dt: number) {
    this.smokePause -= dt * this.damage;
    if (this.damage < 0.3 || this.smokePause > 0) return;
    this.smokePause = 0.07;
    const c = this.physics,
      front = this.spec.length * 0.4,
      dark = this.damage > 0.6 && Math.random() < 0.8;
    this.game.effects.puffs.add(
      c.x + Math.sin(c.yaw) * front,
      c.y + this.spec.smokeHeight,
      c.z + Math.cos(c.yaw) * front,
      0.6 + this.damage * 0.8,
      dark ? SMOKE : STEAM,
      this.broken ? 2.6 : 1 + this.damage,
    );
  }
  /** How loud a hanging bumper scratches along the road. */
  private scrape = 0;
  private loosePieces() {
    const { wreck } = this.mesh,
      { effects, sound } = this.game,
      c = this.physics;
    this.scrape = 0;
    if (!wreck) return;
    const knock = wreck.takeKnock();
    if (knock > 1.5) sound.knock(true, Math.min(1, knock * 0.12));
    if (this.velocity < 3 || c.airborne || !wreck.scratching(SCRATCH)) return;
    this.scrape = Math.min(1, this.velocity / 15);
    if (Math.random() < 0.6) effects.debris.spark(SCRATCH.x, c.y + 0.12, SCRATCH.z, c.vx, c.vz);
  }
  private showRepairButton() {
    const { input, hud } = this.game,
      button = input.controllerButton('fix'),
      wheel = input.wheelConnected && !button,
      touch = input.byTouch && !wheel && !button,
      key = button ?? (wheel ? (input.bindings?.actions.fix ? 'your 🔧 button' : 'the horn') : 'F');
    const text = this.repairing
      ? '🔧 …'
      : this.broken
        ? touch
          ? '🔧 Tap to fix the car'
          : `🔧 Press ${key} to fix the car`
        : this.damage > 0.12 || this.gearsWorn
          ? wheel || touch
            ? '🔧 Fix'
            : `🔧 Fix (${key})`
          : '';
    hud.showFix(text, this.broken);
  }

  // ---- What it looks and sounds like ------------------------------------------------------------

  sing(speed: number, dt: number) {
    const { gearbox, slip, airborne } = this.physics,
      gas = gearbox.throttle;
    // The clutch slips when the car sets off, so the engine is faster than the wheels.
    const free = Math.abs(gearbox.gear) === 1 ? gas * SETTING_OFF : 0;
    this.game.sound.drive(
      {
        engine: {
          rev: Math.max(gearbox.rev, free),
          load: gearbox.shifting ? gas * 0.15 : gas,
          damage: this.damage,
          running: !this.broken && !this.repairing,
          inside: this.game.save.view === 'inside',
        },
        slip: airborne ? 0 : slip,
        speed,
        scrape: this.scrape,
      },
      dt,
    );
  }
  /** Puts the model where the physics is. */
  pose(dt: number, sitting: boolean) {
    const c = this.physics,
      { time } = this.game,
      { root, body } = this.mesh;
    this.squash = damp(this.squash, 0, 7, dt);
    root.position.set(c.x, c.y + 0.08 + this.lift, c.z);
    root.rotation.set(c.pitch, c.yaw, c.lean, 'YXZ');
    const { tilt } = this.mesh;
    body.rotation.set(tilt.x, 0, c.roll + tilt.y);
    body.position.y =
      tilt.z - this.squash * Math.cos(time * 22) * 0.8 + Math.sin(time * 40) * 0.004 * (1 + c.gearbox.rev * 2);
    this.mesh.sitInside(sitting);
  }
}
