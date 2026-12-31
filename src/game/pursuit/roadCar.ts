import { clamp, damp, wrapAngle } from '../../core/math';
import { CarMesh } from '../../vehicles/carMesh';
import { type CarId, type CarSpec, carSpec } from '../../vehicles/catalog';
import type { Colliders } from '../../world/colliders';
import type { LooseThings } from '../../world/looseThings';
import { type Contact, circlesOf, type MovingBody } from '../../world/motion';
import { KERB, type Point, type WorldGround } from '../../world/plan';

/** The player, as far as police and thieves care. */
export interface PlayerBody extends MovingBody {
  yaw: number;
  mass: number;
}
/** What a car of the game has to know about the world. */
export interface Around {
  obstacles: Colliders;
  ground: WorldGround;
  /** They clear their way as the player does, or a forest would be safe from them. */
  loose?: Pick<LooseThings, 'knock'>;
}
/** `into` is how fast the two cars hit each other. */
export interface ChaseContact extends Contact {
  into: number;
  car: RoadCar;
}

const GRAVITY = 18;
/** No wheel climbs higher than this at once. */
const STEP_UP = 0.8;
/** How high a ramp is here. A kerb does not count. */
const ramp = (ground: WorldGround, x: number, z: number) => {
  const h = ground.height(x, z);
  return h > KERB + 0.01 ? h : 0;
};

/** A car that is driven by the game and goes where it is told, around corners and off walls. */
export class RoadCar {
  readonly mesh: CarMesh;
  readonly spec: CarSpec;
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  speed = 0;
  /** Seconds of sliding after a bump. */
  dizzy = 0;
  /** A bump at more than so many m/s sends it sliding. */
  protected steady = 1.5;
  /** Metres a second upwards, in the air. */
  private vy = 0;
  private pitch = 0;
  private px = 0;
  private pz = 0;
  private spin = 0;

  constructor(id: CarId, color: number) {
    this.spec = carSpec(id);
    this.mesh = new CarMesh(this.spec, color);
  }
  get visible() {
    return this.mesh.root.visible;
  }
  set visible(on: boolean) {
    this.mesh.root.visible = on;
    // Whatever fell off goes with it.
    if (!on) this.mesh.repair();
  }

  place(x: number, z: number, yaw: number, y = 0) {
    Object.assign(this, { x, y, z, yaw, speed: 0, dizzy: 0, pitch: 0, vy: 0 });
    this.mesh.repair();
  }

  drive(to: Point, want: number, dt: number, { obstacles, ground, loose }: Around, time: number) {
    // Speeds below are metres divided by seconds. Without any time there are none, and nothing has moved.
    if (dt <= 0) return;
    const { x: fromX, z: fromZ } = this;
    if (this.dizzy > 0) {
      this.dizzy -= dt;
      const f = Math.exp(-2.4 * dt);
      this.px *= f;
      this.pz *= f;
      this.spin *= f;
      this.x += this.px * dt;
      this.z += this.pz * dt;
      this.yaw = wrapAngle(this.yaw + this.spin * dt);
      this.speed = 0;
    } else {
      const turn = wrapAngle(Math.atan2(to.x - this.x, to.z - this.z) - this.yaw);
      this.yaw = wrapAngle(this.yaw + clamp(turn * 4, -2.3, 2.3) * dt * clamp(this.speed / 4, 0.15, 1));
      const slow = want * (1 - Math.min(0.72, Math.abs(turn) * 0.9));
      this.speed = damp(this.speed, slow, slow < this.speed ? 4 : 1.1, dt);
      this.x += Math.sin(this.yaw) * this.speed * dt;
      this.z += Math.cos(this.yaw) * this.speed * dt;
    }
    const by = { x: this.x, z: this.z, vx: Math.sin(this.yaw) * this.speed, vz: Math.cos(this.yaw) * this.speed },
      knock = loose && ((thing: object) => loose.knock(thing, by)),
      hit = obstacles.hit(this.x, this.z, this.spec.width * 0.6, this.y + 0.5, knock);
    if (hit) {
      this.x += hit.nx * hit.depth;
      this.z += hit.nz * hit.depth;
      this.speed *= 1 - 2 * dt;
    }
    this.stayOnLand(fromX, fromZ, ground, dt);
    if (ground.hilly(this.x, this.z)) {
      const dx = Math.sin(this.yaw) * 1.5,
        dz = Math.cos(this.yaw) * 1.5,
        height = (k: number) => ground.height(this.x + dx * k, this.z + dz * k, this.y + 1.5);
      this.pitch = damp(this.pitch, -Math.atan(clamp((height(1) - height(-1)) / 3, -1, 1)), 10, dt);
      this.y = damp(this.y, height(0), 18, dt);
    } else this.jump(ground, dt);
    this.mesh.root.position.set(this.x, this.y + 0.08, this.z);
    this.mesh.root.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.mesh.update({ speed: this.speed, steer: 0, braking: false }, dt, time);
  }

  /** No wheels in the water, and not into the high side of a ramp: along it, if that is possible. */
  private stayOnLand(fromX: number, fromZ: number, ground: WorldGround, dt: number) {
    const closed = (x: number, z: number) =>
      ground.surface(x, z, this.y) === 'water' || (!ground.hilly(x, z) && ramp(ground, x, z) - this.y > STEP_UP);
    // Whoever stands in the wrong place already may drive out of it.
    if (!closed(this.x, this.z) || closed(fromX, fromZ)) return;
    if (!closed(this.x, fromZ)) this.z = fromZ;
    else if (!closed(fromX, this.z)) this.x = fromX;
    else {
      this.x = fromX;
      this.z = fromZ;
    }
    // As fast as it really gets on. Whoever stands there with turning wheels is stuck, and has to look like it.
    this.speed = Math.min(this.speed, Math.hypot(this.x - fromX, this.z - fromZ) / dt);
  }
  /** In the flat city: up a ramp, through the air, and down again. */
  private jump(ground: WorldGround, dt: number) {
    const floor = ramp(ground, this.x, this.z);
    this.vy -= GRAVITY * dt;
    const falling = this.y + this.vy * dt;
    if (falling > floor + 0.01) this.y = falling;
    else {
      // The ramp lifts the car, and at its end the car goes on like that. An edge is steeper than any ramp and throws nobody up.
      const climb = (floor - this.y) / dt;
      this.vy = climb > this.speed * 0.35 ? 0 : Math.max(0, climb);
      this.y = floor;
    }
    const rise = Math.atan2(this.vy, Math.max(6, this.speed));
    this.pitch = damp(this.pitch, floor > 0 || this.y > 0 ? -rise : 0, 8, dt);
  }

  /** How it slides after a bump. */
  get slide(): number[] {
    return [this.px, this.pz, this.spin];
  }
  /** Somebody at another computer has hit it. */
  pushAside([px = 0, pz = 0, spin = 0]: number[]) {
    Object.assign(this, { px, pz, spin, dizzy: 0.9 });
  }
  /** Nobody drives through the cars of other players. They are not pushed: that is up to their own computers. */
  giveWay(others: readonly MovingBody[]) {
    for (const body of others) {
      if (Math.abs(body.y - this.y) > 2) continue;
      for (const { x, z, r } of circlesOf(body)) {
        const ox = this.x - x,
          oz = this.z - z,
          d = Math.hypot(ox, oz) || 0.01,
          depth = r + this.spec.width * 0.6 - d;
        if (depth <= 0) continue;
        this.x += (ox / d) * depth;
        this.z += (oz / d) * depth;
        // As much slower as it drives straight at them
        const into = Math.max(0, -(Math.sin(this.yaw) * ox + Math.cos(this.yaw) * oz) / d);
        this.speed *= 1 - into * 0.5;
      }
    }
  }

  /** Pushes both cars apart when they touch. */
  touch(car: PlayerBody): ChaseContact | undefined {
    if (car.y - this.y > 1.5 || this.y - car.y > 3) return undefined;
    let best: ChaseContact | undefined,
      end = 1;
    for (const { x, z } of circlesOf(car))
      for (const s of [-1, 1]) {
        const ox = x - (this.x + Math.sin(this.yaw) * s * this.spec.length * 0.25),
          oz = z - (this.z + Math.cos(this.yaw) * s * this.spec.length * 0.25);
        const d = Math.hypot(ox, oz) || 0.01,
          depth = car.r + this.spec.width * 0.6 - d;
        if (depth > 0 && (!best || depth > best.depth)) {
          best = { nx: ox / d, nz: oz / d, depth, into: 0, car: this };
          end = s;
        }
      }
    if (!best) return undefined;
    const vx = this.dizzy > 0 ? this.px : Math.sin(this.yaw) * this.speed,
      vz = this.dizzy > 0 ? this.pz : Math.cos(this.yaw) * this.speed;
    best.into = -((car.vx - vx) * best.nx + (car.vz - vz) * best.nz);
    if (best.into > this.steady) {
      const share = car.mass / (car.mass + 1.2);
      this.px = vx - best.nx * best.into * 1.4 * share;
      this.pz = vz - best.nz * best.into * 1.4 * share;
      this.spin = clamp((best.nx * this.pz - best.nz * this.px) * 0.25 * end, -4, 4);
      this.dizzy = 0.9;
    } else if (best.into > 0 && this.dizzy <= 0) {
      // Bumper to bumper: it gives way, and stays where it is.
      const ahead = Math.sin(this.yaw) * best.nx + Math.cos(this.yaw) * best.nz;
      this.speed = Math.max(0, this.speed - best.into * ahead);
    }
    return best;
  }
}
