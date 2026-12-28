import * as THREE from 'three';
import type { CarInput } from '../core/controls';
import { clamp, damp } from '../core/math';
import { Signal } from '../core/signal';
import { SMOKE } from '../effects';
import { CarMesh } from '../vehicles/carMesh';
import { CarPhysics } from '../vehicles/carPhysics';
import { carSpec } from '../vehicles/catalog';
import type { MovingBody } from '../world/motion';
import type { TrafficContact } from '../world/traffic';
import type { GameContext } from './context';
import type { ChaseContact, PlayerBody } from './pursuit/roadCar';

/** Physics always moves in steps of this many seconds, so the car drives the same on every computer. */
const STEP = 1 / 120;
/** Crashes below this speed only make a noise. */
const HARMLESS = 4.5;
const REPAIR_SECONDS = 1.2;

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
  /** Shakes the camera, 0..1. */
  shake = 0;
  /** Presses the car together for a moment, after a landing. */
  squash = 0;
  /** Every bump: how fast, and whether the car is broken now. */
  readonly bumped = new Signal<[speed: number, broken: boolean]>();
  private repairTime = 0;
  private smokePause = 0;
  private bumpPause = 0;
  private stepTime = 0;
  /** Gear changes that no step has seen yet: a fast screen has frames without one. */
  private shift = { up: false, down: false };

  constructor(private readonly game: GameContext) {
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
  get chaseBody(): PlayerBody {
    return { ...this.body(this.spec.width * 0.6), yaw: this.physics.yaw, mass: this.spec.mass };
  }

  private makeMesh() {
    const spec = carSpec(this.game.save.car),
      mesh = new CarMesh(spec, this.game.save.colors[spec.id] ?? spec.defaultPaint);
    this.game.stage.scene.add(mesh.root);
    return mesh;
  }
  /** Takes the car and the paint that are chosen in the save. */
  change() {
    this.damage = this.repairTime = 0;
    this.physics.spec = carSpec(this.game.save.car);
    this.mesh.dispose();
    this.mesh = this.makeMesh();
  }
  stop() {
    this.physics.vx = this.physics.vz = 0;
  }

  // ---- Driving ----------------------------------------------------------------------------------

  drive(controls: CarInput, dt: number) {
    if (this.broken || this.repairing) {
      controls.gas = 0;
      controls.brake = Math.max(controls.brake, 0.25);
    }
    this.shift.up ||= controls.shiftUp;
    this.shift.down ||= controls.shiftDown;
    this.stepTime += dt;
    while (this.stepTime >= STEP) {
      this.physics.step({ ...controls, shiftUp: this.shift.up, shiftDown: this.shift.down }, STEP);
      this.shift.up = this.shift.down = false;
      this.hitObstacles();
      this.hearGears();
      this.stepTime -= STEP;
    }
    this.bumpPause -= dt;
  }
  private hearGears() {
    const { gearbox, speed, spec } = this.physics,
      { sound, hud, save } = this.game;
    if (gearbox.grind) {
      sound.grind();
      hud.toast('😬 Crunch!', 'Press the clutch while you change gears.', false, 2);
    } else if (gearbox.shifted) sound.shift();
    if (gearbox.mode !== 'auto' && gearbox.gear === 6 && speed > spec.gears[4] * 0.8) save.stats.sixth = 1;
  }

  // ---- Collisions -------------------------------------------------------------------------------

  private hitObstacles() {
    const c = this.physics;
    if (c.bumped) {
      this.bump({ speed: c.bumped, nx: -Math.sin(c.yaw), nz: -Math.cos(c.yaw) });
      c.bumped = 0;
    }
    // In the air over the roofs.
    if (c.y > 4) return;
    const fx = Math.sin(c.yaw),
      fz = Math.cos(c.yaw),
      offset = c.spec.length * 0.28,
      radius = c.spec.width * 0.55;
    for (const end of [1, -1]) {
      const hit = this.game.obstacles.hit(c.x + fx * offset * end, c.z + fz * offset * end, radius);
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
  }
  /** Both cars are pushed away, the lighter one further. */
  hitTraffic({ nx, nz, depth, vx, vz, push }: TrafficContact) {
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
    if (into > 3) this.game.sound.horn('beep', 0.4);
  }
  /** Police or thief; returns how fast they hit each other. */
  hitChaser(hit: ChaseContact | undefined, harm: number): number {
    if (!hit) return 0;
    const c = this.physics;
    c.x += hit.nx * hit.depth;
    c.z += hit.nz * hit.depth;
    if (hit.into > 0) {
      const share = 0.55 / this.spec.mass;
      c.vx += hit.nx * hit.into * share;
      c.vz += hit.nz * hit.into * share;
      this.bump({ speed: hit.into, nx: hit.nx, nz: hit.nz, harm });
    }
    return hit.into;
  }

  // ---- Damage -----------------------------------------------------------------------------------

  private bump(hit: Hit) {
    if (hit.speed < 1.5 || this.bumpPause > 0) return;
    this.bumpPause = 0.25;
    this.game.sound.crash(hit.speed);
    this.shake = Math.min(1, hit.speed / 14);
    this.crash(hit);
    this.bumped.emit(hit.speed, this.broken);
  }
  /** Dents, flying bits and in the end a car that does not go any more. */
  private crash({ speed, nx, nz, end = 0, harm = 1 }: Hit) {
    const force = (speed - HARMLESS) * harm;
    if (force <= 0 || this.repairing) return;
    const { effects, hud } = this.game,
      c = this.physics,
      { width, length, crash } = this.spec;
    const sin = Math.sin(c.yaw),
      cos = Math.cos(c.yaw),
      before = this.damage;
    // Where it was hit, in the space of the car: x to its left, z to the front.
    const left = -(nx * cos - nz * sin),
      front = -(nx * sin + nz * cos),
      side = end || Math.sign(front);
    const at = new THREE.Vector3(left * width * 0.48, crash.height, side * length * 0.28 + front * length * 0.22),
      depth = Math.min(0.5, 0.06 + force * 0.024);
    this.mesh.dents.hit(
      at,
      new THREE.Vector3(-left * depth, -depth * 0.15, -front * depth),
      Math.min(1.7, 0.75 + force * 0.045),
    );
    this.damage = Math.min(1, before + force * crash.damage);
    effects.debris.burst(
      c.x - nx * width * 0.5 + sin * at.z * 0.6,
      c.y + at.y,
      c.z - nz * width * 0.5 + cos * at.z * 0.6,
      c.vx,
      c.vz,
      Math.min(22, 3 + Math.round(force)),
      this.paint,
    );
    if (this.broken && before < 1) {
      this.mesh.broken = true;
      hud.toast('💥 CRASH! The car is broken', 'One button and it is as good as new.', true, 4);
    } else if (force > 7) hud.toast('💥 Crash!', '', false, 1.4);
  }
  /** One button mends everything, for free. */
  repair() {
    if (!this.damage || this.repairing) return;
    this.repairTime = REPAIR_SECONDS;
    this.game.sound.repair();
    if (this.damage > 0.25) this.game.save.stats.repairs++;
  }
  /** Without waiting: the garage does it. */
  repairAtOnce() {
    if (!this.damage) return;
    this.mesh.dents.repair();
    this.mesh.broken = false;
    this.damage = this.repairTime = 0;
  }
  updateDamage(dt: number) {
    const c = this.physics,
      { effects, hud, time } = this.game;
    if (this.repairing) {
      const before = this.repairTime;
      this.repairTime -= dt;
      this.squash = 0.12 + Math.sin(time * 40) * 0.06;
      if (Math.random() < 0.5)
        effects.puffs.add(
          c.x + (Math.random() - 0.5) * 3,
          c.y + 0.4 + Math.random(),
          c.z + (Math.random() - 0.5) * 3,
          1.3,
        );
      // The car is whole again while the dust still hides it.
      if (before > 0.5 && this.repairTime <= 0.5) {
        this.mesh.dents.repair();
        this.mesh.broken = false;
        this.damage = 0;
      }
      if (this.repairTime <= 0) {
        this.repairTime = 0;
        hud.toast('🔧 Good as new!', '', false, 1.8);
      }
    }
    this.smokePause -= dt * this.damage;
    if (this.damage > 0.45 && this.smokePause < 0) {
      this.smokePause = 0.07;
      const front = this.spec.length * 0.4;
      effects.puffs.add(
        c.x + Math.sin(c.yaw) * front,
        c.y + this.spec.smokeHeight,
        c.z + Math.cos(c.yaw) * front,
        0.7 + this.damage * 0.7,
        SMOKE,
      );
    }
    this.showRepairButton();
    this.mesh.cockpit.crack.visible = this.damage > 0.5;
  }
  private showRepairButton() {
    const { input, hud } = this.game,
      wheel = input.wheelConnected,
      key = wheel ? (input.bindings?.actions.fix ? 'your 🔧 button' : 'the horn') : 'F';
    const text = this.repairing
      ? '🔧 …'
      : this.broken
        ? `🔧 Press ${key} to fix the car`
        : this.damage > 0.12
          ? wheel
            ? '🔧 Fix'
            : '🔧 Fix (F)'
          : '';
    hud.showFix(text, this.broken);
  }

  // ---- What it looks and sounds like ------------------------------------------------------------

  sing(gas: number, speed: number, dt: number) {
    const { gearbox, slip, airborne } = this.physics,
      silent = this.broken || this.repairing;
    this.game.sound.drive(
      silent ? 0 : Math.max(0.01, gearbox.rev),
      silent ? 0 : gas,
      airborne ? 0 : slip,
      speed,
      this.spec.engineTone,
      dt,
    );
  }
  /** Puts the model where the physics is. */
  pose(dt: number, sitting: boolean) {
    const c = this.physics,
      { time } = this.game,
      { root, body } = this.mesh;
    this.squash = damp(this.squash, 0, 7, dt);
    root.position.set(c.x, c.y + 0.08, c.z);
    root.rotation.set(c.pitch, c.yaw, 0, 'YXZ');
    body.rotation.z = c.roll;
    body.position.y = -this.squash * Math.cos(time * 22) * 0.8 + Math.sin(time * 40) * 0.004 * (1 + c.gearbox.rev * 2);
    this.mesh.sitInside(sitting);
  }
}
