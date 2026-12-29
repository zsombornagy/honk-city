import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME } from './colors';
import { bonnetSeam, exhaust, headlamp, indicator, tailLamp } from './parts';
import type { CarDefinition } from './types';

/** A rubber duck with an engine. */
export const duck: CarDefinition = {
  spec: {
    id: 'duck',
    name: 'Captain Quack',
    blurb: 'Built for the bathtub.',
    price: 900,
    gears: [9, 16, 23, 30, 37, 44],
    reverse: 8,
    power: 9,
    grip: 13,
    length: 3.9,
    width: 2.05,
    wheelRadius: 0.42,
    mass: 1.4,
    offroad: true,
    engine: {
      cylinders: 2,
      idle: 900,
      redline: 5200,
      burble: 0.4,
      pipe: 1.2,
      open: 0.5,
      clatter: 0.2,
      pops: 0.8,
      volume: 0.9,
    },
    hoseHeight: 2.9,
    smokeHeight: 1.1,
    crash: { height: 0.8, damage: 0.036 },
    bonnetView: { height: 1.9, forward: 0.55 },
    chaseDistance: 1.2,
    defaultPaint: 0xffd22e,
  },
  body: {
    sill: 0.32,
    radius: 0.3,
    flare: 0.05,
    nose: 0.36,
    gaps: [-0.52, 0.5],
    top: [
      [-1.95, 1.12],
      [-1.5, 1.2],
      [-0.4, 1.16],
      [0.7, 1.16],
      [1.3, 1.1],
      [1.95, 1.0],
    ],
    width: [
      [-1.95, 0.86],
      [-1.2, 0.98],
      [0, 0.98],
      [1.2, 0.97],
      [1.95, 0.84],
    ],
  },
  cabin: {
    low: { back: -1.3, front: 0.92, w: 0.74 },
    high: { back: -0.95, front: 0.3, w: 0.58, y: 1.72 },
    crown: 0.1,
    windows: [
      [0.06, 0.55],
      [0.62, 0.9],
    ],
  },
  panels: { door: [-0.52, 0.5], bonnet: [1.02, 1.62], boot: 'hatch' },
  archGap: 0.07,
  eyeLevel: 0.6,
  mirrors: { height: 0.14, painted: true },
  doorHandles: { count: 1, color: 0xff8a1f },
  shirt: 0x2456b0,
  wheels: { width: 0.28, rim: 0.58, spokes: 3, spokeWidth: 0.5, spokeColor: 0xff8a1f, inset: 0.17 },
  addDetails(kit) {
    const { plain, metal, painted, front, back, bothSides, numberPlate } = kit;
    const BEAK = 0xff8a1f;
    // The nose of the car is a beak that smiles
    plain
      .add(pebble(0.72, 0.15, 0.5, 2.6), BEAK, 0, 0.72, front - 0.03, 0.12)
      .add(pebble(0.6, 0.11, 0.4, 2.6), 0xe56f0c, 0, 0.59, front - 0.05, -0.08);
    bothSides((s) => {
      metal.add(new THREE.TorusGeometry(0.13, 0.02, 8, 26), CHROME, s * 0.52, 0.8, front - 0.02, 0, s * 0.35);
      const glass = new THREE.SphereGeometry(0.125, 22, 10, 0, 6.3, 0, 1.45).rotateX(Math.PI / 2).scale(1, 1, 0.5);
      headlamp(kit, glass, 'round', [s * 0.52, 0.8, front - 0.045], s * 0.35);
      indicator(kit, pebble(0.12, 0.05, 0.05), [s * 0.55, 0.58, front - 0.02], s * 0.35);
      tailLamp(kit, pebble(0.16, 0.16, 0.08, 2), 'round', [s * 0.28, 0.72, back - 0.005]);
      // Wings on the doors
      painted
        .add(pebble(0.1, 0.36, 0.84, 2.3), 0, s * 1.01, 0.84, -0.02, 0.14)
        .add(pebble(0.08, 0.2, 0.44, 2.3), 0, s * 1.03, 0.96, -0.3, 0.45);
      // Eyes of the big head
      plain
        .ball(0xffffff, 0.115, s * 0.24, 2.44, 0.34, 14)
        .ball(BLACK, 0.066, s * 0.265, 2.45, 0.41, 12)
        .ball(0xffffff, 0.022, s * 0.255, 2.485, 0.465, 8);
    });
    // Head, beak and a captain's hat
    painted.ball(0, 0.5, 0, 2.28, -0.08, 28).add(new THREE.CylinderGeometry(0.34, 0.46, 0.3, 24), 0, 0, 1.86, -0.12);
    plain
      .add(pebble(0.5, 0.1, 0.44, 2.4), BEAK, 0, 2.27, 0.52, 0.1)
      .add(pebble(0.42, 0.07, 0.36, 2.4), 0xe56f0c, 0, 2.19, 0.48, -0.12)
      .add(new THREE.CylinderGeometry(0.33, 0.31, 0.13, 26), 0xf7f7f2, 0, 2.74, -0.12, -0.12)
      .add(new THREE.CylinderGeometry(0.42, 0.34, 0.12, 26), 0xf7f7f2, 0, 2.85, -0.135, -0.12)
      .add(new THREE.CylinderGeometry(0.335, 0.335, 0.05, 26), 0x1f2a44, 0, 2.7, -0.115, -0.12)
      .add(pebble(0.42, 0.03, 0.24, 2.4), BLACK, 0, 2.68, 0.2, 0.25);
    metal.add(pebble(0.1, 0.1, 0.03, 3), 0xf2c230, 0, 2.77, 0.205, -0.12);
    // The tail points up
    painted
      .add(pebble(0.8, 0.26, 0.62, 2.2), 0, 0, 1.2, back + 0.1, 0.75)
      .add(pebble(0.5, 0.18, 0.5, 2.2), 0, 0, 1.36, back - 0.02, 1);
    bonnetSeam(kit, [1.02, 1.62]);
    exhaust(kit, 0.4, 0.32);
    plain
      .add(pebble(1.2, 0.09, 0.09, 5), BEAK, 0, 0.46, back - 0.01)
      .add(pebble(1.05, 0.08, 0.08, 5), BEAK, 0, 0.44, front + 0.02);
    numberPlate(0.56, back - 0.03, Math.PI);
    numberPlate(0.4, front + 0.09, 0);
  },
};
