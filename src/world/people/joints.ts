import type * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../../core/math';
import { Body } from '../../graphics/people/body';
import {
  between,
  cheering,
  crouching,
  leaping,
  looking,
  lying,
  type Pose,
  phoning,
  photographing,
  RUNS,
  scolding,
  sitting,
  standing,
  strideOf,
  talking,
  tumbling,
  walking,
} from '../../graphics/people/pose';
import { LIES } from './kindness';
import type { Walker } from './walker';

/** Nearer than this people have joints, and so many of them at most. Further away one sees no knee. They keep them for a little longer, or somebody at the edge would change all the time. */
const NEAR = [40, 46] as const,
  BODIES = 24;
/** Seconds from one pose into another one. */
const SOFT = 0.28;
/** People turn their head to a car that is nearer than this. */
const LOOKS = 15;

/** Bodies with joints, for whoever is near by. There are only a few, and they are handed on. */
export class Joints {
  /** Those that nobody has at the moment. */
  private readonly free: Body[] = [];

  constructor(
    private readonly faces: readonly THREE.BufferGeometry[],
    material: THREE.Material,
    group: THREE.Group,
  ) {
    for (let i = 0; i < BODIES; i++) {
      const body = new Body(faces[i % faces.length], material);
      body.mesh.visible = false;
      group.add(body.mesh);
      this.free.push(body);
    }
  }
  /** Whoever is near by gets a body with joints, and moves it. The others only have their stiff one. */
  live(p: Walker, d: number, dx: number, dz: number, dt: number, time: number) {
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
    if ((p.state === 'walk' && !(p.seat && !p.bus)) || p.state === 'stare') mesh.position.y = p.floor;
    if (flat) mesh.rotation.copy(p.mesh.rotation);
    else mesh.rotation.set(0, yaw, 0);
    mesh.scale.setScalar(p.size);

    // Measured where the body really goes, also around a car. Whoever is small makes more steps.
    if (dt > 0) p.speed = damp(p.speed, Math.min(5, gone / dt), 10, dt);
    const pace = p.speed / p.size;
    p.stride += gone / p.size / strideOf(pace);
    const own = time + p.phase,
      [does, pose] = act(p, own, pace);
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
    p.look = damp(p.look, p.glance ?? (sees ? clamp(turn, -1.1, 1.1) : 0), 5, dt);
    p.body.phone.visible = does === 'phone' || does === 'photo';
    const [nod, tilt, side] = p.pose.head;
    p.body.hold({ ...p.pose, head: [nod, tilt, side * (sees ? 0.3 : 1) + p.look] });
    // Whoever rolls over the ground has hands and feet everywhere.
    if (flat) mesh.position.y += Math.max(0, p.floor - p.body.lowest);
  }
  /** From now on the stiff one is enough. Somebody else may need the body. */
  giveBack(p: Walker) {
    if (!p.body) return;
    p.body.mesh.visible = false;
    this.free.push(p.body);
    p.body = undefined;
  }
}
/** What somebody does at the moment, and how that looks. */
function act(p: Walker, own: number, pace: number): [does: string, Pose] {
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
      return p.time <= LIES ? ['lie', lying()] : ['rise', crouching()];
  }
  if (p.seat && !p.bus)
    return p.glad ? ['sitcheer', { ...sitting(own), arms: cheering(own, 0).arms }] : ['sit', sitting(own)];
  // A hand for whoever lies there
  if (p.helps && pace < 0.6) return ['give', crouching()];
  if (p.rest) {
    const { does } = p.rest;
    return [does, { talk: talking, look: looking, phone: phoning, photo: photographing }[does](own)];
  }
  if (pace < 0.15) return ['stand', standing(own)];
  return [pace < RUNS ? 'walk' : 'run', walking(p.stride, pace)];
}
