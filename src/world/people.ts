import * as THREE from 'three';
import { clamp, damp, lerp, makeRng, type Rng, wrapAngle } from '../core/math';
import { dissolve } from '../graphics/dissolve';
import { Body } from '../graphics/people/body';
import { Dog } from '../graphics/people/dog';
import { personShape } from '../graphics/people/personShape';
import {
  between,
  cheering,
  crouching,
  JOINTS,
  type Joint,
  leaping,
  looking,
  lying,
  type Pose,
  phoning,
  photographing,
  RUNS,
  SEAT,
  scolding,
  sitting,
  standing,
  strideOf,
  talking,
  tumbling,
  walking,
} from '../graphics/people/pose';
import type { Contact, MovingBody } from './motion';
import { type Layout, type Point, type Prop, planCountry } from './plan';
import { blockWalk, COUNTRY_RNG, countryWalks, slabAt, type Walk } from './walks';

/** Between these distances people disappear. */
const SIGHT = [140, 170] as const;
/** Nearer than this people have joints, and so many of them at most. Further away one sees no knee. They keep them for a little longer, or somebody at the edge would change all the time. */
const NEAR = [40, 46] as const,
  BODIES = 24;
/** So many different people there are. */
const FACES = 24;
/** Seconds from one pose into another one. */
const SOFT = 0.28;
/** One of so many has somebody with them, and then each walks so far beside the middle of their way. */
const PAIRS = 4,
  BESIDE = 0.48;
/** One of so many has a dog. It wants to be so far beside them and in front of them, in metres. */
const DOGS = 9,
  LEASH = { side: 0.62, ahead: 0.35 };
/** Seconds between two things to do, and how long one of them takes. */
const WALKS = [9, 26] as const,
  RESTS = [5, 12] as const;
/** Somebody takes a picture of a funny car that is so near, in metres, and then none for so many seconds. */
const FUNNY = 14,
  SNAPS = 45;
/** A shop window is nearer than this. */
const WINDOW = 3.2;
/** People turn their head to a car that is nearer than this. */
const LOOKS = 15;
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
/** Somebody new, with joints. */
export function makePerson(rng: Rng): { body: Body; size: number } {
  const { geometry, size } = personShape(rng);
  return { body: new Body(geometry, material), size };
}

/** So much air is between somebody and a car, from the middle of the body, and so far is a way around one at most. In metres. */
const ELBOW = 0.55,
  FAR_ROUND = 12;
/** Metres. In Honk City everybody always walks: it is not further across. */
const ASLEEP = 800;

/** Height of the middle of a body, around which it turns in the air. */
const MIDDLE = 0.9;
/** What can touch the ground when somebody rolls over it: x to the side, y up, z to the front, and how thick it is there. */
const CORNERS: [x: number, y: number, z: number, thick: number][] = [
  [-0.14, 0.06, 0.05, 0.08],
  [0.14, 0.06, 0.05, 0.08],
  [-0.14, 0.45, 0.3, 0.08],
  [0.14, 0.45, 0.3, 0.08],
  [-0.14, 0.3, -0.25, 0.08],
  [0.14, 0.3, -0.25, 0.08],
  [-0.6, 1.1, 0.2, 0.08],
  [0.6, 1.1, 0.2, 0.08],
  [0, 0.95, 0, 0.17],
  [0, 1.3, 0, 0.15],
  [0, 1.63, 0.02, 0.16],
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
  /** On which side this one goes around a car, and seconds since there was one in the way. */
  side: number;
  free: number;
  /** Which of the faces, and how tall, 1 is a grown-up. */
  face: number;
  size: number;
  /** Who walks with them, and on which side of their way they are, in metres. The one who `leads` says where to. */
  friend?: Walker;
  leads: boolean;
  beside: number;
  dog?: Dog;
  /** A bench, for somebody who sits on it. After a fright it is gone: the car may have taken it along. */
  seat?: Point & { yaw: number };
  /** Seconds in which somebody on a bench still cheers. */
  glad: number;
  /** Seconds since the last picture of a funny car. */
  snapped: number;
  /** What they stop for, how many seconds are left of it, and where they look. And seconds until the next time. */
  rest?: { does: 'talk' | 'look' | 'phone' | 'photo'; left: number; yaw: number };
  next: number;
  /** Only near by: the body with joints, how it is held, how it was held before, and how far it is from there to here, 0 to 1. */
  body?: Body;
  pose?: Pose;
  from?: Pose;
  does?: string;
  mix: number;
  /** Double steps since the beginning, how fast it really goes, and where it was. */
  stride: number;
  speed: number;
  was: Point;
  /** How far the head is turned to something, in radians. */
  look: number;
}

export class People {
  readonly group = new THREE.Group();
  private list: Walker[] = [];
  private readonly faces: THREE.BufferGeometry[];
  private readonly stiff: THREE.BufferGeometry[];
  /** A car that one does not see every day, when it is not too fast for a picture. */
  star?: Point;
  /** Bodies with joints that nobody has at the moment. */
  private readonly free: Body[] = [];
  /** The leashes of all dogs, two points each. */
  private leashes?: THREE.LineSegments;
  onOuch: (x: number, y: number, z: number, hit: boolean) => void = () => {};

  /** `wall` pushes a circle out of a house. */
  constructor(
    layout: Layout,
    count: number,
    private readonly ground: { height(x: number, z: number, y?: number): number },
    private readonly wall: (x: number, z: number, r: number, y: number) => Contact | undefined,
  ) {
    const rng = makeRng(7);
    const faces = (detailed: boolean) => Array.from({ length: FACES }, (_, i) => personShape(makeRng(i + 1), detailed)),
      near = faces(true),
      shapes = faces(false),
      far = dissolve(material.clone(), { within: SIGHT });
    this.faces = near.map((f) => f.geometry);
    this.stiff = shapes.map((f) => f.geometry);
    for (let i = 0; i < BODIES; i++) {
      const body = new Body(this.faces[i % FACES], material);
      body.mesh.visible = false;
      this.group.add(body.mesh);
      this.free.push(body);
    }
    const add = (walk: Walk, s: number, rng: Rng) => {
      const face = this.list.length % FACES,
        mesh = new THREE.Mesh(shapes[face].geometry, far),
        { x, y, z } = walk.at(s);
      mesh.castShadow = mesh.receiveShadow = true;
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
        side: 0,
        free: 9,
        face,
        leads: true,
        beside: 0,
        next: this.between(WALKS),
        size: near[face].size,
        mix: 1,
        stride: rng() * 2,
        speed: 0,
        was: { x, z },
        look: 0,
        snapped: 99,
        glad: 0,
      });
    };
    /** Now and then the last one gets company. */
    const pair = () => {
      const [a, b] = this.list.slice(-2);
      Object.assign(a, { friend: b, beside: BESIDE });
      const { s, dir, pace, walk, x, y, z, floor } = a;
      // They begin where the first one is.
      Object.assign(b, { friend: a, beside: -BESIDE, leads: false, s, dir, pace, walk, x, y, z, floor, was: { x, z } });
    };
    for (let i = 0; i < count; i++) {
      add(blockWalk(layout.blocks[(i * 5 + 3) % layout.blocks.length]), rng() * 220, rng);
      if (i % PAIRS === 1) pair();
    }
    const free = COUNTRY_RNG();
    for (const walk of countryWalks()) add(walk, free() * walk.length, free);
    this.fillBenches([...layout.props, ...planCountry().props], shapes, add);
    const kennel = makeRng(77);
    for (const [i, p] of this.list.entries()) {
      // Whoever has company has enough to look after.
      if (i % DOGS !== 3 || p.friend || p.seat) continue;
      p.dog = new Dog(kennel, material);
      p.dog.group.position.set(p.x, p.floor, p.z);
      this.group.add(p.dog.group);
    }
    this.leashes = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(this.list.filter((p) => p.dog).length * 6), 3),
      ),
      new THREE.LineBasicMaterial({ color: 0x3a2a22 }),
    );
    this.leashes.frustumCulled = false;
    this.group.add(this.leashes);
  }

  /** Every second bench has somebody on it. */
  private fillBenches(
    props: readonly Prop[],
    shapes: readonly { geometry: THREE.BufferGeometry }[],
    add: (walk: Walk, s: number, rng: Rng) => void,
  ) {
    const rng = makeRng(41),
      sits = new Map<number, THREE.BufferGeometry>();
    for (const b of props) {
      if (b.kind !== 'bench' || rng() < 0.5) continue;
      const y = Math.max(this.ground.height(b.x, b.z, b.y), slabAt(b.x, b.z) ?? -Infinity),
        aside = (rng() - 0.5) * 0.9,
        place = (ahead: number) => ({
          x: b.x + Math.cos(b.yaw) * aside + Math.sin(b.yaw) * ahead,
          z: b.z - Math.sin(b.yaw) * aside + Math.cos(b.yaw) * ahead,
        }),
        front = { ...place(0.9), y, yaw: b.yaw };
      add({ length: 1, at: () => front }, 0, rng);
      const p = this.list.at(-1)!,
        seat = { ...place(-0.02), yaw: b.yaw };
      // From afar a shape that sits is enough, and everybody with this face shares it.
      let shape = sits.get(p.face);
      if (!shape) {
        const body = new Body(shapes[p.face].geometry, material);
        body.hold(sitting(0));
        shape = body.frozen(Object.keys(JOINTS) as Joint[]);
        body.dispose();
        sits.set(p.face, shape);
      }
      p.mesh.geometry = shape;
      Object.assign(p, { seat, dir: 1, x: seat.x, z: seat.z, was: { x: seat.x, z: seat.z } });
      p.mesh.rotation.y = seat.yaw;
    }
  }
  /** A car has taken the bench along that stood here. */
  benchGone(x: number, z: number) {
    for (const p of this.list) if (p.seat && Math.hypot(p.seat.x - x, p.seat.z - z) < 1) this.getUp(p);
  }
  /** Up from the bench, and not back onto it. */
  private getUp(p: Walker) {
    if (!p.seat) return;
    p.seat = undefined;
    p.mesh.geometry = this.stiff[p.face];
  }
  /** Where everybody is and which way they look. */
  get walkers() {
    return this.list.map(({ x, y, z, mesh }) => ({ x, y, z, yaw: mesh.rotation.y }));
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
        this.goOn(p);
        p.time = 0;
      }
  }

  private solid: readonly MovingBody[] = [];
  /** `others` are cars of other players near by. `solid` is every car that somebody could walk into, from bumper to bumper. One leaps aside from those of them that move. */
  update(
    dt: number,
    time: number,
    car: MovingBody,
    others: readonly MovingBody[] = [],
    solid: readonly MovingBody[] = [],
  ) {
    this.solid = solid;
    const speed = Math.hypot(car.vx, car.vz);
    for (const p of this.list) {
      const dx = p.x - car.x,
        dz = p.z - car.z,
        d = Math.hypot(dx, dz);
      p.mesh.visible = d < SIGHT[1];
      p.time += dt;
      // Whoever is out of sight in another town may stand still.
      if (d > ASLEEP && p.state === 'walk') {
        this.giveBack(p);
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
          this.fly(p, dt);
          // Upright, leaning into the leap, with long legs in the air
          const lean = Math.sin(Math.min(1, p.time / 0.55) * Math.PI) * 0.5;
          r.set(lean, Math.atan2(p.vx, p.vz), 0, 'YXZ');
          this.squash(p, 1, 1 + lean * 0.25);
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
          this.squash(p, 1 + landing * 0.12, 1 - landing * 0.25);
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
          this.squash(p, 1, 1 + (p.time > 0.7 ? Math.sin(p.time * 26) * 0.2 * Math.max(0, 1.7 - p.time) : 0));
          if (p.time > 1.7) this.goBack(p);
          break;
      }
      if (p.state === 'tumble' || p.state === 'flat') {
        // Around the middle and not around the feet: head down they would be in the ground otherwise.
        UP.set(0, MIDDLE * p.size, 0).applyEuler(r);
        m.position.set(p.x - UP.x, p.y + MIDDLE * p.size - UP.y, p.z - UP.z);
      } else m.position.set(p.x, p.y, p.z);
      this.live(p, d, dx, dz, dt, time);
      if (p.dog) this.walkDog(p, p.dog, dt, time);
    }
    this.leash();
  }
  /** The dog runs to its place beside its owner, and around a car as everybody does. It is only there where one sees its legs. */
  private walkDog(p: Walker, dog: Dog, dt: number, time: number) {
    const { group } = dog,
      at = group.position,
      yaw = p.mesh.rotation.y,
      // Somebody who rolls over the ground has let go.
      holds = p.state === 'walk' || p.state === 'stare' || p.state === 'cheer';
    group.visible = !!p.body;
    if (!p.body) {
      at.set(p.x + Math.cos(yaw) * LEASH.side, p.floor, p.z - Math.sin(yaw) * LEASH.side);
      return;
    }
    const to = {
        x: p.x + Math.cos(yaw) * LEASH.side + Math.sin(yaw) * LEASH.ahead,
        z: p.z - Math.sin(yaw) * LEASH.side + Math.cos(yaw) * LEASH.ahead,
      },
      dx = to.x - at.x,
      dz = to.z - at.z,
      d = Math.hypot(dx, dz),
      was = { x: at.x, z: at.z };
    if (holds && d > 0.06) {
      const step = Math.min(d, Math.min(4.5, 0.4 + d * 4) * dt);
      at.x += (dx / d) * step;
      at.z += (dz / d) * step;
    }
    // Not through a car, and not through its owner
    const car = this.carAt(at.x, at.z, p.floor);
    if (car) {
      at.x += car.nx * car.depth;
      at.z += car.nz * car.depth;
    }
    const ox = at.x - p.x,
      oz = at.z - p.z,
      away = Math.hypot(ox, oz) || 0.01,
      right = Math.max(away, 0.4);
    at.x = p.x + (ox / away) * right;
    at.z = p.z + (oz / away) * right;
    at.y = damp(at.y, p.floor, 14, dt);
    const gone = Math.hypot(at.x - was.x, at.z - was.z),
      goes = gone > 0.25 * dt;
    // It looks where it runs, and at its owner when there is nothing to do.
    const look = goes ? Math.atan2(at.x - was.x, at.z - was.z) : Math.atan2(p.x - at.x, p.z - at.z) + 0.6;
    group.rotation.y += wrapAngle(look - group.rotation.y) * Math.min(1, dt * (goes ? 9 : 2));
    dog.move(goes ? gone : 0, dt, time + p.phase, !goes || p.state === 'cheer');
  }
  /** From every hand to every collar. */
  private leash() {
    const { leashes } = this;
    if (!leashes) return;
    const line = leashes.geometry.attributes.position as THREE.BufferAttribute;
    let n = 0;
    for (const p of this.list) {
      if (!p.dog) continue;
      if (p.body && p.state === 'walk') {
        const hand = p.body.hand(UP);
        line.setXYZ(n, hand.x, hand.y, hand.z);
        const neck = p.dog.collar(UP);
        line.setXYZ(n + 1, neck.x, neck.y, neck.z);
      } else for (const k of [n, n + 1]) line.setXYZ(k, 0, -99, 0);
      n += 2;
    }
    line.needsUpdate = true;
  }
  /** Chance of their own, so that a test sees the same people every time. */
  private readonly dice = makeRng(31);
  private between([from, to]: readonly [number, number]) {
    return lerp(from, to, this.dice());
  }
  private squash(p: Walker, wide: number, high: number) {
    p.mesh.scale.set(wide * p.size, high * p.size, wide * p.size);
  }

  /** Whoever is near by gets a body with joints, and moves it. The others only have their stiff one. */
  private live(p: Walker, d: number, dx: number, dz: number, dt: number, time: number) {
    const near = d < (p.body ? NEAR[1] : NEAR[0]),
      gone = Math.hypot(p.x - p.was.x, p.z - p.was.z);
    p.was = { x: p.x, z: p.z };
    if (near && !p.body) {
      p.body = this.free.pop();
      if (p.body) p.body.mesh.geometry = this.faces[p.face];
      p.does = undefined;
    } else if (!near) this.giveBack(p);
    if (!p.body) return;
    p.mesh.visible = false;
    const { mesh } = p.body,
      yaw = p.mesh.rotation.y,
      flat = p.state === 'tumble' || p.state === 'flat';
    mesh.visible = true;
    // With joints nobody has to hop and sway to look alive.
    mesh.position.copy(p.mesh.position);
    if ((p.state === 'walk' && !p.seat) || p.state === 'stare') mesh.position.y = p.floor;
    if (flat) mesh.rotation.copy(p.mesh.rotation);
    else mesh.rotation.set(0, yaw, 0);
    mesh.scale.setScalar(p.size);

    // Measured where the body really goes, also around a car. Whoever is small makes more steps.
    if (dt > 0) p.speed = damp(p.speed, Math.min(5, gone / dt), 10, dt);
    const pace = p.speed / p.size;
    p.stride += gone / p.size / strideOf(pace);
    const own = time + p.phase,
      [does, pose] = this.act(p, own, pace);
    if (does !== p.does) {
      // Nobody has seen how somebody stood who has just come near.
      p.from = p.does === undefined ? undefined : p.pose;
      p.mix = p.from ? 0 : 1;
      p.does = does;
    }
    p.mix = Math.min(1, p.mix + dt / SOFT);
    p.pose = p.from && p.mix < 1 ? between(p.from, pose, p.mix * p.mix * (3 - 2 * p.mix)) : pose;
    const turn = wrapAngle(Math.atan2(-dx, -dz) - yaw),
      sees = (does === 'walk' || does === 'stand') && d < LOOKS && Math.abs(turn) < 1.9;
    p.look = damp(p.look, sees ? clamp(turn, -1.1, 1.1) : 0, 5, dt);
    p.body.phone.visible = does === 'phone' || does === 'photo';
    const [nod, tilt, side] = p.pose.head;
    p.body.hold({ ...p.pose, head: [nod, tilt, side * (sees ? 0.3 : 1) + p.look] });
    // Whoever rolls over the ground has hands and feet everywhere.
    if (flat) mesh.position.y += Math.max(0, p.floor - p.body.lowest);
  }
  /** From now on the stiff one is enough. Somebody else may need the body. */
  private giveBack(p: Walker) {
    if (!p.body) return;
    p.body.mesh.visible = false;
    this.free.push(p.body);
    p.body = undefined;
  }
  /** What somebody does at the moment, and how that looks. */
  private act(p: Walker, own: number, pace: number): [does: string, Pose] {
    switch (p.state) {
      case 'cheer':
        return ['cheer', cheering(own, clamp((p.y - p.floor) * 2, 0, 1))];
      case 'jump':
        return ['jump', leaping()];
      case 'stare':
        return ['scold', scolding(own)];
      case 'tumble':
        return ['tumble', tumbling(p.time)];
      case 'flat':
        return p.time < 0.7 ? ['lie', lying()] : ['rise', crouching()];
    }
    if (p.seat) return p.glad ? ['sitcheer', { ...sitting(own), arms: cheering(own, 0).arms }] : ['sit', sitting(own)];
    if (p.rest) {
      const { does } = p.rest;
      return [does, { talk: talking, look: looking, phone: phoning, photo: photographing }[does](own)];
    }
    if (pace < 0.15) return ['stand', standing(own)];
    return [pace < RUNS ? 'walk' : 'run', walking(p.stride, pace)];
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
    this.goOn(p);
    this.getUp(p);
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
    for (const [x, y, z, thick] of CORNERS)
      need = Math.max(need, thick - UP.set(x, y - MIDDLE, z).applyEuler(p.mesh.rotation).y);
    return p.floor + (need - MIDDLE) * p.size;
  }
  /** To the nearest point of the pavement, on foot. */
  private goBack(p: Walker) {
    p.state = 'walk';
    this.squash(p, 1, 1);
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
  /** The car that is less than an arm's length from this place, and the way out of there. */
  private carAt(x: number, z: number, floor: number): Contact | undefined {
    let nearest: Contact | undefined;
    for (const o of this.solid) {
      if (Math.abs(o.x - x) > 9 || Math.abs(o.z - z) > 9 || Math.abs(o.y - floor) > 2) continue;
      // From the nearest place on the line between its two ends
      const { x: lx, z: lz } = o.long ?? { x: 0, z: 0 },
        k = clamp(((x - o.x) * lx + (z - o.z) * lz) / (lx * lx + lz * lz || 1), -1, 1),
        dx = x - o.x - lx * k,
        dz = z - o.z - lz * k,
        d = Math.hypot(dx, dz) || 0.01,
        depth = o.r + ELBOW - d;
      if (depth > (nearest?.depth ?? 0)) nearest = { nx: dx / d, nz: dz / d, depth };
    }
    return nearest;
  }
  /** One step towards a place, and around a car that stands in the way: always on around it on the same side, or somebody would turn back at every corner. */
  private stepTo(p: Walker, x: number, z: number, speed: number, dt: number) {
    const dx = x - p.x,
      dz = z - p.z,
      d = Math.hypot(dx, dz) || 1e-6,
      step = Math.min(d, speed * dt);
    let to = { x: dx / d, z: dz / d };
    const car = this.carAt(p.x + to.x * step, p.z + to.z * step, p.floor);
    p.free = car ? 0 : p.free + dt;
    if (p.free > 1) p.side = 0;
    if (car) {
      const { nx, nz } = car,
        along = to.x * -nz + to.z * nx;
      if (!p.side) p.side = along < 0 ? -1 : 1;
      if (to.x * nx + to.z * nz < 0) to = { x: -nz * p.side, z: nx * p.side };
    }
    p.x += to.x * step;
    p.z += to.z * step;
    if (car) {
      const wall = this.wall(p.x, p.z, 0.35, p.floor + 0.6);
      if (wall) {
        // No way through between the car and the house
        p.x += wall.nx * wall.depth;
        p.z += wall.nz * wall.depth;
        p.side = -p.side;
      }
      const deep = this.carAt(p.x, p.z, p.floor);
      if (deep) {
        p.x += deep.nx * deep.depth;
        p.z += deep.nz * deep.depth;
      }
    }
    return Math.atan2(to.x, to.z);
  }
  /** The place on the way, for somebody who has company a little beside it. */
  private way(p: Walker) {
    const at = p.walk.at(p.s);
    if (!p.beside) return at;
    return { ...at, x: at.x + Math.cos(at.yaw) * p.beside, z: at.z - Math.sin(at.yaw) * p.beside };
  }
  /** No more rest, whatever it was, and the next one later. Nobody goes on talking alone. */
  private goOn(p: Walker) {
    for (const q of [p, p.friend])
      if (q?.rest) {
        q.rest = undefined;
        q.next = this.between(WALKS);
      }
  }
  /** Now and then somebody stops. Whoever has company talks, whoever stands at a shop looks into its window, and the others have a phone. */
  private stop(p: Walker, dt: number): boolean {
    const { rest, friend } = p,
      { star } = this;
    p.snapped += dt;
    const both = friend ? [p, friend] : [p],
      // Not in the middle of the road, after a leap
      ready = () =>
        both.every((q) => {
          const at = this.way(q);
          return q.state === 'walk' && Math.hypot(at.x - q.x, at.z - q.z) < 0.5;
        });
    if (
      star &&
      p.body &&
      p.leads &&
      p.snapped > SNAPS &&
      p.free >= 1 &&
      Math.hypot(star.x - p.x, star.z - p.z) < FUNNY &&
      ready()
    ) {
      const left = 3 + this.dice() * 4;
      // Two who are together do that together.
      for (const q of both)
        Object.assign(q, { snapped: this.dice() * 9, rest: { does: 'photo', left, yaw: q.mesh.rotation.y } });
      return true;
    }
    if (rest) {
      rest.left -= dt;
      if (rest.does === 'photo' && star) rest.yaw = Math.atan2(star.x - p.x, star.z - p.z);
      else if (friend) rest.yaw = Math.atan2(friend.x - p.x, friend.z - p.z);
      if (rest.left <= 0) this.goOn(p);
      return true;
    }
    p.next -= dt;
    // Nobody sees what people do far away, and two stop together.
    if (p.next > 0 || !p.body || !p.leads || p.free < 1) return false;
    if (!ready()) return false;
    const left = this.between(RESTS);
    if (friend) {
      if (friend.state !== 'walk' || Math.hypot(friend.x - p.x, friend.z - p.z) > 2) return false;
      for (const q of [p, friend]) q.rest = { does: 'talk', left, yaw: q.mesh.rotation.y };
      return true;
    }
    const { yaw } = p.walk.at(p.s),
      // Is there a wall on one of the two sides?
      side = [Math.PI / 2, -Math.PI / 2].find((s) =>
        this.wall(p.x + Math.sin(yaw + s) * WINDOW, p.z + Math.cos(yaw + s) * WINDOW, 0.4, p.floor + 1),
      );
    p.rest =
      side !== undefined && this.dice() < 0.6
        ? { does: 'look', left, yaw: yaw + side }
        : { does: 'phone', left, yaw: p.mesh.rotation.y };
    return true;
  }
  private walk(p: Walker, dt: number, time: number) {
    const m = p.mesh,
      r = m.rotation;
    if (p.seat) {
      if (this.solid.length && this.carAt(p.seat.x, p.seat.z, p.floor)) this.getUp(p);
      else {
        p.x = damp(p.x, p.seat.x, 8, dt);
        p.z = damp(p.z, p.seat.z, 8, dt);
        // Whoever is small lets their feet hang.
        p.y = p.floor + SEAT * (1 - p.size);
        p.glad = Math.max(0, p.glad - dt);
        r.set(0, r.y + wrapAngle(p.seat.yaw - r.y) * Math.min(1, dt * 5), 0, 'XYZ');
        this.squash(p, 1, 1);
        return;
      }
    }
    if (this.stop(p, dt)) {
      // A car that rolls against somebody still moves them.
      const car = this.carAt(p.x, p.z, p.floor);
      if (car) this.stepTo(p, p.x + car.nx, p.z + car.nz, 1.5, dt);
      r.set(0, r.y + wrapAngle((p.rest?.yaw ?? r.y) - r.y) * Math.min(1, dt * 5), 0, 'XYZ');
      p.y = p.floor;
      this.squash(p, 1, 1);
      return;
    }
    if (p.friend && !p.leads && p.friend.state === 'walk') Object.assign(p, { s: p.friend.s, dir: p.friend.dir });
    let at = this.way(p),
      yaw = at.yaw + (p.dir < 0 ? Math.PI : 0),
      hurry = 1;
    const d = Math.hypot(at.x - p.x, at.z - p.z),
      taken = this.solid.length > 0 && !!this.carAt(at.x, at.z, at.y);
    // Nobody can stand where a car is, so the place to walk to is behind it.
    if (d <= 0.5 || (taken && d < FAR_ROUND)) {
      p.s += p.dir * p.pace * (taken ? 2 : 1) * dt;
      at = this.way(p);
    }
    if (d > 0.5 || p.free < 1) {
      yaw = this.stepTo(p, at.x, at.z, d > 0.5 ? 2.6 : p.pace, dt);
      hurry = d > 0.5 ? 1.6 : 1;
      p.floor = damp(p.floor, d > 1.2 ? this.floorAt(p) : at.y, 14, dt);
    } else {
      const x = damp(p.x, at.x, 8, dt),
        z = damp(p.z, at.z, 8, dt);
      if (this.solid.length && this.carAt(x, z, p.floor)) p.free = 0;
      else {
        p.x = x;
        p.z = z;
      }
      p.floor = damp(p.floor, at.y, 14, dt);
    }
    const w = time * p.pace * 6 * hurry + p.phase;
    r.set(0.06 + Math.sin(w * 2) * 0.05, r.y + wrapAngle(yaw - r.y) * Math.min(1, dt * 6), Math.sin(w) * 0.17, 'XYZ');
    p.y = p.floor + Math.abs(Math.sin(w)) * 0.09;
    this.squash(p, 1, 1 + Math.sin(w * 2) * 0.02);
  }
}
const UP = new THREE.Vector3();
