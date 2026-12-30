import * as THREE from 'three';
import { damp } from '../../core/math';
import { Batch } from '../../graphics/batch';
import type { Barrier } from '../countryTraffic';
import { metal, plain } from '../materials';
import { RAILWAY, type TrackCrossing } from '../plan';

const WHITE = 0xf4f1ea,
  RED = 0xd23a2c,
  IRON = 0x4a4f57;
/** From the rails to the barrier, straight across. */
const BACK = 4.6;
/** An open barrier points almost straight up. */
const OPEN = 1.42;
/** The hinge over the road. */
const HINGE = 1.05;
/** Seconds that a barrier stays up when somebody has pushed it. */
const PUSHED = 3;
/** Metres that are always kept free in front of the train and behind it, and the seconds that a train needs to get there. */
const ROOM = 8,
  AHEAD = 6;

/** The piece of rails that a train is on, in metres along the line: its nose is `s + front`, its end `s - tail`. */
export interface OnRails {
  s: number;
  speed: number;
  front: number;
  tail: number;
}
/** Whether a barrier has to be down: the train is on the crossing, or it will be there soon. `length` is once around. */
export function isClosed(at: number, { s, speed, front, tail }: OnRails, length: number): boolean {
  const soon = Math.abs(speed) * AHEAD + ROOM,
    before = tail + (speed < 0 ? soon : 3),
    after = front + (speed < 0 ? 3 : soon),
    // Metres that the crossing is ahead of the end of the train
    ahead = (((at - s + before) % length) + length) % length;
  return ahead < before + after;
}

interface Arm {
  crossing: TrackCrossing;
  mesh: THREE.Object3D;
  lamps: THREE.Object3D[];
  /** Where cars wait, and the way along the arm from its hinge to its end. */
  stop: Barrier;
  dx: number;
  dz: number;
  long: number;
  turn: number;
  /** The train comes. */
  shut: boolean;
  pushed: number;
}

/** Half barriers with two lamps at every place where a road crosses the rails. */
export class LevelCrossings {
  readonly group = new THREE.Group();
  private readonly arms: Arm[] = [];
  /** Somebody drove against a barrier that was down. */
  onPush: (x: number, y: number, z: number) => void = () => {};

  constructor() {
    const posts = new Batch(),
      steel = new Batch(),
      red = new THREE.MeshBasicMaterial({ color: 0xff3a22 }),
      disc = new THREE.CircleGeometry(0.15, 18);
    for (const crossing of RAILWAY!.crossings) {
      const { road, roadS, x, y, z, s } = crossing,
        i = road.points.findIndex((p) => p.s > roadS),
        a = road.points[i - 1],
        b = road.points[i],
        l = b.s - a.s,
        rails = RAILWAY!.at(s),
        across = Math.abs((b.x - a.x) * rails.dz - (b.z - a.z) * rails.dx) / l;
      for (const way of [1, -1]) {
        // Drivers look along (fx, fz) and keep to the right, which is (-fz, fx).
        const fx = ((b.x - a.x) / l) * way,
          fz = ((b.z - a.z) / l) * way,
          back = (BACK + road.half * Math.sqrt(1 - across ** 2)) / across,
          out = road.half + 0.8,
          hx = x - fx * back - fz * out,
          hz = z - fz * back + fx * out,
          yaw = Math.atan2(fx, fz),
          long = road.half + 0.5;
        // Seen by the drivers: x goes to their left, z towards the rails.
        for (const p of [posts, steel]) p.origin(hx, y, hz, yaw);
        posts.box(IRON, 0.4, HINGE + 0.15, 0.4).box(RED, 0.44, 0.12, 0.44, 0, HINGE + 0.15, 0);
        steel.cylinder(0xb9bec2, 0.06, 0.06, 3.1, -0.45, 0, 0, 10);
        for (const lean of [-1, 1])
          posts.add(
            new THREE.BoxGeometry(1.25, 0.18, 0.04),
            WHITE,
            -0.45,
            2.85,
            -0.08 + lean * 0.012,
            0,
            0,
            lean * 0.6,
          );
        for (const lean of [-1, 1])
          for (const end of [-1, 1])
            posts.add(
              new THREE.BoxGeometry(0.24, 0.185, 0.045),
              RED,
              -0.45 + Math.cos(0.6) * 0.51 * end,
              2.85 + Math.sin(0.6) * 0.51 * end * lean,
              -0.08 + lean * 0.012,
              0,
              0,
              lean * 0.6,
            );
        posts.box(0x23262b, 0.95, 0.42, 0.1, -0.45, 1.95, -0.06);
        const lamps = [-1, 1].map((e) => {
          const lamp = new THREE.Mesh(disc, red);
          lamp.position.set(-0.45 + e * 0.24, 2.16, -0.13).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
          lamp.position.add(new THREE.Vector3(hx, y, hz));
          // A disc looks along +z, and these look at who comes.
          lamp.rotation.y = yaw + Math.PI;
          lamp.visible = false;
          this.group.add(lamp);
          return lamp;
        });
        const arm = new Batch(),
          pieces = 7;
        for (let k = 0; k < pieces; k++)
          arm.box(k % 2 ? WHITE : RED, long / pieces, 0.13, 0.07, (long / pieces) * (k + 0.5), -0.065, 0);
        arm.box(IRON, 0.7, 0.3, 0.16, -0.45, -0.15, 0);
        const mesh = arm.mesh(plain)!;
        mesh.position.set(hx, y + HINGE, hz);
        mesh.rotation.set(0, yaw, OPEN, 'YXZ');
        this.group.add(mesh);
        const lane = road.half * 0.48;
        this.arms.push({
          crossing,
          mesh,
          lamps,
          stop: { x: x - fx * back - fz * lane, y, z: z - fz * back + fx * lane, yaw },
          dx: fz,
          dz: -fx,
          long,
          turn: OPEN,
          shut: false,
          pushed: 0,
        });
      }
    }
    this.group.add(posts.mesh(plain)!, steel.mesh(metal)!);
  }

  /** Where other drivers have to wait at this moment. */
  get closed(): Barrier[] {
    return this.arms.filter((a) => a.shut || a.turn < 0.9).map((a) => a.stop);
  }
  /** How far away the nearest bell is that rings. */
  bell(x: number, z: number): number {
    return Math.min(Infinity, ...this.arms.filter((a) => a.shut).map(({ stop }) => Math.hypot(stop.x - x, stop.z - z)));
  }

  /** `cars` are those that may push a barrier up: nobody has to wait who does not want to. */
  update(dt: number, time: number, train: OnRails, cars: readonly { x: number; y: number; z: number; r: number }[]) {
    const { length } = RAILWAY!.track,
      blink = Math.floor(time * 1.8) % 2;
    for (const arm of this.arms) {
      arm.shut = isClosed(arm.crossing.s, train, length);
      const { mesh, dx, dz, long } = arm,
        { x, y, z } = mesh.position;
      arm.pushed -= dt;
      if (arm.turn < 0.5)
        for (const car of cars) {
          const along = Math.min(long, Math.max(0, (car.x - x) * dx + (car.z - z) * dz)),
            d = Math.hypot(car.x - x - dx * along, car.z - z - dz * along);
          if (d > car.r + 0.3 || Math.abs(car.y - y) > 3) continue;
          if (arm.pushed < 0) this.onPush(x + dx * along, y, z + dz * along);
          arm.pushed = PUSHED;
        }
      const want = arm.shut && arm.pushed < 0 ? 0 : OPEN;
      // Quickly up when somebody is in the way
      arm.turn = damp(arm.turn, want, arm.pushed > 0 ? 12 : 1.8, dt);
      mesh.rotation.z = arm.turn;
      arm.lamps.forEach((lamp, i) => {
        lamp.visible = arm.shut && i === blink;
      });
    }
  }
}
