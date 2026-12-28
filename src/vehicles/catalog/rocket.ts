import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME, LAMP } from './colors';
import type { CarDefinition } from './types';

/** A low sports car with a rear wing. */
export const rocket: CarDefinition = {
  spec: {
    id: 'rocket',
    name: 'Red Rocket',
    blurb: 'Very low. Very fast. Very loud.',
    price: 400,
    gears: [13, 22, 31, 40, 49, 58],
    reverse: 10,
    power: 11,
    grip: 15,
    length: 4.3,
    width: 2,
    wheelRadius: 0.35,
    mass: 1.2,
    offroad: false,
    engine: {
      cylinders: 6,
      idle: 1050,
      redline: 8200,
      burble: 0.1,
      pipe: 1.1,
      open: 0.8,
      clatter: 0,
      pops: 0.8,
      volume: 0.85,
    },
    hoseHeight: 1.7,
    smokeHeight: 1,
    crash: { height: 0.72, damage: 0.042 },
    bonnetView: { height: 1.35, forward: 0.35 },
    chaseDistance: 1,
    defaultPaint: 0xf2553d,
  },
  body: {
    sill: 0.15,
    radius: 0.08,
    flare: 0.05,
    nose: 0.5,
    gaps: [-0.52, 0.62],
    top: [
      [-2.15, 0.8],
      [-1.7, 0.9],
      [-1, 0.87],
      [0.4, 0.83],
      [1.35, 0.84],
      [1.8, 0.68],
      [2.15, 0.46],
    ],
    width: [
      [-2.15, 0.9],
      [-1.4, 0.98],
      [-0.2, 0.9],
      [1.35, 0.96],
      [2.15, 0.84],
    ],
  },
  cabin: {
    low: { back: -1.62, front: 1.0, w: 0.76 },
    high: { back: -0.72, front: 0.02, w: 0.55, y: 1.12 },
    crown: 0.05,
    windows: [
      [0.06, 0.6],
      [0.64, 0.8],
    ],
  },
  panels: { door: [-0.52, 0.62], bonnet: [1.12, 1.9], boot: 'wing' },
  archGap: 0.04,
  eyeLevel: 0.68,
  mirrors: { height: 0.15, painted: true },
  doorHandles: { count: 1, color: BLACK },
  wheels: { width: 0.3, rim: 0.74, spokes: 10, spokeWidth: 0.11, spokeColor: CHROME, inset: 0.17 },
  addDetails({ plain, metal, painted, lamps, brakes, front, back, bothSides, numberPlate }) {
    bothSides((s) => {
      lamps.add(pebble(0.34, 0.07, 0.3), LAMP, s * 0.55, 0.62, front - 0.26, 0.5, s * 0.45);
      plain.add(pebble(0.36, 0.15, 0.1, 5), BLACK, s * 0.46, 0.28, front - 0.03, 0, s * 0.35);
      brakes.add(pebble(0.46, 0.05, 0.06), 0xffffff, s * 0.42, 0.68, back + 0.0);
      plain.add(pebble(0.07, 0.2, 0.42, 4), BLACK, s * 0.92, 0.56, -0.86);
      metal
        .add(new THREE.TorusGeometry(0.07, 0.016, 8, 18), CHROME, s * 0.3, 0.32, back - 0.03)
        .add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 14), BLACK, s * 0.3, 0.32, back - 0.01, Math.PI / 2);
      plain.box(BLACK, 0.05, 0.24, 0.16, s * 0.62, 0.88, back + 0.24);
      painted.add(pebble(0.03, 0.17, 0.34), 0, s * 0.88, 1.16, back + 0.18);
    });
    painted.add(pebble(1.76, 0.045, 0.32, 5), 0, 0, 1.13, back + 0.19, 0.1);
    plain
      .add(pebble(0.7, 0.12, 0.08, 5), BLACK, 0, 0.25, front - 0.01)
      .box(BLACK, 1.5, 0.03, 0.3, 0, 0.13, front - 0.18);
    for (let i = -2; i <= 2; i++) plain.box(BLACK, 0.025, 0.12, 0.3, i * 0.18, 0.16, back + 0.12);
    for (let i = 0; i < 4; i++)
      plain.add(new THREE.BoxGeometry(0.75, 0.012, 0.05), BLACK, 0, 0.952 - i * 0.008, -1.68 - i * 0.09);
    numberPlate(0.5, back - 0.012, Math.PI);
  },
};
