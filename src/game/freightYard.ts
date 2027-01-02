import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from '../core/math';
import { type Freight, GOODS, goalOf, placeOf } from '../rules/freight';
import { freightMesh, HOOK_OVER, slingShape } from '../vehicles/freightMesh';
import { detail } from '../vehicles/materials';
import type { Train } from '../vehicles/train';
import { CraneArm } from '../world/island/cranes';
import { RAILWAY, type Stand } from '../world/plan';

const { smoothstep } = THREE.MathUtils;
/** Seconds that a crane needs for one load, and how much faster it gets when the train does not wait for it. */
const TAKES = 3.2,
  HURRY = 5;
/** So many metres a load is lifted over the higher one of its two places. */
const LIFT = 1.5;
/** The train has left a station when it is so many metres away. Then somebody has carried away what was unloaded. */
const GONE = 130;
/** From further away nobody sees the goods. */
const SEEN = 420;

interface Place extends Stand {
  pitch?: number;
}
interface Item {
  mesh: THREE.Mesh;
  /** It waits at its own station, rides on the train, or lies where somebody wanted it. */
  at: 'stack' | 'waggon' | 'drop';
  /** On the hook of a crane: where it came from, and how far it is, 0 to 1. */
  move?: { crane: number; from: Place; done: number };
}

/**
 * What one sees of the goods: they wait at the stations, hang on cranes and ride on the last waggon. It only looks at what `Freight` says, so it is the same
 * for whoever drives the train and for everybody who looks on.
 */
export class FreightYard {
  readonly root = new THREE.Group();
  private readonly items: Item[];
  private readonly arms: CraneArm[];
  private readonly ropes: THREE.Mesh;

  /** `onDown` is called when a load has been put down. */
  constructor(
    private readonly freight: Freight,
    private readonly train: Train,
    private readonly onDown: (x: number, z: number) => void,
  ) {
    this.items = GOODS.map((_, goods) => ({ mesh: freightMesh(goods, detail), at: 'stack' }));
    for (const { mesh } of this.items) mesh.rotation.order = 'YXZ';
    this.arms = RAILWAY!.stations.map((station) => new CraneArm(station));
    this.ropes = new THREE.Mesh(slingShape(), detail);
    this.root.add(...this.items.map((i) => i.mesh), ...this.arms.map((a) => a.root));
    for (const [i, arm] of this.arms.entries()) this.rest(i, arm);
  }

  /** `eye` is who looks on. */
  update(dt: number, eye: { x: number; z: number }) {
    const { stations } = RAILWAY!,
      { pose } = this.train;
    this.items.forEach((item, goods) => {
      const aboard = this.freight.has(goods),
        // A crane does one thing after the other: first what is wanted here, then what goes away.
        crane = aboard ? goods : goalOf(goods),
        foot = stations[crane].crane,
        there = Math.hypot(foot.x - pose.x, foot.z - pose.z) < GONE;
      if (!item.move && aboard !== (item.at === 'waggon') && (aboard || item.at === 'waggon')) {
        if (!there) item.at = aboard ? 'waggon' : 'stack';
        // Both loads belong on the same place: nothing goes up while something has to come down.
        else if (!(aboard && this.toUnload) && !this.items.some((other) => other.move?.crane === crane)) {
          item.move = { crane, from: this.placeOf(item, goods), done: 0 };
          item.at = aboard ? 'waggon' : 'drop';
        }
      }
      // The train can be somewhere else at once: when the player gets in, or when another computer knows better. No crane is that long.
      if (item.move) {
        const { x, z } = stations[item.move.crane].crane;
        if (Math.hypot(x - pose.x, z - pose.z) > GONE) this.letGo(item);
      }
      if (item.at === 'drop' && !item.move && !there) item.at = 'stack';
      const to = this.placeOf(item, goods);
      if (item.move) this.carry(dt, item, to);
      else this.put(item.mesh, to);
      item.mesh.visible = Math.hypot(item.mesh.position.x - eye.x, item.mesh.position.z - eye.z) < SEEN;
    });
  }

  /** Where a load belongs that nobody carries. */
  private placeOf({ at }: Item, goods: number): Place {
    const { stations } = RAILWAY!;
    if (at === 'waggon') return this.train.waggonPlace(placeOf(goods));
    return at === 'stack' ? stations[goods].stack : stations[goalOf(goods)].drop;
  }
  private put(mesh: THREE.Mesh, { x, y, z, yaw, pitch = 0 }: Place) {
    mesh.position.set(x, y, z);
    mesh.rotation.set(pitch, yaw, 0);
  }
  /** One step on the way, around the mast of the crane. */
  private carry(dt: number, item: Item, to: Place) {
    const move = item.move!,
      { from, crane } = move,
      arm = this.arms[crane],
      foot = RAILWAY!.stations[crane].crane;
    move.done += (dt / TAKES) * (Math.abs(this.train.pose.speed) > 0.5 ? HURRY : 1);
    const k = clamp(move.done, 0, 1),
      swing = smoothstep(k, 0.25, 0.75),
      up = smoothstep(k, 0, 0.25) * (1 - smoothstep(k, 0.75, 1)),
      angle = (p: Stand) => Math.atan2(p.x - foot.x, p.z - foot.z),
      out = (p: Stand) => Math.hypot(p.x - foot.x, p.z - foot.z),
      a = angle(from) + wrapAngle(angle(to) - angle(from)) * swing,
      r = lerp(out(from), out(to), swing),
      y = lerp(lerp(from.y, to.y, swing), Math.max(from.y, to.y) + LIFT, up),
      x = foot.x + Math.sin(a) * r,
      z = foot.z + Math.cos(a) * r;
    this.put(item.mesh, { x, y, z, yaw: from.yaw + wrapAngle(to.yaw - from.yaw) * swing });
    arm.reach(x, y + HOOK_OVER, z);
    item.mesh.add(this.ropes);
    if (k < 1) return;
    this.letGo(item);
    this.onDown(x, z);
  }
  private letGo(item: Item) {
    const { crane } = item.move!;
    item.move = undefined;
    this.ropes.removeFromParent();
    this.rest(crane, this.arms[crane]);
  }
  /** Something is on the waggon that does not belong there any more. */
  private get toUnload() {
    return this.items.some(({ at }, goods) => at === 'waggon' && !this.freight.has(goods));
  }
  /** The hook waits over the place where the next goods stand, high enough for everybody. */
  private rest(station: number, arm: CraneArm) {
    const { x, y, z } = RAILWAY!.stations[station].stack;
    arm.reach(x, y + HOOK_OVER + LIFT, z);
  }
}
