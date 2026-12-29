import * as THREE from 'three';
import { DARK, PAINT, pebble } from '../loft';
import { CHROME, PLASTIC } from './colors';
import { bonnetSeam, exhaust, sideStrips } from './parts';
import { truckTrim } from './truckTrim';
import type { CarDefinition } from './types';

/** A pickup that does not mind leaving the road. */
export const pickup: CarDefinition = {
  spec: {
    id: 'pickup',
    name: 'Muddy Buddy',
    blurb: 'Does not care about grass.',
    price: 120,
    gears: [9, 15, 22, 28, 34, 40],
    reverse: 9,
    power: 7.5,
    grip: 12,
    length: 4.7,
    width: 2.05,
    wheelRadius: 0.45,
    mass: 1.7,
    offroad: true,
    engine: {
      cylinders: 4,
      idle: 760,
      redline: 4600,
      burble: 0.12,
      pipe: 2.2,
      open: 0.3,
      clatter: 0.6,
      pops: 0,
      volume: 0.85,
    },
    hoseHeight: 1.7,
    smokeHeight: 1,
    crash: { height: 0.72, damage: 0.042 },
    bonnetView: { height: 2.1, forward: 0.35 },
    chaseDistance: 1,
    defaultPaint: 0x37b36b,
  },
  body: {
    sill: 0.4,
    radius: 0.1,
    flare: 0.05,
    nose: 0.22,
    trim: true,
    gaps: [-0.78, 0.08, 1.05],
    top: [
      [-2.35, 1.12],
      [0.9, 1.13],
      [1.35, 1.12],
      [2.05, 1.06],
      [2.35, 0.95],
    ],
    width: [
      [-2.35, 0.95],
      [-1.5, 0.98],
      [0, 0.97],
      [1.5, 0.98],
      [2.35, 0.92],
    ],
    cover: (z, across) => (z < -0.84 && z > -2.22 && across < 0.98 ? DARK : PAINT),
  },
  cabin: {
    low: { back: -0.74, front: 1.2, w: 0.9 },
    high: { back: -0.6, front: 0.48, w: 0.74, y: 1.82 },
    crown: 0.06,
    windows: [
      [0.05, 0.53],
      [0.58, 0.93],
    ],
  },
  panels: { door: [0.08, 1.05], bonnet: [1.3, 2.24], boot: 'tailgate' },
  archGap: 0.06,
  eyeLevel: 0.6,
  mirrors: { height: 0.15, painted: true },
  doorHandles: { count: 2, color: CHROME },
  shirt: 0xe0a030,
  wheels: { width: 0.24, rim: 0.66, spokes: 6, spokeWidth: 0.22, spokeColor: 0x9aa1aa, inset: 0.17 },
  addDetails(kit) {
    const { plain, metal, bothSides } = kit;
    truckTrim(kit, { grille: 0.3, raise: 0.06, bumpers: CHROME });
    bonnetSeam(kit, [1.3, 2.24]);
    exhaust(kit, -0.6, 0.36, 0.04);
    sideStrips(kit, 0.72, 0.07, [
      [-0.76, 0.06],
      [0.1, 0.82],
    ]);
    bothSides((s) => {
      // Rails and ribs of the cargo bed
      plain.add(pebble(0.09, 0.05, 1.42, 7), PLASTIC, s * 0.88, 1.165, -1.53);
      metal.add(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 10), CHROME, s * 0.99, 0.38, 0, Math.PI / 2);
      plain.add(new THREE.CylinderGeometry(0.018, 0.018, 1.1, 8), PLASTIC, s * 0.66, 1.9, -0.06, Math.PI / 2);
    });
  },
};
