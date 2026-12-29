import * as THREE from 'three';
import { clamp, wrapAngle } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { type Contact, circlesOf, type MovingBody, nearestTo } from '../motion';
import type { CatPlace } from '../plan';
import { HIDEOUTS, HONK_CITY, land } from '../plan';

interface Coat {
  fur: number;
  /** Chest, paws and muzzle. */
  light: number;
  stripes?: number;
}
const COATS: Coat[] = [
  { fur: 0xe58a3c, light: 0xfbead2, stripes: 0xc56a24 },
  { fur: 0x8d929c, light: 0xf2f2f0, stripes: 0x666b76 },
  { fur: 0x2b2b31, light: 0xf6f6f4 },
  { fur: 0xf4efe6, light: 0xffffff, stripes: 0xd99a5a },
  { fur: 0x26262b, light: 0x34343a },
  { fur: 0x9a7350, light: 0xead9bd, stripes: 0x6e4e33 },
];
const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
type Pose = 'sits' | 'sleeps' | 'peeks';

/** The head looks along +z. `eyes` is how far they are open. */
function head(b: Batch, { fur, light, stripes }: Coat, y: number, z: number, eyes: number) {
  b.ball(fur, 0.17, 0, y, z, 16).ball(light, 0.085, 0, y - 0.055, z + 0.115, 10);
  b.ball(0xe88a92, 0.022, 0, y - 0.02, z + 0.196, 6);
  for (const s of [-1, 1]) {
    b.add(new THREE.ConeGeometry(0.07, 0.15, 4), fur, s * 0.1, y + 0.185, z - 0.01, 0, 0.4 * s, -s * 0.25);
    b.add(new THREE.ConeGeometry(0.038, 0.09, 4), 0xe9a7a0, s * 0.1, y + 0.18, z + 0.03, 0.1, 0.4 * s, -s * 0.25);
    if (eyes) {
      b.ball(0xb8dc5a, 0.036, s * 0.075, y + 0.035, z + 0.138, 8);
      b.box(0x16161a, 0.014, 0.05, 0.02, s * 0.078, y + 0.01, z + 0.165);
    } else b.box(0x3a2c26, 0.07, 0.012, 0.02, s * 0.08, y + 0.02, z + 0.152);
    for (const k of [-1, 1])
      b.add(
        new THREE.BoxGeometry(0.16, 0.005, 0.005),
        0xf4f4f4,
        s * 0.16,
        y - 0.05 + k * 0.014,
        z + 0.13,
        0,
        s * 0.3,
        k * s * 0.14,
      );
  }
  if (stripes !== undefined)
    for (const x of [-0.045, 0, 0.045]) b.box(stripes, 0.018, 0.05, 0.07, x, y + 0.125, z + 0.03);
}
/** Half a metre of cat. */
function shape(coat: Coat, pose: Pose): THREE.BufferGeometry {
  const b = new Batch(),
    { fur, light, stripes } = coat;
  if (pose === 'sits') {
    b.turned(fur, [
      [0, 0],
      [0.17, 0.01],
      [0.2, 0.1],
      [0.17, 0.26],
      [0.115, 0.42],
      [0.08, 0.5],
      [0, 0.52],
    ]);
    b.ball(light, 0.1, 0, 0.33, 0.055, 10);
    for (const s of [-1, 1]) {
      b.add(new THREE.CapsuleGeometry(0.042, 0.26, 3, 8), fur, s * 0.07, 0.17, 0.15);
      b.ball(light, 0.052, s * 0.07, 0.035, 0.18, 8);
      b.ball(fur, 0.1, s * 0.13, 0.1, 0.02, 10);
    }
    head(b, coat, 0.62, 0.05, 1);
    for (let i = 0; i < 9; i++) {
      const a = 2.9 - i * 0.27;
      b.ball(i > 6 ? light : fur, 0.045 - i * 0.001, Math.sin(a) * 0.24, 0.045, Math.cos(a) * 0.23, 8);
    }
    if (stripes !== undefined)
      for (let i = 0; i < 3; i++)
        b.add(
          new THREE.TorusGeometry(0.183 - i * 0.022, 0.012, 4, 14, 2.6),
          stripes,
          0,
          0.14 + i * 0.1,
          0,
          Math.PI / 2,
          0,
          0.27 + Math.PI,
        );
  } else {
    // Rolled up like a bun, with the head on the tail
    b.add(new THREE.SphereGeometry(0.3, 22, 14).scale(1, 0.62, 0.86), fur, 0, 0.17, -0.02);
    b.add(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 0.8, 1), fur, -0.15, 0.13, 0.13);
    head(b, coat, 0.17, 0.27, pose === 'peeks' ? 1 : 0);
    for (let i = 0; i < 13; i++) {
      const a = -1.75 + i * 0.19;
      b.ball(i > 9 ? light : fur, 0.055 - i * 0.001, Math.sin(a) * 0.33, 0.055, Math.cos(a) * 0.32, 8);
    }
    for (const s of [-1, 1]) b.ball(light, 0.045, s * 0.07, 0.04, 0.4, 8);
    if (stripes !== undefined)
      for (let i = 0; i < 5; i++)
        b.add(
          new THREE.TorusGeometry(0.262 - Math.abs(i - 2) * 0.02, 0.013, 4, 16, 2.2),
          stripes,
          (i - 2) * 0.095,
          0.1,
          -0.02,
          0,
          Math.PI / 2,
          0.47,
        );
  }
  return b.geometry()!;
}
const shapes = new Map<string, THREE.BufferGeometry>();
export function catMesh(coat: number, pose: Pose) {
  const key = `${coat}${pose}`;
  if (!shapes.has(key)) shapes.set(key, shape(COATS[coat], pose));
  const mesh = new THREE.Mesh(shapes.get(key)!, fur);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Cats are a little larger than life, as everybody in this city. */
const SIZE = 1.45;
const HEARS = 17;
interface Cat {
  home: CatPlace;
  root: THREE.Group;
  sits: THREE.Mesh;
  sleeps: THREE.Mesh;
  /** `rest` at home, `leap` into the air, then `huff` with the back to whoever did this, and `back` home. */
  state: 'rest' | 'leap' | 'huff' | 'back';
  time: number;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  up: number;
  vy: number;
  /** Sleeps when nobody disturbs it. */
  lazy: boolean;
}

export class Cats {
  readonly group = new THREE.Group();
  private readonly list: Cat[];
  private readonly giant = new THREE.Group();
  private readonly eyes: { shut: THREE.Mesh; open: THREE.Mesh };
  private awake = 0;
  private snore = 0;
  /** A cat was met; `rude` is with a horn or at high speed. */
  onMeet: (x: number, y: number, z: number, rude: boolean) => void = () => {};
  /** Every now and then while it sleeps, or once when it is disturbed. */
  onGiant: (x: number, y: number, z: number, awake: boolean) => void = () => {};

  constructor(
    places: CatPlace[],
    private readonly wall: (x: number, z: number, r: number, y: number) => Contact | undefined,
  ) {
    this.list = places.map((home, i) => {
      const root = new THREE.Group(),
        coat = i % COATS.length,
        sits = catMesh(coat, 'sits'),
        sleeps = catMesh(coat, 'sleeps');
      root.add(sits, sleeps);
      root.scale.setScalar(SIZE);
      this.group.add(root);
      return {
        home,
        root,
        sits,
        sleeps,
        state: 'rest',
        time: i,
        ...home,
        vx: 0,
        vz: 0,
        up: 0,
        vy: 0,
        lazy: i % 3 !== 0,
      };
    });
    const { x, z } = HIDEOUTS.bigCat;
    this.eyes = { shut: catMesh(0, 'sleeps'), open: catMesh(0, 'peeks') };
    this.giant.add(this.eyes.shut, this.eyes.open);
    // Looks down to the bay
    this.giant.position.set(x, land.drawn(x, z) - 0.25, z);
    this.giant.rotation.y = 0.5;
    if (HONK_CITY) this.group.add(this.giant);
    this.pose(0);
  }
  get cats() {
    return this.list.map(({ x, z, home, state, up }) => ({ x, z, y: home.y, state, up }));
  }

  honk(x: number, z: number) {
    for (const c of this.list)
      if (c.state === 'rest' && Math.hypot(c.x - x, c.z - z) < HEARS) {
        this.leap(c, 0, 0);
        c.yaw = Math.atan2(x - c.x, z - c.z);
        this.onMeet(c.x, c.home.y, c.z, true);
      }
    if (HONK_CITY && Math.hypot(HIDEOUTS.bigCat.x - x, HIDEOUTS.bigCat.z - z) < 30) {
      this.awake = 3.5;
      this.tell(true);
    }
  }
  private leap(c: Cat, vx: number, vz: number) {
    Object.assign(c, { state: 'leap', time: 0, vx, vz, vy: 4.6 });
  }
  private tell(awake: boolean) {
    const { x, y, z } = this.giant.position;
    this.onGiant(x, y + 5.5, z, awake);
  }

  update(dt: number, whole: MovingBody) {
    const speed = Math.hypot(whole.vx, whole.vz),
      circles = circlesOf(whole);
    for (const c of this.list) {
      const car = nearestTo(circles, c.x, c.z),
        dx = c.x - car.x,
        dz = c.z - car.z,
        d = Math.hypot(dx, dz);
      c.root.visible = d < 110;
      if (!c.root.visible) {
        if (c.state !== 'rest') Object.assign(c, { ...c.home, state: 'rest', up: 0 });
        continue;
      }
      c.time += dt;
      const level = Math.abs(car.y - c.home.y) < 3;
      if (c.state !== 'leap' && level && speed > 2.5 && this.inTheWay(dx, dz, d, car, speed)) {
        // To the side, because in front of the car it would have to be faster than the car.
        const side = dx * car.vz - dz * car.vx < 0 ? -1 : 1,
          fast = (4.5 + speed * 0.15) / speed;
        this.leap(c, car.vz * side * fast, -car.vx * side * fast);
        this.onMeet(c.x, c.home.y, c.z, true);
      } else if (c.state === 'rest' && level && d < 7 && speed < 0.7 && c.time > 6) {
        c.time = 0;
        c.lazy = false;
        this.onMeet(c.x, c.home.y, c.z, false);
      }
      this.act(c, dt, car);
      // Nobody has ever driven over a cat.
      const ox = c.x - car.x,
        oz = c.z - car.z,
        gap = Math.hypot(ox, oz) || 0.01,
        least = car.r + 0.5;
      if (level && gap < least) {
        c.x = car.x + (ox / gap) * least;
        c.z = car.z + (oz / gap) * least;
        // Pushed away from its place, it has to walk back later.
        if (c.state === 'rest') Object.assign(c, { state: 'huff', time: 0 });
      }
    }
    if (!HONK_CITY) return;
    const { x, z } = HIDEOUTS.bigCat,
      near = Math.hypot(x - whole.x, z - whole.z);
    this.giant.visible = near < 420;
    this.awake = Math.max(0, this.awake - dt);
    this.snore -= dt;
    if (near < 26 && this.snore < 0 && !this.awake) {
      this.snore = 6;
      this.tell(false);
    }
  }
  /** The car will be here in a moment. */
  private inTheWay(dx: number, dz: number, d: number, car: MovingBody, speed: number) {
    if (d < car.r + 1.5) return true;
    const ahead = (dx * car.vx + dz * car.vz) / speed,
      aside = Math.abs(dx * car.vz - dz * car.vx) / speed;
    return ahead > 0 && ahead < car.r + 2.5 + speed * 0.4 && aside < car.r + 1.2;
  }
  private act(c: Cat, dt: number, car: MovingBody) {
    const toCar = Math.atan2(car.x - c.x, car.z - c.z),
      turn = (to: number, fast: number) => {
        c.yaw += wrapAngle(to - c.yaw) * Math.min(1, dt * fast);
      };
    switch (c.state) {
      case 'leap': {
        c.vy -= 15 * dt;
        c.up += c.vy * dt;
        c.x += c.vx * dt;
        c.z += c.vz * dt;
        const wall = this.wall(c.x, c.z, 0.4, c.home.y + 0.5);
        if (wall) {
          c.x += wall.nx * wall.depth;
          c.z += wall.nz * wall.depth;
        }
        if (c.up > 0) break;
        Object.assign(c, { up: 0, state: 'huff', time: 0 });
        break;
      }
      case 'huff':
        turn(toCar + Math.PI, 5);
        // It does not go home before the car has left.
        if (Math.hypot(c.home.x - car.x, c.home.z - car.z) < car.r + 0.9) c.time = Math.min(c.time, 4);
        if (c.time > 5) c.state = Math.hypot(c.home.x - c.x, c.home.z - c.z) > 0.2 ? 'back' : 'rest';
        break;
      case 'back': {
        const dx = c.home.x - c.x,
          dz = c.home.z - c.z,
          d = Math.hypot(dx, dz),
          step = Math.min(d, 1.8 * dt);
        if (d > 0.05) {
          turn(Math.atan2(dx, dz), 8);
          c.x += (dx / d) * step;
          c.z += (dz / d) * step;
          c.up = Math.abs(Math.sin(c.time * 9)) * 0.07;
        } else Object.assign(c, { state: 'rest', up: 0, time: 0 });
        break;
      }
      default:
        turn(c.home.yaw, 3);
    }
  }
  /** Breathing, and which of the two shapes is shown. */
  pose(time: number) {
    for (const c of this.list) {
      if (!c.root.visible) continue;
      const sleeps = c.lazy && c.state === 'rest' && c.time > 4;
      c.sleeps.visible = sleeps;
      c.sits.visible = !sleeps;
      c.root.position.set(c.x, c.home.y + c.up, c.z);
      c.root.rotation.y = c.yaw;
      const breath = 1 + Math.sin(time * 2 + c.home.x) * (sleeps ? 0.03 : 0.012);
      c.root.scale.set(SIZE, SIZE * breath * (1 + clamp(c.vy, 0, 4) * (c.state === 'leap' ? 0.05 : 0)), SIZE);
    }
    this.eyes.open.visible = this.awake > 0;
    this.eyes.shut.visible = !this.awake;
    this.giant.scale.set(13, 13 * (1 + Math.sin(time * 1.3) * 0.025), 13);
  }
}
