import * as THREE from 'three';
import { emojiPicture, SMOKE } from '../../effects';
import type { CarState } from '../../link/messages';
import { Track } from '../../link/track';
import type { Contender } from '../../rules/games/game';
import { HORNS, PAINTS } from '../../rules/shop';
import { CarMesh } from '../../vehicles/carMesh';
import { type CarSpec, carSpec } from '../../vehicles/catalog';
import type { Surroundings } from '../../vehicles/looseMotion';
import { Plane } from '../../vehicles/plane';
import type { Vector } from '../../vehicles/planePhysics';
import { wash } from '../../vehicles/splats';
import { readSetup, tuned } from '../../vehicles/tuning';
import { crashAt } from '../../vehicles/wreck';
import { type MovingBody, outlineOf, wholeOf } from '../../world/motion';
import type { GameContext } from '../context';
import { Beacon } from './beacon';
import { type Bumper, bumperOf } from './contact';

/** One does not see a car that is further away, in metres. */
const SIGHT = 900;
/** One hears its horn from so far away. */
const HEARD = 160;
/** Metres over the road at which the little picture floats. */
const SIGN = 3.6;
/** So much damage at once looks like a crash of so many m/s. */
const CRASH_SPEED = 26;

/** "Red Bean": nobody has to type a name, and everybody sees at once who that is. */
export function nameOf(car: string, paint: number): string {
  const name = carSpec(car).name.replace(/^The /, ''),
    color = PAINTS.find((p) => p.color === paint)?.name,
    // The "Red Rocket" can be painted blue.
    plain = PAINTS.reduce((n, p) => n.replace(new RegExp(`^${p.name} `), ''), name);
  return color ? `${color} ${plain}` : name;
}

/** Two people with the same car: the second one is "Yellow Bean 2", on every computer. `names` are in the order of the players. */
export function nameAmong(names: readonly string[], at: number): string {
  const before = names.slice(0, at).filter((n) => n === names[at]).length;
  return before ? `${names[at]} ${before + 1}` : names[at];
}

/** Seconds without a word about a car after which its computer is stuck. Somebody with an open menu speaks four times a second. */
const QUIET = 1;

/** The car of another player. It is where its own computer says, and this class only shows it. */
export class OtherCar {
  readonly track = new Track();
  state?: CarState;
  private came = -Infinity;
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  /** Of a game: 🦝 for the robber, 🚓 for the police. */
  badge = '';
  private mesh?: CarMesh;
  private paint = -1;
  private known?: { car: string; parts: string; spec: CarSpec };
  private plane?: Plane;
  private readonly beacon = new Beacon();
  private readonly sign = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }));
  private readonly pictures = new Map<string, THREE.Texture>();
  private smoke = 0;
  private shown = { damage: 0, honks: -1, washes: -1 };
  private readonly around: Surroundings;

  constructor(
    private readonly game: GameContext,
    private readonly clock: { readonly now: number },
  ) {
    this.around = {
      scene: game.stage.scene,
      ground: (x, z) => game.ground.height(x, z, this.y + 1),
      wall: (x, z, radius) => game.obstacles.hit(x, z, radius, this.y + 0.5),
    };
    this.sign.scale.setScalar(1.9);
    this.sign.visible = false;
    game.stage.scene.add(this.sign);
  }
  get here() {
    return !!this.state && this.track.known;
  }
  get spec(): CarSpec {
    const { car = '', parts = '' } = this.state ?? {};
    // Asked many times in every picture, and a tuned car is a new object each time.
    if (this.known?.car !== car || this.known.parts !== parts)
      this.known = { car, parts, spec: tuned(carSpec(car), readSetup(parts)) };
    return this.known.spec;
  }
  get name() {
    return this.state ? nameOf(this.state.car, this.state.paint) : 'Somebody';
  }
  /**
   * It has a menu open, or its computer is stuck and says nothing. A stuck computer cannot tell anybody, so everybody notices it
   * themselves: it must not lead the traffic, and nobody may catch it.
   */
  get paused() {
    return !!this.state && (this.state.paused || this.silent);
  }
  /** Its last word is so old that nobody knows what it does now. */
  get silent() {
    return this.clock.now - this.came > QUIET;
  }
  /**
   * How it moves. A car whose driver has a break stands. A stuck computer has not said so: its last news still has the speed of before, and
   * whoever touched the standing car would be hit by that.
   */
  private get motion(): Pick<CarState, 'vx' | 'vz' | 'turn'> {
    return this.state && !this.paused ? this.state : { vx: 0, vz: 0, turn: 0 };
  }
  /** On wheels, and not in a plane or a train. */
  get driving() {
    return this.here && !this.state!.ride;
  }
  get speed() {
    const { vx, vz } = this.motion;
    return Math.hypot(vx, vz);
  }
  get broken() {
    return (this.state?.damage ?? 0) >= 1;
  }
  /** For the referee, who may have a menu open. Then nobody moves the cars on that computer, so this asks where it is now. */
  contender(id: number, now: number): Contender {
    const { car, paint, swims, gates, ahead, points, grabbed, stopped, hits, damage } = this.state!,
      { paused } = this,
      { vx, vz } = this.motion,
      body = bumperOf(this.spec, { ...this.track.at(now), vx, vz });
    return {
      id,
      car,
      paint,
      body,
      speed: this.speed,
      paused,
      swims,
      gates,
      ahead,
      points,
      grabbed,
      stopped,
      hits,
      damage,
    };
  }
  private get moving() {
    const { x, y, z, yaw } = this,
      { vx, vz } = this.motion;
    return { x, y, z, yaw, vx, vz };
  }
  /** What the own car can bump into. */
  get body(): Bumper {
    return bumperOf(this.spec, this.moving);
  }
  /** What people and other traffic can touch. */
  get outline(): MovingBody {
    return outlineOf(this.spec, this.moving);
  }
  /** From bumper to bumper, for people on foot. */
  get whole(): MovingBody {
    return wholeOf(this.spec, this.moving);
  }

  /** News. Late news about where it is does not count, and everything else is said again in the next message. */
  receive(state: CarState, now: number) {
    if (!this.track.receive(state, now)) return;
    this.state = state;
    this.came = now;
  }

  update(dt: number, now: number, onHonk: (x: number, z: number) => void) {
    const { state } = this;
    if (!state || !this.track.known) return;
    Object.assign(this, this.track.at(now));
    this.dress(state);
    const { stage, time } = this.game,
      mesh = this.mesh!,
      eye = stage.camera.position,
      near = Math.hypot(this.x - eye.x, this.z - eye.z) < SIGHT,
      { vx, vz, turn } = this.motion,
      speed = vx * Math.sin(this.yaw) + vz * Math.cos(this.yaw);
    mesh.root.visible = near && !state.ride;
    if (mesh.root.visible) {
      mesh.root.position.set(this.x, this.y + 0.08, this.z);
      mesh.root.rotation.set(state.pitch, this.yaw, 0, 'YXZ');
      mesh.body.rotation.set(mesh.tilt.x, 0, state.roll + mesh.tilt.y);
      mesh.body.position.y = mesh.tilt.z;
      this.showDamage(state, mesh, dt);
      const high = this.y - this.game.ground.height(this.x, this.z, this.y) > 0.6;
      mesh.update({ speed, steer: state.steer, braking: state.braking, yawRate: turn, high }, dt, time);
    }
    this.fly(state, near, dt);
    // Its driver has washed it, perhaps while a menu was open here.
    if (this.shown.washes >= 0 && state.washes !== this.shown.washes)
      for (const thing of [mesh.root, this.plane?.root]) if (thing) wash(thing);
    this.shown.washes = state.washes;
    this.beacon.put(this.badge === '🚓' ? mesh : undefined);
    this.beacon.flash(time);
    this.showSign(this.paused ? '⏸️' : this.badge, near && state.ride !== 'train');
    if (this.shown.honks >= 0 && state.honks > this.shown.honks) {
      const c = HORNS.find((h) => h.id === state.horn) ?? HORNS[0],
        loud = 1 - Math.hypot(this.x - eye.x, this.z - eye.z) / HEARD;
      if (loud > 0) this.game.sound.horn(c.id, loud);
      onHonk(this.x, this.z);
    }
    this.shown.honks = state.honks;
  }
  /** Another car, or another colour. */
  private dress({ paint }: CarState) {
    if (this.mesh?.spec !== this.spec) {
      this.mesh?.dispose();
      this.mesh = new CarMesh(this.spec, paint);
      this.game.stage.scene.add(this.mesh.root);
      this.shown.damage = 0;
    } else if (paint !== this.paint) this.mesh.setColor(paint);
    this.paint = paint;
  }
  /** Dents are not sent, only how broken it is. So the same crash looks a little different on every computer. */
  private showDamage({ damage, vx, vz }: CarState, mesh: CarMesh, dt: number) {
    const worse = damage - this.shown.damage;
    if (damage === 0 && this.shown.damage > 0) mesh.repair();
    else if (worse > 0.02) {
      const way = Math.hypot(vx, vz) > 1 ? Math.atan2(vx, vz) : this.yaw,
        crash = crashAt(this.spec, this.yaw, { nx: -Math.sin(way), nz: -Math.cos(way) }, worse * CRASH_SPEED);
      mesh.crash(crash, vx, vz, this.around);
      if (damage >= 1) mesh.breakDown(crash.left, vx, vz);
    }
    this.shown.damage = damage;
    this.smoke -= dt;
    if (damage < 0.6 || this.smoke > 0) return;
    this.smoke = 0.12;
    const front = this.spec.length * 0.4;
    this.game.effects.puffs.add(
      this.x + Math.sin(this.yaw) * front,
      this.y + this.spec.smokeHeight,
      this.z + Math.cos(this.yaw) * front,
      0.6 + damage * 0.8,
      SMOKE,
      1.4,
    );
  }
  /** What one sees of this player now, for paint. */
  get thing(): THREE.Object3D | undefined {
    return this.state?.ride === 'plane' ? this.plane?.root : this.state?.ride ? undefined : this.mesh?.root;
  }
  /** How it flies or drives, also up and down. */
  get velocity() {
    const { vx, vz } = this.motion;
    return { vx, vy: this.paused ? 0 : (this.state?.vy ?? 0), vz };
  }
  /** Everybody has a plane of their own: the one at the airport stays where it is. */
  private fly({ ride, plane, axes }: CarState, near: boolean, dt: number) {
    const flies = ride === 'plane';
    if (!flies && !this.plane) return;
    if (!this.plane) {
      const nowhere = { west: -1e6, east: 1e6, north: -1e6, south: 1e6 };
      this.plane = new Plane(this.game.ground, nowhere);
      this.plane.running = true;
      this.game.stage.scene.add(this.plane.root);
    }
    this.plane.root.visible = flies && near;
    if (!flies) return;
    this.plane.change(plane);
    const { pose } = this.plane,
      // The news comes in steps, and a plane that turns in steps looks broken. Two arrows can go on softly through every loop.
      soft = 1 - Math.exp(-16 * dt);
    if (axes.length) {
      const [ax, ay, az, tx, ty, tz] = axes,
        mixed = (a: Vector, x: number, y: number, z: number): Vector => {
          const m = { x: a.x + (x - a.x) * soft, y: a.y + (y - a.y) * soft, z: a.z + (z - a.z) * soft },
            long = Math.hypot(m.x, m.y, m.z) || 1;
          return { x: m.x / long, y: m.y / long, z: m.z / long };
        };
      pose.ahead = mixed(pose.ahead, ax, ay, az);
      pose.top = mixed(pose.top, tx, ty, tz);
    }
    this.plane.showAt(this.x, this.y, this.z, pose, dt);
  }
  private showSign(icon: string, near: boolean) {
    this.sign.visible = !!icon && near;
    if (!this.sign.visible) return;
    if (!this.pictures.has(icon)) this.pictures.set(icon, emojiPicture(icon));
    const map = this.pictures.get(icon)!;
    if (this.sign.material.map !== map) {
      this.sign.material.map = map;
      this.sign.material.needsUpdate = true;
    }
    this.sign.position.set(this.x, this.y + SIGN + Math.sin(this.game.time * 2.5) * 0.15, this.z);
  }

  /** It has left the room. */
  dispose() {
    this.beacon.dispose();
    this.mesh?.dispose();
    this.plane?.root.removeFromParent();
    this.sign.removeFromParent();
    this.sign.material.dispose();
    for (const p of this.pictures.values()) p.dispose();
  }
}
