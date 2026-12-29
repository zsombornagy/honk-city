import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME } from './colors';
import { bonnetSeam, carFace, exhaust, fuelFlap, sideStrips } from './parts';
import type { CarDefinition } from './types';

/** A car so long that the back arrives later. */
export const limo: CarDefinition = {
  spec: {
    id: 'limo',
    name: 'Long Larry',
    blurb: 'The back seat is in another street.',
    price: 800,
    gears: [10, 18, 27, 36, 44, 52],
    reverse: 8,
    power: 8.6,
    grip: 12,
    length: 6.8,
    width: 1.95,
    wheelRadius: 0.36,
    mass: 2.4,
    offroad: false,
    engine: {
      cylinders: 8,
      idle: 620,
      redline: 5400,
      burble: 0.15,
      pipe: 2.4,
      open: 0.15,
      clatter: 0,
      pops: 0,
      volume: 0.75,
    },
    hoseHeight: 1.85,
    smokeHeight: 1,
    crash: { height: 0.72, damage: 0.034 },
    bonnetView: { height: 1.7, forward: 1.1 },
    chaseDistance: 1.4,
    defaultPaint: 0x15171d,
  },
  body: {
    sill: 0.2,
    radius: 0.1,
    flare: 0.04,
    nose: 0.26,
    gaps: [-1.72, -0.86, 0.72, 1.6],
    top: [
      [-3.4, 0.88],
      [-3.1, 0.99],
      [-2.2, 1.0],
      [1.4, 0.98],
      [2.2, 0.97],
      [3.0, 0.92],
      [3.4, 0.82],
    ],
    width: [
      [-3.4, 0.85],
      [-2.2, 0.91],
      [0, 0.9],
      [2.2, 0.91],
      [3.4, 0.85],
    ],
  },
  cabin: {
    low: { back: -2.55, front: 1.76, w: 0.79 },
    high: { back: -2.1, front: 1.02, w: 0.64, y: 1.46 },
    crown: 0.04,
    windows: [
      [0.035, 0.26],
      [0.29, 0.44],
      [0.46, 0.6],
      [0.62, 0.76],
      [0.78, 0.92],
    ],
  },
  panels: { door: [0.72, 1.6], bonnet: [1.88, 3.12], boot: 'hatch' },
  archGap: 0.06,
  eyeLevel: 0.6,
  mirrors: { height: 0.13, painted: true },
  doorHandles: { count: 4, color: CHROME },
  shirt: 0x1d2028,
  wheels: { width: 0.24, rim: 0.68, spokes: 14, spokeWidth: 0.12, spokeColor: CHROME, inset: 0.17 },
  addDetails(kit) {
    const { plain, metal, front, bothSides } = kit;
    carFace(kit, {
      lamps: 'square',
      at: 0.55,
      turn: 0.18,
      grille: [0.56, 0.2],
      bars: 0,
      bumper: CHROME,
      tail: 'plain',
      hatch: [0.52, 0.8],
    });
    for (let i = 0; i < 11; i++)
      metal.box(CHROME, 0.014, 0.17, 0.02, -0.25 + i * 0.05, kit.noseHeight - 0.015, front + 0.032);
    bonnetSeam(kit, [1.88, 3.12]);
    for (const s of [-1, 1]) exhaust(kit, s * 0.5, 0.22, 0.045);
    fuelFlap(kit, 0.78, -2.8, 0.05);
    sideStrips(
      kit,
      0.5,
      0.045,
      [
        [-1.7, -0.88],
        [-0.84, 0.7],
        [0.74, 1.58],
      ],
      CHROME,
    );
    sideStrips(
      kit,
      0.3,
      0.05,
      [
        [-1.7, -0.88],
        [-0.84, 0.7],
        [0.74, 1.58],
      ],
      CHROME,
    );
    // A golden duck stands on the nose, and a flag on each side
    metal
      .add(pebble(0.055, 0.05, 0.1, 2), 0xf2c230, 0, kit.onTop(0, 3.18) + 0.04, 3.18)
      .ball(0xf2c230, 0.026, 0, kit.onTop(0, 3.18) + 0.085, 3.215, 10);
    bothSides((s) => {
      metal.add(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), CHROME, s * 0.76, 1.06, 3.02);
      plain.box(s > 0 ? 0xffc93c : 0xf2553d, 0.008, 0.11, 0.2, s * 0.76, 1.12, 2.91);
    });
    // Somebody likes the stars: a window in the roof
    metal.add(pebble(0.74, 0.03, 0.9, 6), 0x20303c, 0, 1.495, -0.9);
    // The antenna of the telephone
    plain
      .add(new THREE.TorusGeometry(0.11, 0.008, 6, 20), BLACK, 0.4, 1.12, -2.85, 0, 0.5)
      .box(BLACK, 0.012, 0.06, 0.012, 0.4, 0.98, -2.85);
  },
};
