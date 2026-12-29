import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME } from './colors';
import { bonnetSeam, carFace, exhaust, fuelFlap, headlamp } from './parts';
import type { CarDefinition } from './types';

/** A big old taxi with a chequered belt. */
export const taxi: CarDefinition = {
  spec: {
    id: 'taxi',
    name: 'Checkers',
    blurb: 'Follow that car! Which one? Any!',
    price: 90,
    gears: [9, 16, 23, 29, 35, 41],
    reverse: 8,
    power: 7.6,
    grip: 12.5,
    length: 4.5,
    width: 1.9,
    wheelRadius: 0.35,
    mass: 1.4,
    offroad: false,
    engine: {
      cylinders: 4,
      idle: 780,
      redline: 5000,
      burble: 0,
      pipe: 1.9,
      open: 0.2,
      clatter: 0.45,
      pops: 0.1,
      volume: 0.8,
    },
    hoseHeight: 1.95,
    smokeHeight: 1,
    crash: { height: 0.72, damage: 0.04 },
    bonnetView: { height: 1.9, forward: 0.35 },
    chaseDistance: 1.03,
    defaultPaint: 0xffb81f,
  },
  body: {
    sill: 0.23,
    radius: 0.15,
    flare: 0.06,
    nose: 0.4,
    gaps: [-1.05, -0.2, 0.74],
    top: [
      [-2.25, 0.86],
      [-1.9, 0.99],
      [-1.2, 1.03],
      [0.9, 1.02],
      [1.5, 1.0],
      [2.0, 0.94],
      [2.25, 0.82],
    ],
    width: [
      [-2.25, 0.82],
      [-1.44, 0.9],
      [0, 0.88],
      [1.44, 0.9],
      [2.25, 0.82],
    ],
  },
  cabin: {
    low: { back: -1.42, front: 0.98, w: 0.79 },
    high: { back: -1.02, front: 0.32, w: 0.64, y: 1.6 },
    crown: 0.09,
    windows: [
      [0.05, 0.46],
      [0.51, 0.88],
    ],
  },
  panels: { door: [-0.2, 0.74], bonnet: [1.08, 2.0], boot: 'hatch' },
  archGap: 0.06,
  eyeLevel: 0.6,
  mirrors: { height: 0.13, painted: false },
  doorHandles: { count: 2, color: CHROME },
  shirt: 0xf5f5f0,
  wheels: { width: 0.23, rim: 0.6, spokes: 5, spokeWidth: 0.34, spokeColor: CHROME, inset: 0.17 },
  addDetails(kit) {
    const { plain, bothSides } = kit;
    carFace(kit, {
      lamps: 'round',
      at: 0.5,
      turn: 0.35,
      grille: [0.56, 0.17],
      bars: 5,
      bumper: CHROME,
      tail: 'round',
      hatch: [0.5, 0.78],
    });
    bonnetSeam(kit, [1.08, 2.0]);
    exhaust(kit, 0.45, 0.22);
    fuelFlap(kit, 0.86, -1.62, 0.055);
    // The belt: two rows of squares that hug the body
    bothSides((s) => {
      for (let i = 0; i < 28; i++) {
        const z = -1.0 + i * 0.066,
          y = 0.74 + (i % 2) * 0.066;
        plain.add(new THREE.BoxGeometry(0.012, 0.066, 0.066), BLACK, s * (kit.onSide(y, z) + 0.003), y, z);
        plain.add(
          new THREE.BoxGeometry(0.01, 0.066, 0.066),
          0xf7f7f2,
          s * (kit.onSide(y, z) + 0.002),
          0.74 + ((i + 1) % 2) * 0.066,
          z,
        );
      }
    });
    // The sign shines, so that people see it at night
    plain.soft(BLACK, 0.66, 0.05, 0.24, 0, 1.69, -0.2, 0.02);
    headlamp(kit, pebble(0.56, 0.19, 0.18, 5), 'plain', [0, 1.8, -0.2], 0, 0, 0xffe27a);
    for (const z of [-0.105, -0.295])
      for (const x of [-0.16, 0, 0.16]) plain.box(BLACK, 0.08, 0.07, 0.012, x, 1.765, z);
  },
};
