import * as THREE from 'three';
import { clamp, damp, makeRng, pick, wrapAngle } from '../core/math';
import { CarMesh } from '../vehicles/carMesh';
import { CAR_SPECS } from '../vehicles/catalog';
import type { Contact, MovingBody } from './motion';
import { BLOCKS, type Crossing, inCity, LANE, type Point, roadAt } from './plan';

const COLORS = [0xf2f2f2, 0x4a7fb5, 0x59a96a, 0xe0a030, 0x9a6fb0, 0x707884, 0x3fb8b0];

/** Dented cars are whole again when they are this far away. */
const MENDED = 110;

export interface Driver {
  mesh: CarMesh;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** Crossing it comes from and the one it drives to. */
  from: Crossing;
  to: Crossing;
  next: Crossing;
  /** Sliding away after a bump. */
  px: number;
  pz: number;
  spin: number;
  dizzy: number;
  waiting: number;
}

/** `vx`, `vz` is how fast the other car was; `push` sends it sliding away. */
export interface TrafficContact extends Contact {
  vx: number;
  vz: number;
  push(vx: number, vz: number): void;
  /** The other car, which gets dents as well. */
  mesh: CarMesh;
  yaw: number;
}

/** Calm city drivers: they keep to the right lane, brake for others and forgive every bump. */
export class Traffic {
  readonly group = new THREE.Group();
  private list: Driver[] = [];
  private rng = makeRng(11);
  onHonk: (x: number, z: number) => void = () => {};

  constructor(count: number) {
    for (let i = 0; i < count; i++) {
      const spec = CAR_SPECS[[0, 1, 0, 2, 0, 1][i % 6]];
      const mesh = new CarMesh(spec, COLORS[i % COLORS.length]);
      this.group.add(mesh.root);
      const from: Crossing = [(i * 2 + 1) % BLOCKS, (i * 3 + 1) % (BLOCKS + 1)],
        to: Crossing = [from[0] + 1, from[1]];
      const d: Driver = {
        mesh,
        x: 0,
        z: 0,
        yaw: 0,
        speed: 5,
        from,
        to,
        next: to,
        px: 0,
        pz: 0,
        spin: 0,
        dizzy: 0,
        waiting: 0,
      };
      d.next = this.choose(d);
      const p = this.lane(d, 25);
      d.x = p.x;
      d.z = p.z;
      d.yaw = Math.PI / 2;
      this.list.push(d);
    }
  }

  private choose(d: Driver): Crossing {
    const [x, z] = d.to;
    const options = (
      [
        [x + 1, z],
        [x - 1, z],
        [x, z + 1],
        [x, z - 1],
      ] as Crossing[]
    ).filter((n) => inCity(n) && !(n[0] === d.from[0] && n[1] === d.from[1]));
    return pick(options, this.rng);
  }
  /** A point in the right lane, `back` metres before the crossing ahead. */
  private lane(d: Driver, back: number, a = d.from, b = d.to) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1];
    // The right side of the direction (dx, dz) seen from above.
    return { x: roadAt(b[0]) - dx * back - dz * LANE, z: roadAt(b[1]) - dz * back + dx * LANE, dx, dz };
  }

  get cars(): readonly Driver[] {
    return this.list;
  }

  /**
   * `reckless` are cars that brake for nobody: police and thieves. Returns the car that the player touches.
   */
  update(dt: number, time: number, car: MovingBody, reckless: readonly Point[] = []): TrafficContact | undefined {
    let contact: TrafficContact | undefined;
    for (const d of this.list) {
      const spec = d.mesh.spec;
      if (d.dizzy > 0) {
        d.dizzy -= dt;
        d.x += d.px * dt;
        d.z += d.pz * dt;
        const f = Math.exp(-2.2 * dt);
        d.px *= f;
        d.pz *= f;
        d.spin *= f;
        d.yaw = wrapAngle(d.yaw + d.spin * dt);
        d.speed = 0;
      } else {
        const line = this.lane(d, 0);
        const left = (line.x - d.x) * line.dx + (line.z - d.z) * line.dz;
        // Start turning before the crossing: aim at the lane of the next street.
        if (left < 9) {
          d.from = d.to;
          d.to = d.next;
          d.next = this.choose(d);
        }
        const l = this.lane(d, 0);
        const remaining = (l.x - d.x) * l.dx + (l.z - d.z) * l.dz;
        const aim = { x: l.x - l.dx * (remaining - 7), z: l.z - l.dz * (remaining - 7) };
        const turn = wrapAngle(Math.atan2(aim.x - d.x, aim.z - d.z) - d.yaw);
        d.yaw = wrapAngle(d.yaw + clamp(turn * 3, -1.6, 1.6) * dt * clamp(d.speed / 4, 0, 1));

        const fx = Math.sin(d.yaw),
          fz = Math.cos(d.yaw);
        let want = Math.abs(turn) > 0.35 ? 4.5 : 9.5;
        const look = (x: number, z: number, room: number) => {
          const ax = x - d.x,
            az = z - d.z,
            ahead = ax * fx + az * fz;
          if (ahead > 0 && ahead < room + d.speed && Math.abs(ax * fz - az * fx) < 2.3)
            want = Math.min(want, Math.max(0, (ahead - room) * 0.9));
        };
        look(car.x, car.z, 6.5);
        for (const o of reckless) look(o.x, o.z, 9);
        // Two cars that wait for each other for too long simply squeeze past.
        if (d.waiting < 5) for (const o of this.list) if (o !== d) look(o.x, o.z, 6.5);
        d.waiting = want < 0.5 ? d.waiting + dt : Math.max(0, d.waiting - dt * 2);
        if (d.waiting > 3 && d.waiting - dt <= 3 && Math.hypot(car.x - d.x, car.z - d.z) < 14) this.onHonk(d.x, d.z);
        d.speed = damp(d.speed, want, want < d.speed ? 5 : 1.2, dt);
        d.x += fx * d.speed * dt;
        d.z += fz * d.speed * dt;
      }

      // Police and thieves do not brake: whoever is in their way is bumped aside.
      for (const o of reckless) {
        const ox = d.x - o.x,
          oz = d.z - o.z,
          gap = Math.hypot(ox, oz) || 0.1;
        if (gap < 3.4 && d.dizzy < 1) {
          d.px = (ox / gap) * 7;
          d.pz = (oz / gap) * 7;
          d.spin = ox > 0 ? 2 : -2;
          d.dizzy = 1.6;
          this.onHonk(d.x, d.z);
        }
      }
      const dx = car.x - d.x,
        dz = car.z - d.z,
        dist = Math.hypot(dx, dz);
      if (dist < 7 && car.y < 1.5) {
        // The other car as two circles, front and back.
        for (const s of [-1, 1]) {
          const ox = car.x - (d.x + Math.sin(d.yaw) * s * spec.length * 0.25),
            oz = car.z - (d.z + Math.cos(d.yaw) * s * spec.length * 0.25);
          const o = Math.hypot(ox, oz) || 0.01,
            depth = car.r + spec.width * 0.6 - o;
          if (depth > 0 && (!contact || depth > contact.depth)) {
            contact = {
              nx: ox / o,
              nz: oz / o,
              mesh: d.mesh,
              yaw: d.yaw,
              depth,
              vx: d.dizzy > 0 ? d.px : Math.sin(d.yaw) * d.speed,
              vz: d.dizzy > 0 ? d.pz : Math.cos(d.yaw) * d.speed,
              push: (x, z) => {
                d.px = x;
                d.pz = z;
                d.spin = clamp((ox * z - oz * x) * 0.12 * s, -4, 4);
                d.dizzy = 1.6;
              },
            };
          }
        }
      }
      d.mesh.root.visible = dist < 260;
      d.mesh.root.position.set(d.x, 0.08, d.z);
      d.mesh.root.rotation.y = d.yaw;
      d.mesh.update({ speed: d.speed, steer: 0, braking: d.speed < 0.5 }, dt, time);
      // Nobody is looking: the garage was quick.
      if (d.mesh.wreck && dist > MENDED) d.mesh.repair();
    }
    return contact;
  }
}
