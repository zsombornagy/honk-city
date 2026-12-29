import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME } from './colors';
import { bonnetSeam, carFace, exhaust, fuelFlap, roofRack, sideStrips } from './parts';
import type { CarDefinition } from './types';

/** An old estate car with wood on its sides and too much luggage. */
export const wagon: CarDefinition = {
  spec: {
    id: 'wagon',
    name: 'Timber Tim',
    blurb: 'Grandpa built half of it himself.',
    price: 60,
    gears: [9, 15, 22, 28, 34, 39],
    reverse: 8,
    power: 6.9,
    grip: 11.5,
    length: 4.7,
    width: 1.9,
    wheelRadius: 0.34,
    mass: 1.3,
    offroad: false,
    engine: {
      cylinders: 4,
      idle: 820,
      redline: 5200,
      burble: 0.05,
      pipe: 1.9,
      open: 0.25,
      clatter: 0.2,
      pops: 0.3,
      volume: 0.8,
    },
    hoseHeight: 1.9,
    smokeHeight: 1,
    crash: { height: 0.72, damage: 0.042 },
    bonnetView: { height: 1.85, forward: 0.35 },
    chaseDistance: 1.05,
    defaultPaint: 0x3f7f6b,
  },
  body: {
    sill: 0.24,
    radius: 0.11,
    flare: 0.045,
    nose: 0.3,
    gaps: [-0.72, 0.12, 0.98],
    top: [
      [-2.35, 0.96],
      [-2.1, 1.0],
      [0.9, 1.0],
      [1.5, 0.97],
      [2.1, 0.92],
      [2.35, 0.82],
    ],
    width: [
      [-2.35, 0.84],
      [-1.5, 0.89],
      [0, 0.88],
      [1.5, 0.89],
      [2.35, 0.82],
    ],
  },
  cabin: {
    low: { back: -2.24, front: 1.1, w: 0.8 },
    high: { back: -2.08, front: 0.4, w: 0.66, y: 1.52 },
    crown: 0.05,
    windows: [
      [0.05, 0.37],
      [0.4, 0.62],
      [0.65, 0.95],
    ],
  },
  panels: { door: [0.12, 0.98], bonnet: [1.2, 2.12], boot: 'hatch' },
  archGap: 0.06,
  eyeLevel: 0.6,
  mirrors: { height: 0.13, painted: false },
  doorHandles: { count: 2, color: CHROME },
  shirt: 0xc8553d,
  wheels: { width: 0.22, rim: 0.62, spokes: 12, spokeWidth: 0.14, spokeColor: 0xe8e2d0, inset: 0.17 },
  addDetails(kit) {
    const { plain, bothSides } = kit;
    carFace(kit, { lamps: 'round', at: 0.52, grille: [0.62, 0.15], bumper: CHROME, tail: 'round', hatch: [0.5, 0.84] });
    bonnetSeam(kit, [1.2, 2.12]);
    exhaust(kit, -0.5, 0.24);
    fuelFlap(kit, 0.9, -1.98, 0.05);
    // Wooden boards in a lighter frame, one for each panel
    const panels: [number, number][] = [
      [-1.05, -0.74],
      [-0.7, 0.1],
      [0.14, 0.96],
    ];
    sideStrips(kit, 0.62, 0.3, panels, 0x7d4a26);
    for (const y of [0.45, 0.79]) sideStrips(kit, y, 0.055, panels, 0xd9a866);
    bothSides((s) => {
      for (const z of [-1.03, -0.42, 0.42, 0.94])
        plain.add(pebble(0.045, 0.34, 0.05, 7), 0xd9a866, s * (kit.onSide(0.62, z) + 0.006), 0.62, z);
    });
    // Luggage: two suitcases, a rolled blanket and a teddy bear that wants to see something
    roofRack(kit, 1.58, 0.55, [-1.9, 0.2]);
    plain
      .soft(0xa8542f, 0.8, 0.24, 0.55, -0.08, 1.7, -1.5, 0.04)
      .box(0xe0b96a, 0.06, 0.25, 0.56, -0.3, 1.7, -1.5)
      .box(0xe0b96a, 0.06, 0.25, 0.56, 0.14, 1.7, -1.5)
      .soft(0x2f6f9f, 0.62, 0.2, 0.45, 0.05, 1.7, -0.86, 0.04)
      .add(new THREE.CylinderGeometry(0.12, 0.12, 0.9, 14), 0xc94f4f, 0, 1.79, -0.4, 0, 0, Math.PI / 2)
      .ball(0x8d5a34, 0.13, 0.2, 2.02, -0.84, 12)
      .ball(0x8d5a34, 0.1, 0.2, 2.19, -0.82, 12);
    for (const x of [0.13, 0.27])
      plain.ball(0x8d5a34, 0.04, x, 2.28, -0.83, 8).ball(BLACK, 0.014, x * 0.5 + 0.1, 2.21, -0.725, 6);
  },
};
