import * as THREE from 'three';
import type { Colliders } from './colliders';
import type { Point } from './plan';

/** How a thing looks that can come loose. */
export interface Look {
  parts: { shape: THREE.BufferGeometry; material: THREE.Material; tint?: number }[];
  /** Its foot. */
  x: number;
  y: number;
  z: number;
  turn: THREE.Quaternion;
  size: THREE.Vector3;
  /** Metres from its foot to its middle: it turns around that in the air. */
  middle: number;
  /** It falls over and stays where its foot is, like a tree. Everything else flies. */
  falls?: boolean;
}
/** Whoever draws such things: the forest, the guard rails, the trees of the city. */
export interface Owner {
  /** Undefined when the thing belongs to somebody else. */
  look(thing: object): Look | undefined;
  /** Takes it out of the picture, or puts it back. */
  show(thing: object, on: boolean): void;
}
/** What flies against it. */
interface Bumper extends Point {
  vx: number;
  vz: number;
}
interface Flying {
  look: Look;
  at: THREE.Vector3;
  speed: THREE.Vector3;
  turn: THREE.Quaternion;
  axis: THREE.Vector3;
  spin: number;
  time: number;
  /** Seconds until it is gone. */
  stays: number;
  /** Of a tree: how far it has tilted, in radians, and how far it can until it lies on the ground. */
  tilt?: { angle: number; most: number; upright: THREE.Quaternion };
}

/** Seconds that a thing flies, and at the end of them it gets smaller until it is gone. */
const FLIES = 2.4,
  SHRINKS = 0.5,
  /** So long a tree is there, most of the time lying on the ground. */
  LIES = 7;
/** How a tree falls: radians a second at the beginning, more for a faster car, and how much faster it gets on the way. */
const TIPS = { least: 0.7, more: 0.05, most: 2.4 },
  HEAVY = 5;
/** Branches keep the trunk so far off the ground, in radians. */
const BRANCHES = 0.12;
/** It grows again after so many seconds, and only when the player is so many metres away. */
const RETURNS = { after: 40, away: 220 };
/** So many fly at the same time. In a thick forest the oldest one disappears earlier. */
const MOST = 32;
const GRAVITY = 16;

/**
 * Trees, stones, cacti and guard rails do not stop a car: trees fall over, the others fly away. They disappear, and are back when nobody is looking.
 * Being stopped by a fence halfway up a mountain is no fun.
 */
export class LooseThings {
  readonly group = new THREE.Group();
  private flying: Flying[] = [];
  private away: { thing: object; owner: Owner; x: number; z: number; time: number }[] = [];
  private readonly pools = new Map<THREE.BufferGeometry, THREE.InstancedMesh>();

  constructor(
    private readonly obstacles: Colliders,
    private readonly owners: readonly Owner[],
    private readonly ground: { height(x: number, z: number, y?: number): number },
  ) {}

  /** `by` is the car. Returns what was hit, or undefined when it is gone already. */
  knock(thing: object, by: Bumper): Look | undefined {
    if (this.obstacles.gone.has(thing)) return undefined;
    for (const owner of this.owners) {
      const look = owner.look(thing);
      if (!look) continue;
      this.obstacles.gone.add(thing);
      owner.show(thing, false);
      this.away.push({ thing, owner, x: look.x, z: look.z, time: 0 });
      this.throw(look, by);
      return look;
    }
    return undefined;
  }
  private throw(look: Look, by: Bumper) {
    const v = Math.hypot(by.vx, by.vz),
      // The direction of the car, and the side of its way on which the thing stands.
      ax = v > 0.1 ? by.vx / v : 0,
      az = v > 0.1 ? by.vz / v : 1,
      side = Math.sign((look.x - by.x) * az - (look.z - by.z) * ax) || 1;
    if (this.flying.length >= MOST) this.flying.shift();
    if (look.falls) {
      this.flying.push(this.topple(look, ax + az * side * 0.7, az - ax * side * 0.7, v));
      return;
    }
    // Faster than the car and to the side, or it would come down on the roof.
    const ahead = v * 1.2 + 4,
      aside = (v * 0.35 + 5) * side,
      speed = new THREE.Vector3(ax * ahead + az * aside, Math.min(13, 7 + v * 0.25), az * ahead - ax * aside);
    this.flying.push({
      look,
      stays: FLIES,
      at: new THREE.Vector3(look.x, look.y + look.middle, look.z),
      speed,
      turn: look.turn.clone(),
      axis: new THREE.Vector3(speed.z, (Math.random() - 0.5) * v, -speed.x).normalize(),
      spin: Math.min(9, 2 + v * 0.25),
      time: 0,
    });
  }

  /** Begins to fall in this direction. */
  private topple(look: Look, dx: number, dz: number, v: number): Flying {
    const long = Math.hypot(dx, dz),
      [ux, uz] = [dx / long, dz / long],
      reach = look.middle * 1.6,
      // Uphill it lies sooner than downhill.
      slope = Math.atan2(this.ground.height(look.x + ux * reach, look.z + uz * reach, look.y + reach) - look.y, reach);
    return {
      look,
      stays: LIES,
      at: new THREE.Vector3(look.x, look.y + look.middle, look.z),
      speed: new THREE.Vector3(),
      turn: look.turn.clone(),
      axis: new THREE.Vector3(uz, 0, -ux),
      spin: Math.min(TIPS.most, TIPS.least + v * TIPS.more),
      time: 0,
      tilt: { angle: 0, most: Math.PI / 2 - BRANCHES - Math.max(-0.5, Math.min(1, slope)), upright: look.turn.clone() },
    };
  }

  update(dt: number, player: Point) {
    for (const a of this.away) a.time += dt;
    this.away = this.away.filter((a) => {
      if (a.time < RETURNS.after || Math.hypot(a.x - player.x, a.z - player.z) < RETURNS.away) return true;
      this.obstacles.gone.delete(a.thing);
      a.owner.show(a.thing, true);
      return false;
    });
    for (const f of this.flying) this.fly(f, dt);
    this.flying = this.flying.filter((f) => f.time < f.stays);
    this.draw();
  }
  private fly(f: Flying, dt: number) {
    f.time += dt;
    if (f.tilt) {
      const { look, tilt } = f;
      f.spin += Math.sin(tilt.angle) * HEAVY * dt;
      tilt.angle += f.spin * dt;
      if (tilt.angle > tilt.most) {
        tilt.angle = tilt.most;
        // The branches give a little.
        f.spin = f.spin > 0.5 ? f.spin * -0.22 : 0;
      }
      f.turn.setFromAxisAngle(f.axis, tilt.angle).multiply(tilt.upright);
      // Its foot stays where it was.
      f.at.copy(P.set(0, look.middle, 0).applyQuaternion(f.turn));
      f.at.set(f.at.x + look.x, f.at.y + look.y, f.at.z + look.z);
      return;
    }
    f.speed.y -= GRAVITY * dt;
    f.at.addScaledVector(f.speed, dt);
    f.turn.premultiply(Q.setFromAxisAngle(f.axis, f.spin * dt));
    const floor = this.ground.height(f.at.x, f.at.z, f.at.y) + 0.4;
    if (f.at.y > floor) return;
    f.at.y = floor;
    f.speed.y = Math.abs(f.speed.y) * 0.45;
    f.speed.x *= 0.7;
    f.speed.z *= 0.7;
    f.spin *= 0.7;
  }
  private draw() {
    for (const mesh of this.pools.values()) mesh.count = 0;
    for (const { look, at, turn, time, stays } of this.flying) {
      const left = Math.min(1, (stays - time) / SHRINKS);
      S.copy(look.size).multiplyScalar(left);
      P.set(0, -look.middle * left, 0)
        .applyQuaternion(turn)
        .add(at);
      M.compose(P, turn, S);
      for (const { shape, material, tint } of look.parts) {
        const mesh = this.pool(shape, material);
        if (tint !== undefined) mesh.setColorAt(mesh.count, C.set(tint));
        mesh.setMatrixAt(mesh.count++, M);
      }
    }
    for (const mesh of this.pools.values()) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  /** Copies like in the forest itself, so the graphics card knows how to draw them already and nothing stutters. */
  private pool(shape: THREE.BufferGeometry, material: THREE.Material) {
    let mesh = this.pools.get(shape);
    if (!mesh) {
      mesh = new THREE.InstancedMesh(shape, material, MOST);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.pools.set(shape, mesh);
      this.group.add(mesh);
    }
    return mesh;
  }
}
const M = new THREE.Matrix4(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  C = new THREE.Color();
