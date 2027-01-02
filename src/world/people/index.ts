import * as THREE from 'three';
import { damp, wrapAngle } from '../../core/math';
import { SEAT } from '../../graphics/people/pose';
import type { Contact, MovingBody } from '../motion';
import type { Layout, Point } from '../plan';
import type { Timed } from '../walks';
import { LOOKS, Zebras } from '../zebras';
import { Crowd, material, SIGHT } from './crowd';
import { Dogs } from './dogs';
import { FAR_ROUND, Feet } from './feet';
import { Joints } from './joints';
import { Kindness, LIES, STANDS } from './kindness';
import { dodge, fly, lowest, turnInTheAir } from './leap';
import { Passengers } from './passengers';
import { Rests } from './rests';
import { partHelp, squash, type Walker, way } from './walker';

export { makePerson } from './crowd';

/** Metres. In Honk City everybody always walks: it is not further across. */
const ASLEEP = 800;
/** Somebody so far from where the clock wants them is simply put there, in metres. */
const LOST = 25,
  /** Nobody sees what happens further away than this. */
  UNSEEN = 90;

/** Everybody on foot. Here is what they are in the middle of; how each of that goes is in the files beside this one. */
export class People {
  readonly group = new THREE.Group();
  private readonly feet: Feet;
  private readonly rests: Rests;
  private readonly crowd: Crowd;
  private readonly kindness: Kindness;
  /** The player, the clock that all share, and whether it has just been put to another time. */
  private eye: Point = { x: 0, z: 0 };
  private clock = 0;
  private jumps = false;
  /** Everybody who goes by bus. */
  readonly passengers: Passengers;
  private readonly joints: Joints;
  private readonly dogs: Dogs;
  onOuch: (x: number, y: number, z: number, hit: boolean) => void = () => {};

  /** `wall` pushes a circle out of a house. */
  constructor(
    layout: Layout,
    count: number,
    ground: { height(x: number, z: number, y?: number): number },
    wall: (x: number, z: number, r: number, y: number) => Contact | undefined,
    private readonly zebras = new Zebras(0),
    /** Whoever gets out of a car that parks. */
    errands: readonly Timed[] = [],
  ) {
    this.feet = new Feet(ground, wall);
    this.rests = new Rests(this.feet);
    this.kindness = new Kindness(this.feet);
    this.crowd = new Crowd(layout, count, this.group, ground, () => this.rests.first(), [...zebras.rounds, ...errands]);
    this.passengers = new Passengers(this.list, this.feet);
    this.joints = new Joints(this.crowd.faces, material, this.group);
    this.dogs = new Dogs(this.list, this.group, material, this.feet);
  }
  private get list(): readonly Walker[] {
    return this.crowd.list;
  }
  /** A car that one does not see every day, when it is not too fast for a picture. */
  set star(car: Point | undefined) {
    this.rests.star = car;
  }

  /** The car of the player, as long as it slides. */
  set wild(car: (Point & { y: number }) | undefined) {
    this.kindness.wild = car;
  }

  /** A car has taken the bench along that stood here. */
  benchGone(x: number, z: number) {
    for (const p of this.list) if (p.seat && Math.hypot(p.seat.x - x, p.seat.z - z) < 1) this.getUp(p);
  }
  /** Up from the bench, and not back onto it. */
  private getUp(p: Walker) {
    if (!p.seat) return;
    p.seat = undefined;
    p.mesh.geometry = this.crowd.stiff[p.face];
  }
  /** Where everybody is and which way they look. Whoever drives at the moment is in the list too, and cannot be seen. */
  get walkers() {
    return this.list.map(({ x, y, z, mesh, round }) => ({ x, y, z, yaw: mesh.rotation.y, drives: !!round?.hidden }));
  }
  /** For the tests: what everybody does, and how deep the lowest point of each body is in the ground. */
  inspect(only?: number) {
    return (only === undefined ? this.list : [this.list[only]]).map((p, i) => {
      const body = p.body?.mesh ?? p.mesh;
      body.updateMatrixWorld(true);
      const low = new THREE.Box3().setFromObject(body, true).min.y;
      return { id: only ?? i, state: p.state, x: p.x, z: p.z, floor: p.floor, under: p.floor - low };
    });
  }
  /** Everybody close by enjoys a horn. */
  cheer(x: number, z: number) {
    for (const p of this.list)
      if (p.state === 'walk' && Math.hypot(p.x - x, p.z - z) < 18) {
        if (p.seat) {
          // One can also be glad without getting up.
          p.glad = 1.6;
          continue;
        }
        p.state = 'cheer';
        this.rests.goOn(p);
        p.time = 0;
      }
  }

  /** `others` are cars of other players near by. `solid` is every car that somebody could walk into, from bumper to bumper. One leaps aside from those of them that move. */
  update(
    dt: number,
    time: number,
    car: MovingBody,
    others: readonly MovingBody[] = [],
    solid: readonly MovingBody[] = [],
  ) {
    this.feet.solid = solid;
    this.eye = car;
    this.jumps = Math.abs(this.zebras.time - this.clock) > 1;
    this.clock = this.zebras.time;
    const speed = Math.hypot(car.vx, car.vz);
    for (const p of this.list) {
      const dx = p.x - car.x,
        dz = p.z - car.z,
        d = Math.hypot(dx, dz);
      p.mesh.visible = d < SIGHT[1];
      p.time += dt;
      // Far away nobody walks, and the clock goes on.
      if (p.round && d > ASLEEP && p.state === 'walk') this.keepTime(p, p.round, car, true);
      if (p.round?.hidden) this.sitInCar(p, p.round);
      else p.round?.seen?.(p);
      if (p.round?.hidden || this.passengers.rides(p, car)) {
        p.mesh.visible = false;
        this.joints.giveBack(p);
        continue;
      }
      // Whoever is out of sight in another town may stand still.
      if (d > ASLEEP && p.state === 'walk') {
        this.joints.giveBack(p);
        continue;
      }

      // People always see a car coming and leap out of the way. Nobody gets hurt in Honk City.
      if (
        (p.state === 'walk' || p.state === 'cheer' || p.state === 'stare') &&
        speed > 3 &&
        Math.abs(car.y - p.floor) < 2
      )
        this.dodge(p, dx, dz, d, car, speed);
      for (const o of others) this.dodgeOther(p, o);
      for (const o of solid) if (o.vx || o.vz) this.dodgeOther(p, o);

      const m = p.mesh,
        r = m.rotation;
      switch (p.state) {
        case 'walk':
          this.walk(p, dt, time);
          break;
        case 'cheer':
          p.y = p.floor + Math.abs(Math.sin(p.time * 9 + p.phase)) * 0.5;
          r.y += wrapAngle(Math.atan2(-dx, -dz) - r.y) * Math.min(1, dt * 9);
          r.z = Math.sin(p.time * 16) * 0.25;
          if (p.time > 1.6) p.state = 'walk';
          break;
        case 'jump': {
          fly(this.feet, p, dt);
          // Upright, leaning into the leap, with long legs in the air
          const lean = Math.sin(Math.min(1, p.time / 0.55) * Math.PI) * 0.5;
          r.set(lean, Math.atan2(p.vx, p.vz), 0, 'YXZ');
          squash(p, 1, 1 + lean * 0.25);
          if (p.y <= p.floor && p.vy < 0) {
            p.y = p.floor;
            p.state = 'stare';
            p.time = 0;
          }
          break;
        }
        case 'stare': {
          // Bends the knees, then looks after the car and hops about it.
          const landing = Math.max(0, 1 - p.time / 0.25);
          r.set(0, r.y + wrapAngle(Math.atan2(-dx, -dz) - r.y) * Math.min(1, dt * 7), 0, 'YXZ');
          squash(p, 1 + landing * 0.12, 1 - landing * 0.25);
          p.y = p.floor + (p.time > 0.35 ? Math.abs(Math.sin((p.time - 0.35) * 11)) * 0.16 : 0);
          if (p.time > 1.3) this.goBack(p);
          break;
        }
        case 'tumble':
          fly(this.feet, p, dt);
          r.x += p.spin * dt;
          r.z += p.spin * 0.4 * dt;
          if (p.y <= lowest(p)) {
            p.y = lowest(p);
            if (p.vy >= 0) break;
            if (p.vy < -4) {
              p.vy *= -0.4;
              p.vx *= 0.5;
              p.vz *= 0.5;
              p.spin *= 0.5;
            } else {
              p.state = 'flat';
              p.time = 0;
              this.kindness.call(p, this.list);
              // The shortest way to lie down
              r.x = wrapAngle(r.x);
              r.z = wrapAngle(r.z);
            }
          }
          break;
        case 'flat':
          // Lies there for a moment, or until somebody reaches a hand, then springs up again.
          p.time = this.kindness.lies(p, dt);
          r.x = damp(r.x, p.time <= LIES ? Math.PI / 2 : 0, 10, dt);
          r.z = damp(r.z, 0, 8, dt);
          p.y = lowest(p);
          squash(p, 1, 1 + (p.time > LIES ? Math.sin(p.time * 26) * 0.2 * Math.max(0, STANDS - p.time) : 0));
          if (p.time > STANDS) {
            this.goBack(p);
            this.kindness.thank(p);
          }
          break;
      }
      if (p.state === 'tumble' || p.state === 'flat') {
        turnInTheAir(p);
      } else m.position.set(p.x, p.y, p.z);
      this.joints.live(p, d, dx, dz, dt, time);
      if (p.dog) this.dogs.walk(p, p.dog, dt, time);
    }
    this.dogs.leash();
  }
  private dodgeOther(p: Walker, o: MovingBody) {
    const speed = Math.hypot(o.vx, o.vz),
      dx = p.x - o.x,
      dz = p.z - o.z;
    if (!(p.state === 'walk' || p.state === 'cheer' || p.state === 'stare')) return;
    if (speed > 3 && Math.abs(o.y - p.floor) < 2) this.dodge(p, dx, dz, Math.hypot(dx, dz), o, speed);
  }
  private dodge(p: Walker, dx: number, dz: number, d: number, car: MovingBody, speed: number) {
    const hit = dodge(p, dx, dz, d, car, speed);
    if (hit === undefined) return;
    this.rests.goOn(p);
    this.getUp(p);
    this.onOuch(p.x, p.floor + 2.2, p.z, hit);
  }
  /** To the nearest point of the pavement, on foot. */
  private goBack(p: Walker) {
    p.state = 'walk';
    squash(p, 1, 1);
    let best = Infinity;
    for (let s = 0; s < p.walk.length; s += 2) {
      const a = p.walk.at(s),
        e = Math.hypot(a.x - p.x, a.z - p.z);
      if (e < best) {
        best = e;
        p.s = s;
      }
    }
  }
  /** They get out at the door of their car, wherever that is by then. */
  private sitInCar(p: Walker, round: Timed) {
    const { x, y, z, yaw } = round.at(0);
    partHelp(p);
    Object.assign(p, { state: 'walk', x, z, y, floor: y, s: 0, was: { x, z } });
    p.mesh.rotation.set(0, yaw, 0);
  }
  /** Somebody who crosses streets has no time for shop windows: where they should be is told by the clock. */
  private keepTime(p: Walker, round: Timed, eye: Point, asleep = false) {
    const { time } = this.zebras;
    p.s = round.metres(time);
    p.glance = round.looks(time) ? Math.sin(((time % LOOKS) / LOOKS) * Math.PI * 2) * 1.1 : undefined;
    const at = round.at(p.s);
    const seen = (o: Point) => Math.hypot(o.x - eye.x, o.z - eye.z) < UNSEEN;
    // The clock of a room is another one than the own. And whoever was chased away for long hurries back on foot, as long as somebody looks.
    const far = Math.hypot(at.x - p.x, at.z - p.z);
    if (asleep || (far > LOST && (this.jumps || !(seen(p) || seen(at)))))
      Object.assign(p, { x: at.x, z: at.z, floor: at.y, was: { x: at.x, z: at.z } });
  }
  private walk(p: Walker, dt: number, time: number) {
    const m = p.mesh,
      r = m.rotation,
      goes = this.passengers.move(p, dt);
    if (goes) {
      r.set(0, r.y + wrapAngle(goes.yaw - r.y) * Math.min(1, dt * 8), 0, 'XYZ');
      p.y = p.floor;
      return squash(p, 1, 1);
    }
    if (p.seat) {
      if (this.feet.solid.length && this.feet.carAt(p.seat.x, p.seat.z, p.floor)) this.getUp(p);
      else {
        p.x = damp(p.x, p.seat.x, 8, dt);
        p.z = damp(p.z, p.seat.z, 8, dt);
        // Whoever is small lets their feet hang.
        p.y = p.floor + SEAT * (1 - p.size);
        p.glad = Math.max(0, p.glad - dt);
        r.set(0, r.y + wrapAngle(p.seat.yaw - r.y) * Math.min(1, dt * 5), 0, 'XYZ');
        squash(p, 1, 1);
        return;
      }
    }
    if (p.round) this.keepTime(p, p.round, this.eye);
    if (this.kindness.move(p, dt)) return;
    if ((!p.round || p.rest) && this.rests.stop(p, dt)) {
      // A car that rolls against somebody still moves them.
      const car = this.feet.carAt(p.x, p.z, p.floor);
      if (car) this.feet.stepTo(p, p.x + car.nx, p.z + car.nz, 1.5, dt);
      r.set(0, r.y + wrapAngle((p.rest?.yaw ?? r.y) - r.y) * Math.min(1, dt * 5), 0, 'XYZ');
      p.y = p.floor;
      squash(p, 1, 1);
      return;
    }
    if (p.friend && !p.leads && p.friend.state === 'walk') Object.assign(p, { s: p.friend.s, dir: p.friend.dir });
    let at = way(p),
      yaw = at.yaw + (p.dir < 0 ? Math.PI : 0),
      hurry = 1;
    const d = Math.hypot(at.x - p.x, at.z - p.z),
      taken = this.feet.solid.length > 0 && !!this.feet.carAt(at.x, at.z, at.y);
    // Nobody can stand where a car is, so the place to walk to is behind it.
    if (!p.round && (d <= 0.5 || (taken && d < FAR_ROUND))) {
      p.s += p.dir * p.pace * (taken ? 2 : 1) * dt;
      at = way(p);
    }
    if (d > 0.5 || p.free < 1) {
      yaw = this.feet.stepTo(p, at.x, at.z, d > 0.5 ? 2.6 : p.pace, dt);
      hurry = d > 0.5 ? 1.6 : 1;
      this.feet.stand(p, d > 1.2 ? this.feet.floorAt(p) : at.y, dt);
    } else {
      const x = damp(p.x, at.x, 8, dt),
        z = damp(p.z, at.z, 8, dt);
      if (this.feet.solid.length && this.feet.carAt(x, z, p.floor)) p.free = 0;
      else {
        p.x = x;
        p.z = z;
      }
      this.feet.stand(p, at.y, dt);
    }
    const w = time * p.pace * 6 * hurry + p.phase;
    r.set(0.06 + Math.sin(w * 2) * 0.05, r.y + wrapAngle(yaw - r.y) * Math.min(1, dt * 6), Math.sin(w) * 0.17, 'XYZ');
    p.y = p.floor + Math.abs(Math.sin(w)) * 0.09;
    squash(p, 1, 1 + Math.sin(w * 2) * 0.02);
  }
}
