import { pebble } from '../loft';
import { BLACK, CHROME, PLASTIC } from './colors';
import {
  airIntake,
  bonnetSeam,
  bootSeam,
  exhaust,
  fuelFlap,
  headlamp,
  indicator,
  rearWiper,
  roofRack,
  sideStrips,
  tailLamp,
} from './parts';
import type { CarDefinition } from './types';

/** A family car with room for a dog, and much more engine than a family needs. */
export const estate: CarDefinition = {
  spec: {
    id: 'estate',
    name: 'Quick Quentin',
    blurb: 'Late for school? Never again.',
    price: 650,
    gears: [13, 22, 31, 40, 49, 57],
    reverse: 10,
    power: 10.8,
    grip: 15,
    length: 4.8,
    width: 1.96,
    wheelRadius: 0.36,
    mass: 1.5,
    offroad: false,
    engine: {
      cylinders: 5,
      idle: 850,
      redline: 7000,
      burble: 0.35,
      pipe: 1.6,
      open: 0.6,
      clatter: 0,
      pops: 0.8,
      volume: 0.85,
    },
    hoseHeight: 1.75,
    smokeHeight: 0.98,
    crash: { height: 0.7, damage: 0.042 },
    bonnetView: { height: 1.62, forward: 0.4 },
    chaseDistance: 1.05,
    defaultPaint: 0x7d8794,
  },
  body: {
    sill: 0.17,
    radius: 0.1,
    flare: 0.06,
    nose: 0.24,
    gaps: [-0.7, 0.16, 1.02],
    top: [
      [-2.4, 0.94],
      [-2.1, 1.0],
      [-0.6, 0.96],
      [0.9, 0.94],
      [1.6, 0.9],
      [2.15, 0.82],
      [2.4, 0.7],
    ],
    width: [
      [-2.4, 0.84],
      [-1.5, 0.93],
      [-0.1, 0.88],
      [1.45, 0.93],
      [2.4, 0.83],
    ],
  },
  cabin: {
    low: { back: -2.26, front: 1.16, w: 0.76 },
    high: { back: -1.78, front: 0.26, w: 0.6, y: 1.42 },
    crown: 0.05,
    windows: [
      [0.07, 0.34],
      [0.37, 0.61],
      [0.64, 0.93],
    ],
  },
  panels: { door: [0.16, 1.02], bonnet: [1.24, 2.16], boot: 'hatch' },
  archGap: 0.045,
  eyeLevel: 0.62,
  mirrors: { height: 0.12, painted: false },
  doorHandles: { count: 2, color: CHROME },
  shirt: 0xe9e4d8,
  wheels: { width: 0.28, rim: 0.74, spokes: 10, spokeWidth: 0.12, spokeColor: 0xcfd4da, inset: 0.17 },
  addDetails(kit) {
    const { plain, metal, painted, front, back, bothSides, numberPlate } = kit;
    // One big mouth with a net of steel
    metal.add(pebble(0.88, 0.34, 0.05, 5), 0x9aa1aa, 0, 0.45, front - 0.002);
    airIntake(kit, 0.82, 0.29, 0.45, front + 0.004);
    for (let i = -4; i <= 4; i++) plain.box(0x3a3d44, 0.008, 0.24, 0.014, i * 0.085, 0.45, front + 0.042);
    bothSides((s) => {
      // Eyes that look a little angry, with a line of light below them
      plain.add(pebble(0.36, 0.13, 0.12, 5), BLACK, s * 0.63, 0.63, front - 0.05, 0, s * 0.32);
      headlamp(kit, pebble(0.32, 0.075, 0.12, 5), 'slit', [s * 0.63, 0.645, front - 0.035], s * 0.32);
      headlamp(kit, pebble(0.32, 0.018, 0.11, 6), 'plain', [s * 0.63, 0.583, front - 0.03], s * 0.32);
      indicator(kit, pebble(0.02, 0.03, 0.1), [s * (kit.onSide(0.6, 1.0) + 0.002), 0.6, 1.9]);
      airIntake(kit, 0.3, 0.14, 0.33, front - 0.03, s * 0.64, s * 0.25);
      for (const x of [0.5, 0.64]) exhaust(kit, s * x, 0.27, 0.05);
      tailLamp(kit, pebble(0.36, 0.12, 0.08, 5), 'slit', [s * 0.6, 0.77, back - 0.002], -s * 0.12);
    });
    // A red line from one side to the other
    tailLamp(kit, pebble(0.9, 0.026, 0.05, 6), 'plain', [0, 0.77, back - 0.006]);
    plain.add(pebble(1.5, 0.16, 0.12, 6), PLASTIC, 0, 0.27, back + 0.01);
    for (let i = -2; i <= 2; i++) plain.box(BLACK, 0.02, 0.12, 0.12, i * 0.13, 0.25, back - 0.03);
    plain.add(pebble(1.56, 0.03, 0.2, 5), BLACK, 0, 0.17, front - 0.04);
    painted.add(pebble(1.12, 0.035, 0.26, 5), 0, 0, 1.44, -1.9, 0.1);
    sideStrips(
      kit,
      0.27,
      0.05,
      [
        [-0.68, 0.14],
        [0.18, 1.0],
      ],
      0x9aa1aa,
    );
    roofRack(kit, 1.42, 0.52, [-1.6, 0.1], 0x9aa1aa);
    bonnetSeam(kit, [1.24, 2.16]);
    bootSeam(kit, 0.44, 0.5, 0.9);
    rearWiper(kit, 1.03, back + 0.17, 0.75);
    fuelFlap(kit, 0.8, -1.95, 0.065);
    numberPlate(0.36, front + 0.06, 0);
    numberPlate(0.6, back - 0.025, Math.PI);
  },
};
