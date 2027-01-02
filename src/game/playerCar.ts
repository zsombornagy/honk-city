import * as THREE from 'three';
import type { CarInput } from '../core/controls';
import { clamp, damp, wrapAngle } from '../core/math';
import { Signal } from '../core/signal';
import { SMOKE, STEAM } from '../effects';
import type { Cabin } from '../effects/debris';
import { derbyHarm, SPARED, WALL_HARM } from '../rules/derbyDriver';
import type { View } from '../rules/save';
import { CarMesh } from '../vehicles/carMesh';
import { carParts } from '../vehicles/carParts';
import { CarPhysics } from '../vehicles/carPhysics';
import type { Surroundings } from '../vehicles/looseMotion';
import type { Ride } from '../vehicles/ride';
import type { Setup } from '../vehicles/tuning';
import { setupOf, tunedCar } from '../vehicles/tuningShop';
import { crashAt } from '../vehicles/wreck';
import { wreckParts } from '../vehicles/wreckParts';
import type { TrafficContact } from '../world/driver';
import { type Contact, type MovingBody, outlineOf } from '../world/motion';
import { FIELD, keepOnField } from '../world/plan';
import type { GameContext } from './context';
import type { ChaseContact, PlayerBody } from './pursuit/roadCar';

/** Physics always moves in steps of this many seconds, so the car drives the same on every computer. */
const STEP = 1 / 120;
/** So fast, in m/s, a car slides off a wall that it stands across. */
const SLIDE = 3;
/** So far, in metres, a car that has slid off a wall is pushed away from it in one step. All at once would be a jump. */
const NUDGE = 0.06;
/** Seven changes without the clutch in a row. */
const GEAR_WEAR = 0.15;
/** Longer cars than this, in metres, need more than two circles for their shape. */
const LONG = 5;
/** Crashes below this speed only make a noise. */
const HARMLESS = 4.5;
/** Metres over the ground. */
const ALOFT = 25;
/** What is left of the speed of the car after it has knocked something away. */
const KNOCKED = 0.985;
/** A tree is heavier than a fence: what is left of the speed, how hard it hits for each m/s, and the damage that trees can do at most. Alone they never stop a car. */
const TREE = { keeps: 0.92, hits: 0.6, harm: 0.35, most: 0.9 };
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
  /** It was another car, and not a wall. */
  car?: boolean;
  /** The damage of the car never gets higher than this because of it. */
  most?: number;
}

/** Metres a second: 30 km/h. Faster than that no car is mended. */
const MEND_BELOW = 30 / 3.6;

/** Tyres without air: for so many seconds, with so much of their grip, and how much they hold the car back. Nobody has to stop and change a wheel. */
const FLAT = { seconds: 7, holds: 0.55, drags: 0.2 };
/** Seconds from one jump to the next: who jumps too early has to wait. */
const JUMP_PAUSE = 1.5;
const FUNNY = new Set<string>(['duck', 'hotdog', 'monster', 'hotrod', 'rocket', 'limo']);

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
  /** Every bump: how fast, and whether the car is broken now. */
  readonly bumped = new Signal<[speed: number, broken: boolean]>();
  /** Every dent, also from a tree, about which nobody else hears. */
  readonly dented = new Signal();
  private repairTime = 0;
  private smokePause = 0;
  private bumpPause = 0;
  private stepTime = 0;
  /** How far the car went in its last step. */
  private moved = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  /** It is just sliding off a wall, and an end that comes out of that wall must not jump. */
  private gently = false;
  /** Gear changes that no step has seen yet: a fast screen has frames without one. */
  private shift = { up: false, down: false };

  /** What is driven instead of the car: then `physics` only says where that is. */
  ride?: Ride;
  readonly around: Surroundings;

  constructor(private readonly game: GameContext) {
    this.around = {
      scene: game.stage.scene,
      ground: (x, z) => game.ground.height(x, z, this.physics.y + 1),
      wall: (x, z, radius) => game.obstacles.hit(x, z, radius, this.physics.y + 0.5),
    };
    this.physics = new CarPhysics(this.tuned, game.ground);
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
    if (this.ride) return this.rideBody(this.ride);
    return outlineOf(this.spec, this.physics);
  }
  /** What knocks over cones and makes people jump. In front of a long car that is its nose, and not the middle. */
  get nose(): MovingBody {
    if (this.ride) return this.rideBody(this.ride);
    const { length } = this.spec,
      { yaw } = this.physics,
      r = Math.min(length * 0.36, 1.7),
      ahead = length > LONG ? (length / 2 - 0.65 - r) * (this.physics.speed < 0 ? -1 : 1) : 0,
      body = this.body(r);
    return { ...body, x: body.x + Math.sin(yaw) * ahead, z: body.z + Math.cos(yaw) * ahead };
  }
  /** Of a long one only the nose is in the way of others. */
  private rideBody({ nose, radius, pose: { yaw } }: Ride): MovingBody {
    const body = this.body(radius),
      ahead = Math.max(0, nose - radius);
    return { ...body, x: body.x + Math.sin(yaw) * ahead, z: body.z + Math.cos(yaw) * ahead };
  }
  get chaseBody(): PlayerBody {
    return { ...this.outline, yaw: this.physics.yaw, mass: this.spec.mass };
  }

  /** People stop and take a picture of it: a duck on wheels, a bus as long as a limousine, or something silly on the roof. */
  get funny() {
    const { spec } = this;
    return !this.ride && (FUNNY.has(spec.id) || !!spec.stretch || (spec.style?.roof ?? 'usual') !== 'usual');
  }
  /** Here nothing breaks: the cars are toys in a game with a ball. */
  tough = false;
  /** The derby runs: hits count as the rules say, nobody leaves the field, and nobody is mended. */
  fights = false;
  /** Seconds until the tyres are as good as new again. */
  private flat = 0;
  /** Seconds after a hit in the derby in which no other one counts. */
  private spared = 0;
  private jumpPause = 0;
  /** The wheels have left the ground because of the horn. That is no stunt. */
  hopped = false;
  /** Jumps, if it has wheels on the ground. Returns whether it did. */
  jump(): boolean {
    if (this.ride || this.broken || this.jumpPause > 0 || !this.physics.jump()) return false;
    this.jumpPause = JUMP_PAUSE;
    this.hopped = true;
    const { x, y, z } = this.physics;
    for (let i = 0; i < 6; i++)
      this.game.effects.puffs.add(x + Math.sin(i) * 0.9, y + 0.1, z + Math.cos(i) * 0.9, 0.9, STEAM, 0.7);
    this.game.sound.boing();
    this.game.input.rumble(0.35, 0.3, 0.1);
    return true;
  }
  /** It has landed on somebody's roof in the derby. */
  bounceOff() {
    this.physics.vy = 5.5;
    this.game.sound.boing();
    this.game.input.rumble(0.6, 0.5, 0.15);
  }
  /** From where one sees the car now. Under water there is nothing to see, so whoever sits there looks on from behind until their eyes are out of it again. */
  get view(): View {
    const { view } = this.game.save,
      { depth } = this.physics;
    if ((view !== 'inside' && view !== 'bonnet') || this.ride || depth < 0.7) return view;
    const eyes =
      view === 'inside' ? carParts(this.spec).seat.eye[1] + (this.spec.lift ?? 0) : this.spec.bonnetView.height;
    return depth > eyes - 0.2 ? 'behind' : view;
  }
  /** Parts on a test drive, instead of those that are paid. */
  trial?: Setup;
  /** In some races all cars are as they came. */
  plain = false;
  /** What is in the car now. */
  get setup(): Setup {
    return this.plain ? {} : (this.trial ?? setupOf(this.game.save));
  }
  private get tuned() {
    return tunedCar(this.game.save, this.setup);
  }
  private makeMesh() {
    const spec = this.tuned,
      mesh = new CarMesh(spec, this.game.save.colors[spec.id] ?? spec.defaultPaint);
    this.game.stage.scene.add(mesh.root);
    return mesh;
  }
  /** Takes the car and the paint that are chosen in the save. */
  change() {
    // The new paint has no blots. Others only hear of that as a washing.
    if (!this.ride) this.paintwork.clean();
    this.damage = this.repairTime = this.gearWear = 0;
    this.physics.spec = this.tuned;
    // Now there is time to saw it into pieces, and in its first crash there is none.
    wreckParts(this.physics.spec);
    this.mesh.dispose();
    this.mesh = this.makeMesh();
    // In a plane the car waits out of sight, whatever is done to it.
    this.mesh.root.visible = !this.ride;
    if (!this.ride) this.game.sound.setEngine(this.spec.engine);
  }
  /** Flies so high that nothing and nobody on the ground notices. */
  get aloft() {
    const { x, y, z } = this.physics;
    return !!this.ride && y - this.game.ground.height(x, z) > ALOFT;
  }
  /** Gets into something else. The car waits, whole again and out of sight. */
  board(ride: Ride) {
    this.repairAtOnce();
    this.ride = ride;
    // Or its mirror would go on being painted
    this.mesh.sitInside(false);
    this.mesh.root.visible = false;
    this.game.sound.setEngine(ride.voice);
    this.followRide(ride);
    this.forgetSteps();
  }
  /** Back into the car, which stands at this place. */
  leaveRide(x: number, z: number, yaw: number, y?: number) {
    this.ride = undefined;
    this.mesh.root.visible = true;
    this.physics.place(x, z, yaw, y);
    this.game.sound.setEngine(this.spec.engine);
    this.forgetSteps();
  }
  /** After the car was put somewhere: what it did at the old place does not go on. */
  forgetSteps() {
    this.stepTime = 0;
    this.moved = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  }
  /** Everybody else asks the car where the player is. */
  private followRide({ pose, axes }: Ride) {
    const c = this.physics,
      { x, y, z, yaw, pitch, roll, speed } = pose;
    Object.assign(c, { x, y, z, yaw, pitch, roll, vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed, vy: 0 });
    // It goes where its nose points, and in a dive that is not where the map says.
    if (axes) Object.assign(c, { vx: axes.ahead.x * speed, vy: axes.ahead.y * speed, vz: axes.ahead.z * speed });
    c.airborne = false;
    c.landed = c.bumped = c.slip = 0;
  }
  private stepRide(ride: Ride, controls: CarInput) {
    ride.step(controls, STEP);
    this.followRide(ride);
    const { x, y, z } = this.physics,
      hit = this.game.obstacles.hit(x, z, ride.radius, y + 0.5, (thing) => this.knockAway(thing));
    if (!hit) return;
    if (hit.top !== undefined && ride.hop(hit.top)) {
      this.followRide(ride);
      return;
    }
    const into = ride.bounce(hit.nx, hit.nz, hit.depth);
    this.followRide(ride);
    if (into < 2 || this.bumpPause > 0) return;
    this.bumpPause = 0.4;
    this.shake = 0.5;
    this.game.sound.boing();
    this.game.input.rumble(0.6, 0.6, 0.25);
    for (let i = 0; i < 6; i++) this.game.effects.puffs.add(x, y + 1 + i * 0.2, z, 1.6);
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

  /** Over spikes. For some seconds the car slides and is slow, and then the tyres have pumped themselves up again. */
  puncture(): boolean {
    if (this.ride || this.flat > 0 || this.tough) return false;
    this.flat = FLAT.seconds;
    this.game.sound.hiss();
    this.game.input.rumble(0.5, 0.5, 0.4);
    return true;
  }

  // ---- Driving ----------------------------------------------------------------------------------

  drive(controls: CarInput, dt: number) {
    if (this.repairing) {
      controls.gas = 0;
      controls.handbrake = true;
      // The pedal helps as long as the car rolls. For an automatic car that stands it would mean "backwards please".
      if (this.physics.speed < 1 || this.physics.gearbox.gear < 0) controls.brake = 0;
    } else if (this.broken) {
      controls.gas = 0;
      if (this.physics.speed > 1 && this.physics.gearbox.gear >= 0) controls.brake = Math.max(controls.brake, 0.25);
      else {
        // An automatic car that stands takes the brake for "backwards please".
        controls.brake = 0;
        controls.handbrake = true;
      }
    }
    if (this.flat > 0) {
      this.flat -= dt;
      this.holdBack(FLAT.drags, dt);
    }
    this.physics.hold = this.flat > 0 ? FLAT.holds : 1;
    this.shift.up ||= controls.shiftUp;
    this.shift.down ||= controls.shiftDown;
    this.stepTime += dt;
    while (this.stepTime >= STEP) {
      // Before the step is measured: being put back on the slope is no movement that goes on in the picture.
      if (!this.ride) this.physics.outOfTheGround();
      const { x, y, z, yaw, pitch, roll } = this.physics;
      if (this.ride) this.stepRide(this.ride, { ...controls, shiftUp: this.shift.up, shiftDown: this.shift.down });
      else {
        this.physics.step({ ...controls, shiftUp: this.shift.up, shiftDown: this.shift.down }, STEP);
        // Over the walls there is no way out of the stadium.
        if (this.fights || (this.tough && this.physics.y > FIELD.y + 0.3)) keepOnField(this.physics, this.spec);
        this.hitObstacles();
        this.hearGears();
      }
      this.shift.up = this.shift.down = false;
      this.stepTime -= STEP;
      // Here and not later: when another car pushes this one aside, that is no movement that goes on.
      const c = this.physics;
      this.moved = {
        x: c.x - x,
        y: c.y - y,
        z: c.z - z,
        yaw: wrapAngle(c.yaw - yaw),
        pitch: c.pitch - pitch,
        // A plane that begins to roll is a whole turn further at once.
        roll: wrapAngle(c.roll - roll),
      };
    }
    this.bumpPause -= dt;
    this.jumpPause -= dt;
    this.spared -= dt;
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
    // In the derby only hits count.
    if (this.tough || this.fights) return;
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
    const c = this.physics;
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
    let behind: Contact | undefined,
      deep = false;
    // Between the two ends of a long car there would be room for a lamp post.
    for (const end of c.spec.length > LONG ? [1, -1, 0] : [1, -1]) {
      const hit = this.game.obstacles.hit(
        c.x + fx * offset * end,
        c.z + fz * offset * end,
        radius,
        c.y + 0.5,
        (thing) => this.knockAway(thing),
      );
      if (!hit) continue;
      // The car stands across a thin wall, or across the train: this end is behind it. Pushed out there, both ends would pull at the car, each to
      // its own side, and it would never come off.
      // What comes towards this end, such as the front of a train, has only just hit it.
      const { vx = 0, vz = 0 } = hit,
        comes = vx * hit.nx + vz * hit.nz > 1;
      if (!comes && (hit.nx * fx + hit.nz * fz) * end > 0.02 && this.cutOff(fx * offset * end, fz * offset * end)) {
        if (!behind || hit.depth > behind.depth) behind = hit;
        continue;
      }
      const out = this.gently ? Math.min(hit.depth, NUDGE + 2 * STEP * Math.hypot(c.vx - vx, c.vz - vz)) : hit.depth;
      deep ||= hit.depth > out;
      c.x += hit.nx * out;
      c.z += hit.nz * out;
      const into = -((c.vx - vx) * hit.nx + (c.vz - vz) * hit.nz);
      if (into <= 0) continue;
      c.vx += hit.nx * into * 1.3;
      c.vz += hit.nz * into * 1.3;
      c.vx *= 0.985;
      c.vz *= 0.985;
      // The end that hits is pushed aside, which turns the car along the wall.
      c.yawRate += clamp((fz * hit.nx - fx * hit.nz) * end * into * 0.12, -2, 2);
      this.bump({ speed: into, nx: hit.nx, nz: hit.nz, end });
    }
    // Only then: whoever is pushed against a house by others must not sink into it.
    this.gently = !!behind || deep;
    if (!behind) return;
    // It slides off to the side where its middle is, and the end that is further behind comes along. Nothing on the way lets it through.
    c.x -= behind.nx * SLIDE * STEP;
    c.z -= behind.nz * SLIDE * STEP;
  }
  /** Whether something stands between the middle of the car and its end at (dx, dz) from there. */
  private cutOff(dx: number, dz: number) {
    const { x, y, z } = this.physics;
    return [0, 0.25, 0.5, 0.75, 1].some((t) => this.game.obstacles.hit(x + dx * t, z + dz * t, 0.3, y + 0.5, () => {}));
  }
  /** Trees, stones and rails fly off. One feels it, but it neither stops nor breaks the car. */
  private knockAway(thing: object) {
    const c = this.physics,
      { loose, sound, input, effects } = this.game,
      hit = loose.knock(thing, c);
    if (!hit) return;
    if (hit.falls && !this.ride) {
      const speed = this.velocity;
      c.vx *= TREE.keeps;
      c.vz *= TREE.keeps;
      // Not a `bump`: that would swallow the crash into the house behind the tree, and shake every pizza in a wood.
      const far = Math.hypot(c.vx, c.vz) || 1;
      sound.crash(speed * TREE.hits);
      this.crash({
        speed: speed * TREE.hits,
        nx: -c.vx / far,
        nz: -c.vz / far,
        end: c.speed < 0 ? -1 : 1,
        harm: TREE.harm,
        most: TREE.most,
      });
    } else {
      c.vx *= KNOCKED;
      c.vz *= KNOCKED;
    }
    this.shake = Math.max(this.shake, 0.2);
    sound.knock(false);
    input.rumble(0.3, 0.3, 0.12);
    effects.puffs.add(hit.x, hit.y + 0.5, hit.z, 1.2);
  }
  /** Both cars are pushed away, the lighter one further. */
  hitTraffic({ nx, nz, depth, vx, vz, push, mesh, yaw }: TrafficContact) {
    const c = this.physics,
      into = -((c.vx - vx) * nx + (c.vz - vz) * nz);
    if (this.ride) {
      // Too heavy to feel it
      push(vx - nx * (into + 3) * 1.2, vz - nz * (into + 3) * 1.2);
      this.game.sound.knock(true);
      return;
    }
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
    if (this.ride) {
      this.ride.bounce(nx, nz, depth);
      return;
    }
    const c = this.physics,
      into = -((c.vx - vx) * nx + (c.vz - vz) * nz);
    c.x += nx * depth;
    c.z += nz * depth;
    if (into <= 0) return;
    c.vx += nx * into * 1.25;
    c.vz += nz * into * 1.25;
    this.bump({ speed: into, nx, nz, harm: 0.7 });
  }
  /** The car of another player. Each computer pushes only its own car: `vx` and `vz` are what this one gets. `harmless` is somebody who is out of the derby. */
  hitPlayer({
    nx,
    nz,
    depth,
    vx,
    vz,
    speed,
    harmless,
  }: Contact & { vx: number; vz: number; speed: number; harmless?: boolean }) {
    const c = this.physics;
    c.x += nx * depth;
    c.z += nz * depth;
    c.vx += vx;
    c.vz += vz;
    this.bump({ speed, nx, nz, harm: harmless ? 0 : 0.5, car: true });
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
      this.bump({ speed: hit.into, nx: hit.nx, nz: hit.nz, harm, car: true });
      const { mesh, yaw } = hit.car;
      this.dentOther(mesh, yaw, hit.nx, hit.nz, hit.into, 0, 0);
    }
    return hit.into;
  }

  /** The room around the driver, where no splinter of a crash may fly. */
  get cabin(): Cabin {
    const { eye, roof, cowl } = carParts(this.spec).seat,
      { x, y, z, yaw } = this.physics,
      low = eye[1] - 0.5,
      back = eye[2] - 1,
      middle = (cowl + back) / 2;
    return {
      x: x + Math.sin(yaw) * middle,
      y: y + (roof + low) / 2,
      z: z + Math.cos(yaw) * middle,
      yaw,
      wide: this.spec.width / 2 - 0.08,
      high: (roof - low) / 2,
      long: (cowl - back) / 2,
    };
  }

  // ---- Damage -----------------------------------------------------------------------------------

  private bump(hit: Hit) {
    if (hit.speed < 1.5 || this.bumpPause > 0) return;
    this.bumpPause = 0.25;
    // A game with a ball is loud enough.
    this.game.sound.crash(this.tough ? hit.speed * 0.5 : hit.speed);
    this.shake = Math.min(1, hit.speed / 14);
    this.game.input.rumble(hit.speed / 16, 0.3 + hit.speed / 30, 0.15 + Math.min(0.35, hit.speed / 50));
    this.crash(hit);
    this.bumped.emit(hit.speed, this.broken);
  }
  /** Dents, pieces that come off, and in the end a car that does not go any more. */
  private crash({ speed, nx, nz, end, harm = 1, most = 1, car = false }: Hit) {
    const force = (speed - HARMLESS) * harm;
    if (force <= 0 || this.repairing || this.tough) return;
    this.dented.emit();
    const { effects, hud, sound } = this.game,
      c = this.physics,
      before = this.damage,
      crash = crashAt(this.spec, c.yaw, { nx, nz, end }, force);
    this.mesh.crash(crash, c.vx, c.vz, this.around);
    const { damage } = this.spec.crash,
      hurts = car ? derbyHarm(speed, c.yaw, nx, nz, damage) : (speed - HARMLESS) * damage * WALL_HARM,
      // The cars of the computer are spared for the same moment. A wall spares nobody, or one would be safe beside it.
      broken = !this.fights ? crash.harm : car && this.spared > 0 ? 0 : hurts;
    if (this.fights && car && broken > 0) this.spared = SPARED;
    this.damage = Math.max(before, Math.min(most, before + broken));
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
      // In the derby that means something else, and there it is told.
      if (!this.fights) hud.toast('💥 CRASH! The car is broken', 'One button and it is as good as new.', true, 4);
    } else if (force > 7 && !this.fights) hud.toast('💥 Crash!', '', false, 1.4);
  }
  /** The other car gets its share. It never breaks down, because its driver wants to go on. */
  private dentOther(mesh: CarMesh, yaw: number, nx: number, nz: number, speed: number, vx: number, vz: number) {
    if (this.tough) return;
    const force = (speed - HARMLESS) * 0.8;
    if (force > 0) mesh.crash(crashAt(mesh.spec, yaw, { nx: -nx, nz: -nz }, force), vx, vz, this.around);
  }
  /** Paint that others have shot at this player. The paint gun knows about it. */
  paintwork = { spots: () => 0, clean: () => {} };
  /** One button mends everything, for free, but not while the car is racing along. */
  repair() {
    if (this.repairing) return;
    if (this.fights) {
      this.game.hud.toast('🔧 No repairs in the derby!', '', false, 1.5);
      return;
    }
    if (!this.damage && !this.gearWear) {
      // Only dirty: that needs no workshop.
      this.paintwork.clean();
      return;
    }
    // Over the ground, whichever way: backwards and sideways count as well.
    if (this.velocity > MEND_BELOW) {
      this.game.hud.toast('🐢 Slow down to fix the car!', 'It has to be slower than 30 km/h.', false, 2);
      return;
    }
    this.startRepair();
  }
  startRepair() {
    if ((!this.damage && !this.gearWear) || this.repairing) return;
    this.repairTime = REPAIR_SECONDS;
    this.game.sound.repair();
    if (this.damage > 0.25) this.game.save.stats.repairs++;
  }
  /** Without waiting: the garage does it. */
  repairAtOnce() {
    this.gearWear = this.flat = 0;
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
      this.paintwork.clean();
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
    // In the derby nobody mends a car, so nothing may offer it.
    if (this.fights) {
      this.game.hud.showFix('', false);
      return;
    }
    const { input, hud } = this.game,
      button = input.controllerButton('fix'),
      wheel = input.wheelConnected && !button,
      touch = input.byTouch && !wheel && !button,
      key = button ?? (wheel ? (input.bindings?.actions.fix ? 'your 🔧 button' : 'the horn') : input.keyName('fix'));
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
          : this.paintwork.spots()
            ? wheel || touch
              ? '🧽 Wash'
              : `🧽 Wash (${key})`
            : '';
    hud.showFix(text, this.broken);
  }

  // ---- What it looks and sounds like ------------------------------------------------------------

  sing(speed: number, dt: number) {
    if (this.ride) {
      const { power } = this.ride,
        inside = this.view === 'inside',
        engine = { rev: 0.25 + power * 0.7, load: power, damage: 0, running: true, inside };
      this.game.sound.drive({ engine, slip: 0, speed, scrape: 0 }, dt);
      return;
    }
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
          inside: this.view === 'inside',
        },
        slip: airborne ? 0 : slip + this.physics.spins * 3,
        speed,
        scrape: this.scrape,
      },
      dt,
    );
  }
  /** Puts the model where the physics is. */
  /** How hard it rains on the car. */
  rainOn = 0;
  pose(dt: number, sitting: boolean) {
    if (this.ride) {
      this.ride.show(this.physics, this.stepTime, dt);
      return;
    }
    const c = this.physics,
      { time } = this.game,
      { root, body } = this.mesh;
    this.squash = damp(this.squash, 0, 7, dt);
    root.position.set(c.x, c.y + 0.08, c.z);
    root.rotation.set(c.pitch, c.yaw, c.lean, 'YXZ');
    const { tilt } = this.mesh;
    body.rotation.set(tilt.x, 0, c.roll + tilt.y);
    // The engine makes it tremble. The camera on the bonnet stands still, and the bonnet right in front of it would dance up and down.
    const hum = this.view === 'bonnet' ? 0 : Math.sin(time * 40) * 0.004 * (1 + c.gearbox.rev * 2);
    body.position.y = tilt.z - this.squash * Math.cos(time * 22) * 0.8 + hum;
    this.mesh.sitInside(sitting);
  }
}
