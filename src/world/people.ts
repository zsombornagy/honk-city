import * as THREE from 'three';
import { damp, makeRng, pick, type Rng, wrapAngle } from '../core/math';
import { Batch } from '../graphics/batch';
import { dissolve } from '../graphics/dissolve';
import type { Contact, MovingBody } from './motion';
import type { Layout } from './plan';
import { blockWalk, COUNTRY_RNG, countryWalks, slabAt, type Walk } from './walks';

const SHIRTS = [0xff6b5e, 0x4aa8ff, 0xffc93c, 0x5fcf80, 0xb57bff, 0xff8fc4, 0xff9a3c, 0x3fd0c9];
const SKIN = [0xffd9b8, 0xe8b088, 0xb97a50, 0x8a5636, 0xffcf5a, 0x9fd8a0];

/** Between these distances people disappear. */
const SIGHT = [140, 170] as const;
/** A bouncy person: one painted mesh, all the life comes from tilting and squashing it. */
export function makePerson(rng: Rng): THREE.Mesh {
  const b = new Batch(),
    shirt = pick(SHIRTS, rng),
    skin = pick(SKIN, rng),
    trousers = pick([0x3d4f7a, 0x5a4636, 0x3b3b44, 0x7a3d5a], rng);
  b.add(new THREE.CapsuleGeometry(0.34, 0.5, 5, 12), shirt, 0, 0.86, 0);
  for (const s of [-1, 1]) {
    b.add(new THREE.CapsuleGeometry(0.13, 0.25, 4, 8), trousers, s * 0.17, 0.26, 0);
    b.add(new THREE.CapsuleGeometry(0.1, 0.42, 4, 8), skin, s * 0.44, 0.92, 0, 0, 0, s * 0.5);
    b.ball(0xffffff, 0.12, s * 0.13, 1.62, 0.29, 10).ball(0x1c1c22, 0.06, s * 0.13, 1.62, 0.39, 8);
  }
  b.ball(skin, 0.38, 0, 1.55, 0, 14).add(
    new THREE.TorusGeometry(0.11, 0.025, 6, 10, Math.PI),
    0x7a2f2f,
    0,
    1.46,
    0.35,
    0,
    0,
    Math.PI,
  );
  const hair = pick([0x3a2a1e, 0xd9a441, 0xc2562e, 0x222228, 0xe86fae], rng);
  switch (Math.floor(rng() * 5)) {
    case 0:
      b.cylinder(pick(SHIRTS, rng), 0.3, 0.33, 0.28, 0, 1.78, 0).cylinder(0x222228, 0.52, 0.52, 0.05, 0, 1.78, 0, 16);
      break;
    case 1:
      b.add(new THREE.ConeGeometry(0.26, 0.6, 12), pick(SHIRTS, rng), 0, 2.12, 0).ball(0xffffff, 0.1, 0, 2.44, 0, 8);
      break;
    case 2:
      for (let i = 0; i < 6; i++) b.ball(hair, 0.17, Math.cos(i) * 0.24, 1.86, Math.sin(i) * 0.24, 8);
      break;
    case 3:
      b.add(new THREE.SphereGeometry(0.41, 14, 8, 0, 6.3, 0, 1.3), hair, 0, 1.58, -0.03);
      break;
    default:
      b.add(new THREE.SphereGeometry(0.41, 14, 8, 0, 6.3, 0, 1.2), pick(SHIRTS, rng), 0, 1.6, 0).box(
        0x333333,
        0.4,
        0.05,
        0.3,
        0,
        1.74,
        0.42,
      );
  }
  const mesh = b.mesh(material)!;
  return mesh;
}
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });

/** Metres. In Honk City everybody always walks: it is not further across. */
const ASLEEP = 800;

/** Height of the middle of a body, around which it turns in the air. */
const MIDDLE = 0.9;
/** What can touch the ground when somebody rolls over it: x to the side, y up, and how thick it is there. */
const CORNERS: [x: number, y: number, thick: number][] = [
  [-0.17, 0.13, 0.15],
  [0.17, 0.13, 0.15],
  [-0.56, 0.7, 0.12],
  [0.56, 0.7, 0.12],
  [0, 0.86, 0.36],
  [0, 1.58, 0.44],
  [0, 1.78, 0.5],
  [0, 2.42, 0.12],
];

/** `jump` out of the way and `stare` after the car, or `tumble` after a bump and lie `flat` for a moment. */
type State = 'walk' | 'jump' | 'stare' | 'tumble' | 'flat' | 'cheer';
interface Walker {
  mesh: THREE.Mesh;
  walk: Walk;
  /** Position along the walk, in metres. */
  s: number;
  dir: 1 | -1;
  pace: number;
  phase: number;
  state: State;
  time: number;
  x: number;
  /** Height of the ground under the feet. */
  floor: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
}

export class People {
  readonly group = new THREE.Group();
  private list: Walker[] = [];
  onOuch: (x: number, y: number, z: number, hit: boolean) => void = () => {};

  /** `wall` pushes a circle out of a house. */
  constructor(
    layout: Layout,
    count: number,
    private readonly ground: { height(x: number, z: number, y?: number): number },
    private readonly wall: (x: number, z: number, r: number, y: number) => Contact | undefined,
  ) {
    const rng = makeRng(7);
    const shapes = Array.from({ length: 14 }, () => makePerson(rng)),
      far = dissolve(shapes[0].material as THREE.Material, { within: SIGHT });
    for (const shape of shapes) shape.material = far;
    const add = (walk: Walk, s: number, rng: Rng) => {
      const mesh = shapes[this.list.length % shapes.length].clone(),
        { x, y, z } = walk.at(s);
      this.group.add(mesh);
      this.list.push({
        mesh,
        walk,
        s,
        dir: rng() < 0.5 ? 1 : -1,
        pace: 1.1 + rng() * 0.8,
        phase: rng() * 6,
        state: 'walk',
        time: 0,
        x,
        floor: y,
        y,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        spin: 0,
      });
    };
    for (let i = 0; i < count; i++) add(blockWalk(layout.blocks[(i * 5 + 3) % layout.blocks.length]), rng() * 220, rng);
    const free = COUNTRY_RNG();
    for (const walk of countryWalks()) add(walk, free() * walk.length, free);
  }

  /** Where everybody is and which way they look. */
  get walkers() {
    return this.list.map(({ x, y, z, mesh }) => ({ x, y, z, yaw: mesh.rotation.y }));
  }
  /** For the tests: what everybody does, and how deep the lowest point of each body is in the ground. */
  inspect(only?: number) {
    return (only === undefined ? this.list : [this.list[only]]).map((p, i) => {
      p.mesh.updateMatrixWorld(true);
      const low = new THREE.Box3().setFromObject(p.mesh, true).min.y;
      return { id: only ?? i, state: p.state, x: p.x, z: p.z, floor: p.floor, under: p.floor - low };
    });
  }
  /** Everybody close by enjoys a horn. */
  cheer(x: number, z: number) {
    for (const p of this.list)
      if (p.state === 'walk' && Math.hypot(p.x - x, p.z - z) < 18) {
        p.state = 'cheer';
        p.time = 0;
      }
  }

  /** `others` are cars of other players near by. */
  update(dt: number, time: number, car: MovingBody, others: readonly MovingBody[] = []) {
    const speed = Math.hypot(car.vx, car.vz);
    for (const p of this.list) {
      const dx = p.x - car.x,
        dz = p.z - car.z,
        d = Math.hypot(dx, dz);
      p.mesh.visible = d < SIGHT[1];
      p.time += dt;
      // Whoever is out of sight in another town may stand still.
      if (d > ASLEEP && p.state === 'walk') continue;

      // People always see a car coming and leap out of the way. Nobody gets hurt in Honk City.
      if (
        (p.state === 'walk' || p.state === 'cheer' || p.state === 'stare') &&
        speed > 3 &&
        Math.abs(car.y - p.floor) < 2
      )
        this.dodge(p, dx, dz, d, car, speed);
      for (const o of others) this.dodgeOther(p, o);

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
          this.fly(p, dt);
          // Upright, leaning into the leap, with long legs in the air
          const lean = Math.sin(Math.min(1, p.time / 0.55) * Math.PI) * 0.5;
          r.set(lean, Math.atan2(p.vx, p.vz), 0, 'YXZ');
          m.scale.set(1, 1 + lean * 0.25, 1);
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
          m.scale.set(1 + landing * 0.12, 1 - landing * 0.25, 1 + landing * 0.12);
          p.y = p.floor + (p.time > 0.35 ? Math.abs(Math.sin((p.time - 0.35) * 11)) * 0.16 : 0);
          if (p.time > 1.3) this.goBack(p);
          break;
        }
        case 'tumble':
          this.fly(p, dt);
          r.x += p.spin * dt;
          r.z += p.spin * 0.4 * dt;
          if (p.y <= this.lowest(p)) {
            p.y = this.lowest(p);
            if (p.vy >= 0) break;
            if (p.vy < -4) {
              p.vy *= -0.4;
              p.vx *= 0.5;
              p.vz *= 0.5;
              p.spin *= 0.5;
            } else {
              p.state = 'flat';
              p.time = 0;
              // The shortest way to lie down
              r.x = wrapAngle(r.x);
              r.z = wrapAngle(r.z);
            }
          }
          break;
        case 'flat':
          // Lies there for a moment, then springs up again.
          r.x = damp(r.x, p.time < 0.7 ? Math.PI / 2 : 0, 10, dt);
          r.z = damp(r.z, 0, 8, dt);
          p.y = this.lowest(p);
          m.scale.y = 1 + (p.time > 0.7 ? Math.sin(p.time * 26) * 0.2 * Math.max(0, 1.7 - p.time) : 0);
          if (p.time > 1.7) this.goBack(p);
          break;
      }
      if (p.state === 'tumble' || p.state === 'flat') {
        // Around the middle and not around the feet: head down they would be in the ground otherwise.
        UP.set(0, MIDDLE, 0).applyEuler(r);
        m.position.set(p.x - UP.x, p.y + MIDDLE - UP.y, p.z - UP.z);
      } else m.position.set(p.x, p.y, p.z);
    }
  }

  private dodgeOther(p: Walker, o: MovingBody) {
    const speed = Math.hypot(o.vx, o.vz),
      dx = p.x - o.x,
      dz = p.z - o.z;
    if (!(p.state === 'walk' || p.state === 'cheer' || p.state === 'stare')) return;
    if (speed > 3 && Math.abs(o.y - p.floor) < 2) this.dodge(p, dx, dz, Math.hypot(dx, dz), o, speed);
  }
  private dodge(p: Walker, dx: number, dz: number, d: number, car: MovingBody, speed: number) {
    const along = (dx * car.vx + dz * car.vz) / speed,
      across = (dx * -car.vz + dz * car.vx) / speed;
    const hit = d < car.r + 0.5;
    if (!hit && !(along > 0 && along < speed * 0.55 + 2 && Math.abs(across) < car.r + 0.5)) return;
    const away = Math.sign(across) || 1,
      push = hit ? 4 + Math.min(speed, 25) * 0.16 : 5.5;
    p.vx = (-car.vz / speed) * away * push + (hit ? car.vx * 0.3 : 0);
    p.vz = (car.vx / speed) * away * push + (hit ? car.vz * 0.3 : 0);
    p.vy = hit ? 6 + Math.min(speed, 25) * 0.08 : 4.2;
    p.spin = (Math.random() < 0.5 ? -1 : 1) * 9;
    p.state = hit ? 'tumble' : 'jump';
    p.time = 0;
    this.onOuch(p.x, p.floor + 2.2, p.z, hit);
  }
  /** Through the air, but not through a house, and always above the ground that is really there. */
  private fly(p: Walker, dt: number) {
    p.vy -= 15 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    const wall = this.wall(p.x, p.z, 0.4, p.floor + 0.6);
    if (wall) {
      p.x += wall.nx * wall.depth;
      p.z += wall.nz * wall.depth;
      const into = Math.min(0, p.vx * wall.nx + p.vz * wall.nz);
      p.vx -= wall.nx * into;
      p.vz -= wall.nz * into;
    }
    p.floor = this.floorAt(p);
  }
  private floorAt(p: Walker) {
    return Math.max(this.ground.height(p.x, p.z, p.floor + 1), slabAt(p.x, p.z) ?? -Infinity);
  }
  /** Where `y` has to be so that nothing of a turned body is under the ground. */
  private lowest(p: Walker) {
    let need = 0;
    for (const [x, y, thick] of CORNERS)
      need = Math.max(need, thick - UP.set(x, y - MIDDLE, 0).applyEuler(p.mesh.rotation).y);
    return p.floor - MIDDLE + need;
  }
  /** To the nearest point of the pavement, on foot. */
  private goBack(p: Walker) {
    p.state = 'walk';
    p.mesh.scale.set(1, 1, 1);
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
  private walk(p: Walker, dt: number, time: number) {
    const m = p.mesh,
      r = m.rotation;
    let at = p.walk.at(p.s),
      yaw = at.yaw + (p.dir < 0 ? Math.PI : 0),
      hurry = 1;
    const dx = at.x - p.x,
      dz = at.z - p.z,
      d = Math.hypot(dx, dz);
    if (d > 0.5) {
      const step = Math.min(d, 2.6 * dt) / d;
      p.x += dx * step;
      p.z += dz * step;
      yaw = Math.atan2(dx, dz);
      hurry = 1.6;
      p.floor = damp(p.floor, d > 1.2 ? this.floorAt(p) : at.y, 14, dt);
    } else {
      p.s += p.dir * p.pace * dt;
      at = p.walk.at(p.s);
      p.x = damp(p.x, at.x, 8, dt);
      p.z = damp(p.z, at.z, 8, dt);
      p.floor = damp(p.floor, at.y, 14, dt);
    }
    const w = time * p.pace * 6 * hurry + p.phase;
    r.set(0.06 + Math.sin(w * 2) * 0.05, r.y + wrapAngle(yaw - r.y) * Math.min(1, dt * 6), Math.sin(w) * 0.17, 'XYZ');
    p.y = p.floor + Math.abs(Math.sin(w)) * 0.09;
    m.scale.set(1, 1 + Math.sin(w * 2) * 0.05, 1);
  }
}
const UP = new THREE.Vector3();
