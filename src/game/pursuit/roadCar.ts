import { clamp, damp, wrapAngle } from '../../core/math';
import { CarMesh } from '../../vehicles/carMesh';
import { type CarId, type CarSpec, carSpec } from '../../vehicles/catalog';
import type { Colliders } from '../../world/colliders';
import { type Contact, circlesOf, type MovingBody } from '../../world/motion';
import type { Point, WorldGround } from '../../world/plan';

/** The player, as far as police and thieves care. */
export interface PlayerBody extends MovingBody {
  yaw: number;
  mass: number;
}
/** What a car of the game has to know about the world. */
export interface Around {
  obstacles: Colliders;
  ground: WorldGround;
}
/** `into` is how fast the two cars hit each other. */
export interface ChaseContact extends Contact {
  into: number;
  car: RoadCar;
}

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
    Object.assign(this, { x, y, z, yaw, speed: 0, dizzy: 0, pitch: 0 });
    this.mesh.repair();
  }

  drive(to: Point, want: number, dt: number, { obstacles, ground }: Around, time: number) {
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
    const hit = obstacles.hit(this.x, this.z, this.spec.width * 0.6, this.y + 0.5);
    if (hit) {
      this.x += hit.nx * hit.depth;
      this.z += hit.nz * hit.depth;
      this.speed *= 1 - 2 * dt;
    }
    if (ground.hilly(this.x, this.z)) {
      const dx = Math.sin(this.yaw) * 1.5,
        dz = Math.cos(this.yaw) * 1.5,
        height = (k: number) => ground.height(this.x + dx * k, this.z + dz * k, this.y + 1.5);
      this.pitch = damp(this.pitch, -Math.atan(clamp((height(1) - height(-1)) / 3, -1, 1)), 10, dt);
      this.y = damp(this.y, height(0), 18, dt);
    } else this.y = this.pitch = 0;
    this.mesh.root.position.set(this.x, this.y + 0.08, this.z);
    this.mesh.root.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.mesh.update({ speed: this.speed, steer: 0, braking: false }, dt, time);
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
    if (best.into > 1.5) {
      const share = car.mass / (car.mass + 1.2);
      this.px = vx - best.nx * best.into * 1.4 * share;
      this.pz = vz - best.nz * best.into * 1.4 * share;
      this.spin = clamp((best.nx * this.pz - best.nz * this.px) * 0.25 * end, -4, 4);
      this.dizzy = 0.9;
    }
    return best;
  }
}
