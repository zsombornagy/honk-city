import type * as THREE from 'three';
import type { EngineVoice } from '../audio/engineModel';
import type { CarInput } from '../core/controls';

/** Where something is, and how it moves. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Nose up is negative. */
  pitch: number;
  /** Right side down is positive. */
  roll: number;
  /** Along its nose, in m/s. */
  speed: number;
}
/** Something else than a car that the player can drive. While somebody sits in it the car of the player waits. */
export interface Ride {
  readonly root: THREE.Object3D;
  readonly voice: EngineVoice;
  /** What it touches, as a circle around its middle. */
  readonly radius: number;
  /** How far the camera flies behind it: 1 is a small car. */
  readonly chaseDistance: number;
  /** Eyes of the driver for the two views from the car: metres up, and ahead of its middle. */
  readonly eyes: Record<'inside' | 'bonnet', { up: number; ahead: number }>;
  /** Small lamps for the night, seen from its middle: to the left, up, and ahead. */
  readonly lamps: readonly {
    at: readonly [number, number, number];
    color: readonly [number, number, number];
    size: number;
  }[];
  readonly pose: Pose;
  /** For the ear and for the dial: 0 idles, 1 is everything the engine has. */
  readonly power: number;
  step(input: CarInput, dt: number): void;
  /** Whatever turns on it. */
  animate(dt: number): void;
  /** Lands on a roof with its top at this height. True if it helps itself, and there is no wall to run into. */
  hop(top: number): boolean;
  /** Against a wall; returns how hard, in m/s. */
  bounce(nx: number, nz: number, depth: number): number;
}
