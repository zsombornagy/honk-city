import * as THREE from 'three';
import type { Batch } from '../graphics/batch';
import type { PropKind } from './plan';

export interface PropDefinition {
  radius: number;
  /** Part of its speed that a car loses. */
  slows: number;
  sound: 'wood' | 'metal' | 'quack';
  /** How high and how fast it tumbles; 1 when it is left out. */
  lift?: number;
  spin?: number;
  /** Water shoots up where it stood. */
  sprays?: boolean;
  /** Takes others of its kind along, like bowling pins do. */
  topples?: boolean;
  /** It stands up again after so many seconds, when the player is so many metres away. */
  returns?: { after: number; away: number };
  draw(b: Batch): void;
}

/** Everything that stands in the street and can be knocked over. */
export const PROPS: Record<PropKind, PropDefinition> = {
  cone: {
    radius: 0.35,
    slows: 0,
    sound: 'wood',
    draw: (b) =>
      b
        .box(0xff6a2b, 0.7, 0.08, 0.7)
        .cylinder(0xff6a2b, 0.07, 0.27, 0.8, 0, 0.08)
        .cylinder(0xffffff, 0.15, 0.2, 0.2, 0, 0.38),
  },
  bin: {
    radius: 0.45,
    slows: 0.03,
    sound: 'metal',
    draw: (b) =>
      b
        .cylinder(0x3f8f5f, 0.4, 0.34, 1)
        .cylinder(0x2f6f49, 0.44, 0.44, 0.12, 0, 1)
        .box(0xffffff, 0.3, 0.3, 0.02, 0, 0.45, 0.39),
  },
  hydrant: {
    radius: 0.35,
    slows: 0.06,
    sound: 'metal',
    sprays: true,
    draw: (b) =>
      b
        .cylinder(0xe23d32, 0.2, 0.24, 0.75)
        .ball(0xe23d32, 0.22, 0, 0.78, 0)
        .cylinder(0xf5c542, 0.09, 0.09, 0.12, 0, 0.95)
        .add(new THREE.CylinderGeometry(0.1, 0.1, 0.62, 8), 0xf5c542, 0, 0.52, 0, 0, 0, Math.PI / 2),
  },
  lamp: {
    radius: 0.25,
    slows: 0.1,
    sound: 'metal',
    lift: 0.5,
    spin: 0.3,
    draw: (b) =>
      b
        .cylinder(0x3c4a5c, 0.09, 0.14, 5.4, 0, 0, 0, 8)
        .box(0x3c4a5c, 0.12, 0.12, 1.9, 0, 5.3, 0.85)
        .box(0xfff1b8, 0.34, 0.14, 0.7, 0, 5.2, 1.6),
  },
  mailbox: {
    radius: 0.4,
    slows: 0.03,
    sound: 'metal',
    draw: (b) =>
      b
        .box(0xd8402f, 0.7, 1.1, 0.6, 0, 0.12)
        .add(new THREE.CylinderGeometry(0.35, 0.35, 0.6, 14), 0xd8402f, 0, 1.22, 0, Math.PI / 2)
        .box(0x2b2b31, 0.45, 0.08, 0.02, 0, 0.95, 0.31),
  },
  bench: {
    radius: 0.75,
    slows: 0.05,
    sound: 'wood',
    draw: (b) =>
      b
        .box(0xb5753f, 1.9, 0.1, 0.55, 0, 0.45)
        .box(0xb5753f, 1.9, 0.5, 0.08, 0, 0.6, -0.27)
        .box(0x3c4a5c, 0.1, 0.45, 0.5, -0.75)
        .box(0x3c4a5c, 0.1, 0.45, 0.5, 0.75),
  },
  crate: {
    radius: 0.55,
    slows: 0.02,
    sound: 'wood',
    draw: (b) => b.box(0xc98f4e, 1, 1, 1).box(0x9a6833, 1.04, 0.14, 1.04).box(0x9a6833, 1.04, 0.14, 1.04, 0, 0.87),
  },
  pin: {
    radius: 0.42,
    slows: 0,
    sound: 'wood',
    topples: true,
    returns: { after: 8, away: 32 },
    draw: (b) =>
      b
        .add(
          new THREE.LatheGeometry(
            [
              [0, 0],
              [0.24, 0],
              [0.36, 0.5],
              [0.3, 0.95],
              [0.14, 1.35],
              [0.13, 1.5],
              [0.2, 1.75],
              [0.14, 1.98],
              [0, 2.04],
            ].map(([x, y]) => new THREE.Vector2(x, y)),
            18,
          ),
          0xfdfdf8,
        )
        .cylinder(0xd8402f, 0.155, 0.17, 0.09, 0, 1.3)
        .cylinder(0xd8402f, 0.155, 0.15, 0.07, 0, 1.45),
  },
  duck: {
    radius: 0.4,
    slows: 0,
    sound: 'quack',
    draw: (b) =>
      b
        .add(new THREE.SphereGeometry(0.42, 12, 9).scale(1, 0.75, 1.25), 0xffd23e, 0, 0.32, 0)
        .ball(0xffd23e, 0.27, 0, 0.82, 0.3)
        .add(new THREE.ConeGeometry(0.11, 0.26, 8), 0xff8a2b, 0, 0.78, 0.62, Math.PI / 2)
        .ball(0x222222, 0.045, 0.12, 0.9, 0.51, 6)
        .ball(0x222222, 0.045, -0.12, 0.9, 0.51, 6),
  },
};
