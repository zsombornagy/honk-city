import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME } from './colors';
import { bonnetSeam, exhaust, fuelFlap, headlamp, indicator, tailLamp, topStripes } from './parts';
import type { CarDefinition } from './types';

/** A wide car with a big engine from the days of cheap petrol. */
export const muscle: CarDefinition = {
  spec: {
    id: 'muscle',
    name: 'Growly Gus',
    blurb: 'You hear it before you see it.',
    price: 480,
    gears: [12, 20, 29, 38, 46, 54],
    reverse: 10,
    power: 10.5,
    grip: 12.5,
    length: 4.7,
    width: 2,
    wheelRadius: 0.36,
    mass: 1.5,
    offroad: false,
    engine: {
      cylinders: 8,
      idle: 720,
      redline: 6000,
      burble: 0.9,
      pipe: 2,
      open: 0.9,
      clatter: 0,
      pops: 0.6,
      volume: 0.9,
    },
    hoseHeight: 1.7,
    smokeHeight: 1,
    crash: { height: 0.72, damage: 0.04 },
    bonnetView: { height: 1.6, forward: 0.35 },
    chaseDistance: 1.03,
    defaultPaint: 0xf5a51f,
  },
  body: {
    sill: 0.2,
    radius: 0.08,
    flare: 0.05,
    nose: 0.22,
    gaps: [-0.62, 0.5],
    top: [
      [-2.35, 0.9],
      [-2.0, 0.99],
      [-1.2, 0.99],
      [-0.2, 0.93],
      [1.2, 0.94],
      [2.1, 0.89],
      [2.35, 0.8],
    ],
    width: [
      [-2.35, 0.88],
      [-1.45, 0.98],
      [-0.2, 0.9],
      [1.45, 0.96],
      [2.35, 0.88],
    ],
  },
  cabin: {
    low: { back: -1.75, front: 0.72, w: 0.76 },
    high: { back: -0.8, front: -0.02, w: 0.58, y: 1.34 },
    crown: 0.05,
    windows: [
      [0.05, 0.58],
      [0.63, 0.78],
    ],
  },
  panels: { door: [-0.62, 0.5], bonnet: [0.86, 2.12], boot: 'wing' },
  archGap: 0.05,
  eyeLevel: 0.7,
  mirrors: { height: 0.13, painted: true },
  doorHandles: { count: 1, color: CHROME },
  shirt: 0x2f3440,
  wheels: { width: 0.3, rim: 0.64, spokes: 5, spokeWidth: 0.36, spokeColor: 0xb9bfc7, inset: 0.17 },
  addDetails(kit) {
    const { plain, metal, painted, front, back, bothSides, numberPlate } = kit;
    const y = 0.57;
    // A dark mouth from side to side with four round eyes in it
    plain.add(pebble(1.46, 0.2, 0.08, 7), 0x0b0c0e, 0, y, front - 0.012);
    metal
      .add(pebble(1.52, 0.025, 0.05), CHROME, 0, y + 0.105, front + 0.01)
      .add(pebble(1.52, 0.025, 0.05), CHROME, 0, y - 0.105, front + 0.01);
    for (let i = 0; i < 4; i++) plain.box(0x3a3d44, 0.72, 0.008, 0.02, 0, y - 0.07 + i * 0.045, front + 0.03);
    bothSides((s) => {
      for (const x of [0.46, 0.62]) {
        const glass = new THREE.SphereGeometry(0.072, 18, 8, 0, 6.3, 0, 1.45).rotateX(Math.PI / 2).scale(1, 1, 0.45);
        headlamp(kit, glass, 'round', [s * x, y, front + 0.012]);
        metal.add(new THREE.TorusGeometry(0.074, 0.01, 8, 22), CHROME, s * x, y, front + 0.025);
      }
      indicator(kit, pebble(0.16, 0.04, 0.04), [s * 0.58, 0.41, front + 0.01]);
      plain.add(pebble(0.66, 0.15, 0.05, 6), BLACK, s * 0.4, 0.68, back + 0.006);
      for (const x of [0.2, 0.4, 0.6]) tailLamp(kit, pebble(0.15, 0.09, 0.06, 5), 'plain', [s * x, 0.68, back - 0.006]);
      metal.add(new THREE.CylinderGeometry(0.045, 0.045, 1.5, 12), CHROME, s * 0.88, 0.2, 0, Math.PI / 2);
      exhaust(kit, s * 0.5, 0.27, 0.055);
      plain.box(BLACK, 0.05, 0.1, 0.14, s * 0.62, 0.98, back + 0.22);
    });
    painted.add(pebble(1.6, 0.04, 0.24, 5), 0, 0, 1.1, back + 0.2, 0.12);
    // The engine is too big for its bonnet
    painted.add(pebble(0.6, 0.15, 0.84, 3), 0, 0, 0.965, 1.44);
    plain
      .add(pebble(0.48, 0.075, 0.06, 6), 0x0b0c0e, 0, 0.99, 1.83)
      .add(pebble(0.12, 0.03, 0.64, 4), BLACK, 0, 1.035, 1.4);
    topStripes(
      kit,
      0.45,
      0.13,
      [
        [0.76, 0.85],
        [0.87, 2.1],
        [2.13, 2.3],
      ],
      BLACK,
    );
    topStripes(kit, 0.45, 0.13, [[-2.02, -1.83]], BLACK);
    metal
      .add(pebble(1.72, 0.09, 0.13, 6), CHROME, 0, 0.35, front + 0.02)
      .add(pebble(1.72, 0.09, 0.13, 6), CHROME, 0, 0.42, back - 0.02);
    bonnetSeam(kit, [0.86, 2.12]);
    fuelFlap(kit, 0.78, -0.95, 0.06);
    numberPlate(0.3, front + 0.1, 0);
    numberPlate(0.55, back - 0.02, Math.PI);
  },
};
