import type * as THREE from 'three';
import type { Body } from '../../graphics/people/body';
import type { Dog } from '../../graphics/people/dog';
import type { Pose } from '../../graphics/people/pose';
import type { Point } from '../plan';
import type { Timed, Walk } from '../walks';

/** `jump` out of the way and `stare` after the car, or `tumble` after a bump and lie `flat` for a moment. */
export type State = 'walk' | 'jump' | 'stare' | 'tumble' | 'flat' | 'cheer';
export interface Walker {
  mesh: THREE.Mesh;
  walk: Walk;
  /** Somebody who crosses streets or has parked a car: where they are follows from the time, so that everybody sees them at the same place. */
  round?: Timed;
  /** They look to both sides before they go: how far the head is turned, in radians. */
  glance?: number;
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
  /** Who lies there and is helped by them, and who comes to help them, for how many seconds already. */
  helps?: Walker;
  helper?: Walker;
  alone?: number;
  /** Seconds in which they still run from a car that slides, and where to. */
  flees?: number;
  away?: Point;
  /** A bench, for somebody who sits on it. After a fright it is gone: the car may have taken it along. */
  seat?: Point & { yaw: number };
  /** They wait at this bus stop, by its number, and what the bus has to do with them at the moment: they walk to its door, sit in it, or have got out somewhere else. Or it left without them, and they go back. */
  busStop?: number;
  bus?: 'boards' | 'rides' | 'there' | 'back';
  goal?: Point;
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

/** Somebody is taken out of what they do: nobody helps them any longer, and they help nobody. */
export function partHelp(p: Walker) {
  if (p.helper?.helps === p) p.helper.helps = undefined;
  if (p.helps?.helper === p) p.helps.helper = undefined;
  p.helper = p.helps = p.alone = undefined;
}
export function squash(p: Walker, wide: number, high: number) {
  p.mesh.scale.set(wide * p.size, high * p.size, wide * p.size);
}
/** The place on the way, for somebody who has company a little beside it. */
export function way(p: Walker) {
  const at = p.walk.at(p.s);
  if (!p.beside) return at;
  return { ...at, x: at.x + Math.cos(at.yaw) * p.beside, z: at.z - Math.sin(at.yaw) * p.beside };
}
