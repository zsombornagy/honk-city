import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import { surface } from '../../graphics/textures';
import type { Collider } from '../colliders';
import { metal, plain } from '../materials';
import { CRANE_OUT, CRANE_SLAB, RAILWAY, type Stand, type TrainStation } from '../plan';
import { wallBetween } from './bridges';

const CONCRETE = 0xb9b4a8,
  YELLOW = 0xe9b62c,
  IRON = 0x3a4046,
  STRIPE = 0x2a2c30;
/** The turning head of a crane is so many metres over the rails: higher than every chimney. */
const HEAD = 6.6;
/** Radius of the foot of the mast. */
const FOOT = 0.75;
/** The jib is so long when nothing is pushed out. */
const JIB = 5.2;
/** What does not move of the cranes: a slab beside the rails, and a mast on it. */
export function makeCranes(): THREE.Object3D[] {
  const stone = new Batch(),
    solid = new Batch(),
    steel = new Batch();
  for (const { crane, side } of RAILWAY!.stations) {
    for (const b of [stone, solid, steel]) b.origin(crane.x, crane.y, crane.z, crane.yaw);
    // Seen along the rails the slab is on the other side of the platform: to the left of them where that is on the right.
    const out = (metres: number) => side * (metres - CRANE_OUT);
    stone.box(
      CONCRETE,
      CRANE_SLAB.to - CRANE_SLAB.from,
      1.3,
      CRANE_SLAB.long * 2,
      out((CRANE_SLAB.from + CRANE_SLAB.to) / 2),
      -1.22,
      0,
    );
    for (let i = 0; i < 19; i++)
      solid.box(i % 2 ? YELLOW : STRIPE, 0.18, 0.012, 0.8, out(CRANE_SLAB.from + 0.12), 0.08, (i - 9) * 0.8);
    solid.cylinder(YELLOW, 0.62, FOOT, 0.5, 0, 0.08, 0, 20).cylinder(YELLOW, 0.24, 0.32, HEAD - 0.9, 0, 0.5, 0, 16);
    steel.cylinder(IRON, 0.42, 0.42, 0.3, 0, HEAD - 0.45, 0, 20);
    // Steps up the mast
    for (let i = 0; i < 13; i++) steel.box(IRON, 0.36, 0.04, 0.04, 0, 0.9 + i * 0.4, -0.38);
  }
  return [stone.mesh(surface('paving'))!, solid.mesh(plain)!, steel.mesh(metal)!];
}
/** Nobody drives through a crane, or through what waits beside it. */
export function craneWalls(): Collider[] {
  return RAILWAY!.stations.flatMap(({ stack, drop, crane }) => [
    wallBetween(stack.x, stack.z, drop.x, drop.z, 1.3, crane.y - 1, crane.y + 2),
    { x: crane.x, z: crane.z, hw: FOOT, hd: FOOT, r: FOOT, low: crane.y - 1, high: crane.y + HEAD },
  ]);
}

/** The part of a crane that turns: a jib that gets longer, and a hook on a rope. */
export class CraneArm {
  readonly root = new THREE.Group();
  private readonly tip = new THREE.Group();
  private readonly rope: THREE.Mesh;
  private readonly hook: THREE.Mesh;
  private readonly foot: Stand;

  constructor({ crane }: TrainStation) {
    this.foot = crane;
    const jib = new Batch()
        .box(YELLOW, 0.5, 0.5, JIB + 1.9, 0, 0, JIB / 2 - 0.95)
        .box(STRIPE, 0.9, 0.9, 1, 0, -0.1, -2)
        // The cabin
        .soft(YELLOW, 0.9, 1.1, 1.1, 0.72, -0.5, 0.2, 0.08)
        .box(0x27343c, 0.94, 0.5, 0.8, 0.72, -0.05, 0.4),
      inner = new Batch()
        .box(STRIPE, 0.34, 0.34, JIB + 0.4, 0, 0.08, -JIB / 2)
        .box(YELLOW, 0.42, 0.44, 0.3, 0, 0.03, 0),
      string = new Batch().cylinder(STRIPE, 0.025, 0.025, 1, 0, -1, 0, 6),
      hook = new Batch().soft(YELLOW, 0.3, 0.36, 0.3, 0, 0, 0, 0.06).cylinder(IRON, 0.06, 0.06, 0.16, 0, -0.14, 0, 8);
    this.rope = string.mesh(metal, false)!;
    this.hook = hook.mesh(plain)!;
    this.tip.add(inner.mesh(plain)!, this.rope, this.hook);
    this.root.add(jib.mesh(plain)!, this.tip);
    this.root.position.set(crane.x, crane.y + HEAD, crane.z);
  }
  /** Brings the hook over a place. */
  reach(x: number, y: number, z: number) {
    const { foot, root, tip, rope, hook } = this,
      out = Math.hypot(x - foot.x, z - foot.z),
      down = Math.max(0.3, foot.y + HEAD - y);
    root.rotation.y = Math.atan2(x - foot.x, z - foot.z);
    tip.position.z = out;
    rope.scale.y = down;
    hook.position.y = -down;
  }
}
