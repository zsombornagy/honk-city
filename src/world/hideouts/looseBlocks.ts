import * as THREE from 'three';
import { clamp } from '../../core/math';
import { circlesOf, type MovingBody } from '../motion';
import { land } from '../plan';

/** One block of something that was built. `y` is its lower side. */
export interface Block {
  /** Which of the shapes it has. */
  shape: string;
  color: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** A block beside it that holds it, where nothing is below: leaves hold on to the tree. */
  heldBy?: Block;
}
export interface BlockShape {
  geometry: THREE.BufferGeometry;
  /** Around the middle of the geometry. */
  size: { w: number; h: number; d: number };
}
interface Item {
  block: Block;
  shape: BlockShape;
  mesh: THREE.InstancedMesh;
  index: number;
  /** Those that lie on this one or hold on to it, and fall when it goes. */
  above: Item[];
  state: 'built' | 'flying' | 'lying';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  q: THREE.Quaternion;
  axis: THREE.Vector3;
  spin: number;
  time: number;
}

/** Nobody looks from this far away, so everything can be built up again. */
const AWAY = 80;
/** Part of its speed that a car loses for each block. */
const SLOWS = 0.02;
/**
 * A car is so much heavier than a block that the block leaves faster than the car comes, as a ball leaves a racket. Slower than the car, it would
 * be driven through while it still flies, and look as if nobody had touched it.
 */
const FASTER = { least: 1.05, more: 0.4 };
/** Metres a second upwards for each metre a second of the car, and at most. */
const UP_AGAIN = { least: 0.12, more: 0.34, most: 12 };

/** Walls and hills out of blocks. A car drives through them, and what lay on top comes down. */
export class LooseBlocks {
  readonly group = new THREE.Group();
  private readonly items: Item[] = [];
  private messy = false;
  /** Called for each block that a car hits. */
  onHit: (block: Block, speed: number) => void = () => {};
  /** Called for each block that leaves its place, also when it only falls. */
  onLoose: (block: Block) => void = () => {};

  constructor(
    blocks: Block[],
    private readonly shapes: Record<string, BlockShape>,
    material: THREE.Material,
    private readonly middle: { x: number; z: number },
  ) {
    const color = new THREE.Color();
    for (const [name, shape] of Object.entries(shapes)) {
      const mine = blocks.filter((b) => b.shape === name);
      if (!mine.length) continue;
      const mesh = new THREE.InstancedMesh(shape.geometry, material, mine.length);
      mesh.castShadow = mesh.receiveShadow = true;
      // Blocks fly out of the box that Three.js would work out once.
      mesh.frustumCulled = false;
      this.group.add(mesh);
      for (const [index, block] of mine.entries()) {
        const item: Item = {
          block,
          shape,
          mesh,
          index,
          above: [],
          state: 'built',
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          q: new THREE.Quaternion(),
          axis: new THREE.Vector3(1, 0, 0),
          spin: 0,
          time: 0,
        };
        mesh.setColorAt(index, color.set(block.color));
        this.putBack(item);
        this.items.push(item);
      }
    }
    for (const low of this.items) low.above = this.items.filter((high) => this.liesOn(high.block, low.block));
  }
  private liesOn(high: Block, low: Block) {
    if (high.heldBy === low) return true;
    const a = this.shapes[high.shape].size,
      b = this.shapes[low.shape].size;
    if (Math.abs(high.y - low.y - b.h) > 0.06) return false;
    // Seen from the lower one. Good enough for blocks that lie in the same direction or across.
    const dx = high.x - low.x,
      dz = high.z - low.z,
      c = Math.cos(low.yaw),
      s = Math.sin(low.yaw),
      across = Math.abs(Math.sin(high.yaw - low.yaw)) > 0.7,
      [w, d] = across ? [a.d, a.w] : [a.w, a.d];
    return Math.abs(dx * c - dz * s) < (w + b.w) / 2 - 0.05 && Math.abs(dx * s + dz * c) < (d + b.d) / 2 - 0.05;
  }

  /** How many are not where they belong. For the tests. */
  get fallen() {
    return this.items.filter((i) => i.state !== 'built').length;
  }
  get count() {
    return this.items.length;
  }
  /** Those that are up in the air with nothing that holds them. For the tests. */
  get hanging() {
    return this.items.filter(
      (i) =>
        i.state === 'built' &&
        i.block.y > land.drawn(i.x, i.z) + 0.6 &&
        !this.items.some((o) => o.state === 'built' && o.above.includes(i)),
    ).length;
  }
  /** How far the loose ones are from their places on average, and how high the highest is over the ground, in metres. For the tests. */
  get thrown() {
    const loose = this.items.filter((i) => i.state !== 'built');
    return {
      far: loose.reduce((sum, i) => sum + Math.hypot(i.x - i.block.x, i.z - i.block.z), 0) / (loose.length || 1),
      high: Math.max(0, ...loose.map((i) => i.y - this.floor(i))),
    };
  }
  get blocks() {
    return this.items.map((i) => i.block);
  }
  /** How many are in the middle of the car now, although they fly. For the tests. */
  inside(car: MovingBody) {
    return this.items.filter(
      (i) => i.state === 'flying' && Math.hypot(i.x - car.x, i.z - car.z) < 0.8 && i.y < car.y + 1.2,
    ).length;
  }
  /** The deepest that a block is in the ground. For the tests. */
  get deepest() {
    return Math.max(...this.items.filter((i) => i.state === 'lying').map((i) => this.floor(i) - i.y), 0);
  }

  private floor(i: Item) {
    return land.drawn(i.x, i.z) + i.shape.size.h / 2;
  }
  private putBack(i: Item) {
    const { x, y, z, yaw } = i.block;
    Object.assign(i, { x, y: y + i.shape.size.h / 2, z, vx: 0, vy: 0, vz: 0, spin: 0, time: 0, state: 'built' });
    i.q.setFromAxisAngle(UP, yaw);
    this.write(i);
  }
  private write(i: Item) {
    i.mesh.setMatrixAt(i.index, M.compose(P.set(i.x, i.y, i.z), i.q, ONE));
    i.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Returns how much of its speed the car keeps. */
  update(dt: number, car: MovingBody): number {
    const far = Math.hypot(car.x - this.middle.x, car.z - this.middle.z);
    if (far > AWAY) {
      if (this.messy) for (const i of this.items) if (i.state !== 'built') this.putBack(i);
      this.messy = false;
      return 1;
    }
    let keep = 1;
    const speed = Math.hypot(car.vx, car.vz),
      circles = circlesOf(car);
    for (const i of this.items) {
      const hit = i.state !== 'flying' && speed > 1 && circles.find((c) => this.touches(i, c));
      if (hit) {
        keep *= 1 - SLOWS;
        const dx = i.x - hit.x,
          dz = i.z - hit.z,
          d = Math.hypot(dx, dz) || 0.1;
        if (i.state === 'built') this.onHit(i.block, speed);
        const push = FASTER.least + Math.random() * FASTER.more,
          // Apart to the sides, those at the edge more
          aside = 1 + speed * 0.22;
        this.fly(
          i,
          car.vx * push + (dx / d) * aside,
          Math.min(UP_AGAIN.most, 1 + speed * (UP_AGAIN.least + Math.random() * UP_AGAIN.more)),
          car.vz * push + (dz / d) * aside,
        );
      }
      if (i.state === 'flying') this.move(i, dt);
      else if (i.state === 'lying' && i.time < 0.6) this.settle(i, dt);
    }
    return keep;
  }
  private touches(i: Item, car: MovingBody) {
    const { w, h, d } = i.shape.size;
    if (i.y - h / 2 > car.y + 1.7 || i.y + h / 2 < car.y + 0.05) return false;
    const dx = car.x - i.x,
      dz = car.z - i.z,
      reach = car.r + Math.max(w, d);
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) return false;
    const c = Math.cos(i.block.yaw),
      s = Math.sin(i.block.yaw),
      a = dx * c - dz * s,
      b = dx * s + dz * c;
    return Math.hypot(a - clamp(a, -w / 2, w / 2), b - clamp(b, -d / 2, d / 2)) < car.r;
  }
  private fly(i: Item, vx: number, vy: number, vz: number) {
    const falls = i.state === 'built',
      speed = Math.hypot(vx, vz);
    Object.assign(i, {
      vx,
      vy,
      vz,
      state: 'flying',
      time: 0,
      spin: Math.min(14, 1 + speed * (0.3 + Math.random() * 0.5)),
    });
    i.axis.set(vz, (Math.random() - 0.5) * 4, -vx).normalize();
    this.messy = true;
    if (falls) this.onLoose(i.block);
    // Nothing holds the ones on top any more.
    if (falls)
      for (const o of i.above)
        if (o.state === 'built')
          this.fly(o, vx * 0.5 + jitter(speed), vy * (0.2 + Math.random() * 0.5), vz * 0.5 + jitter(speed));
  }
  private move(i: Item, dt: number) {
    i.time += dt;
    i.vy -= 16 * dt;
    i.x += i.vx * dt;
    i.y += i.vy * dt;
    i.z += i.vz * dt;
    i.q.premultiply(Q.setFromAxisAngle(i.axis, i.spin * dt));
    const floor = this.floor(i);
    if (i.y < floor) {
      i.y = floor;
      i.vy = i.vy < -2 ? -i.vy * 0.35 : 0;
      const f = Math.exp(-5 * dt) * (i.vy ? 0.7 : 1);
      i.vx *= f;
      i.vz *= f;
      i.spin *= f;
      if (!i.vy && Math.hypot(i.vx, i.vz) < 0.5) {
        i.state = 'lying';
        i.time = 0;
      }
    }
    this.write(i);
  }
  /** Turns onto the side that is lowest already, so that it does not stand on a corner. */
  private settle(i: Item, dt: number) {
    i.time += dt;
    P.set(0, 1, 0).applyQuaternion(i.q);
    Q.setFromUnitVectors(P, UP.clone().multiplyScalar(P.y < 0 ? -1 : 1)).multiply(i.q);
    i.q.slerp(Q, 1 - Math.exp(-14 * dt));
    i.y = this.floor(i);
    this.write(i);
  }
}
/** Not all the same way. */
const jitter = (speed: number) => (Math.random() - 0.5) * (1 + speed * 0.3);
const M = new THREE.Matrix4(),
  P = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  ONE = new THREE.Vector3(1, 1, 1),
  UP = new THREE.Vector3(0, 1, 0);
