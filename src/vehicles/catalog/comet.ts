import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK } from './colors';
import { airIntake, bonnetSeam, exhaust, headlamp, indicator, sideStrips, tailLamp, topStripes } from './parts';
import type { CarDefinition } from './types';

/** A racing car for the long races at night: flat, wide, and faster than anything else. */
export const comet: CarDefinition = {
  spec: {
    id: 'comet',
    name: 'Night Comet',
    blurb: 'Blink, and it is gone.',
    price: 1200,
    gears: [15, 25, 36, 46, 56, 65],
    reverse: 11,
    power: 13,
    grip: 17,
    length: 4.6,
    width: 2.05,
    wheelRadius: 0.35,
    mass: 1.1,
    offroad: false,
    engine: {
      cylinders: 10,
      idle: 1200,
      redline: 9200,
      burble: 0,
      pipe: 1,
      open: 1,
      clatter: 0,
      pops: 0.6,
      volume: 0.85,
    },
    hoseHeight: 1.7,
    smokeHeight: 0.95,
    crash: { height: 0.6, damage: 0.044 },
    bonnetView: { height: 1.3, forward: 0.4 },
    chaseDistance: 1.02,
    defaultPaint: 0x2447c8,
  },
  body: {
    sill: 0.1,
    radius: 0.09,
    flare: 0.04,
    nose: 0.5,
    gaps: [-0.45, 0.52],
    top: [
      [-2.3, 0.78],
      [-1.9, 0.88],
      [-1.4, 0.88],
      [-0.4, 0.74],
      [0.6, 0.7],
      [1.42, 0.86],
      [1.85, 0.7],
      [2.3, 0.34],
    ],
    width: [
      [-2.3, 0.94],
      [-1.4, 0.98],
      [-0.2, 0.88],
      [1.4, 0.97],
      [2.3, 0.84],
    ],
  },
  cabin: {
    low: { back: -1.7, front: 0.98, w: 0.6 },
    high: { back: -0.62, front: 0.1, w: 0.47, y: 1.19 },
    crown: 0.06,
    windows: [
      [0.05, 0.6],
      [0.66, 0.82],
    ],
  },
  panels: { door: [-0.45, 0.52], bonnet: [1.06, 1.86], boot: 'wing' },
  archGap: 0.04,
  eyeLevel: 0.64,
  mirrors: { height: 0.1, painted: true },
  doorHandles: { count: 0, color: BLACK },
  shirt: 0xf2553d,
  wheels: { width: 0.32, rim: 0.74, spokes: 7, spokeWidth: 0.13, spokeColor: 0xf2c230, inset: 0.18 },
  addDetails(kit) {
    const { plain, painted, front, back, axles, bothSides, numberPlate } = kit;
    const LIME = 0xc8f23a;
    bothSides((s) => {
      plain.add(pebble(0.3, 0.06, 0.36, 4), BLACK, s * 0.62, 0.55, front - 0.3, 0.6, s * 0.35);
      for (const z of [0.2, 0.32])
        headlamp(kit, pebble(0.25, 0.05, 0.1), 'slit', [s * 0.62, 0.38 + z * 0.55, front - z], s * 0.35, 0.6, 0xf4fbd0);
      indicator(kit, pebble(0.02, 0.03, 0.09), [s * (kit.onSide(0.55, 0.85) + 0.004), 0.55, 0.85]);
      tailLamp(kit, pebble(0.05, 0.3, 0.06, 5), 'plain', [s * 0.72, 0.5, back + 0.002]);
      tailLamp(kit, pebble(0.4, 0.04, 0.05), 'slit', [s * 0.48, 0.66, back]);
      // Small wings at the front corners, and openings above the wheels
      plain
        .add(pebble(0.03, 0.16, 0.3, 6), BLACK, s * 0.82, 0.22, front - 0.24)
        .add(pebble(0.36, 0.02, 0.16, 5), BLACK, s * 0.66, 0.24, front - 0.06, -0.2);
      for (const wheel of axles)
        for (let i = 0; i < 5; i++) {
          const z = wheel - 0.14 + i * 0.07;
          plain.add(new THREE.BoxGeometry(0.22, 0.01, 0.028), BLACK, s * 0.78, kit.onTop(0.78, z) + 0.004, z);
        }
      // Air for the engine, and a number that everybody can read from far away
      plain.add(pebble(0.08, 0.26, 0.4, 4), BLACK, s * 0.9, 0.42, -0.82);
      plain.add(
        new THREE.CylinderGeometry(0.21, 0.21, 0.012, 28),
        0xf7f7f2,
        s * (kit.onSide(0.44, 0.05) + 0.012),
        0.44,
        0.05,
        0,
        0,
        Math.PI / 2,
      );
      plain.box(BLACK, 0.026, 0.25, 0.045, s * (kit.onSide(0.44, 0.05) + 0.009), 0.315, 0.05);
      sideStrips(kit, 0.2, 0.04, [[-0.43, 0.5]], LIME);
      // Big wing on two swan necks
      plain.box(BLACK, 0.03, 0.42, 0.26, s * 0.42, 0.8, back + 0.2);
      plain.add(pebble(0.025, 0.24, 0.42, 7), LIME, s * 0.95, 1.2, back + 0.14);
      exhaust(kit, s * 0.16, 0.42, 0.055);
    });
    painted.add(pebble(1.9, 0.04, 0.34, 5), 0, 0, 1.24, back + 0.14, 0.14);
    plain.add(pebble(1.86, 0.025, 0.12, 5), LIME, 0, 1.3, back - 0.03, 0.4);
    // A fin like the one of a shark keeps it straight
    painted.add(pebble(0.035, 0.42, 1.0, 3), 0, 0, 1.06, -1.28, -0.12);
    airIntake(kit, 0.9, 0.09, 0.2, front - 0.02);
    plain.box(BLACK, 1.66, 0.025, 0.34, 0, 0.08, front - 0.14);
    for (let i = -4; i <= 4; i++) plain.box(BLACK, 0.02, 0.16, 0.34, i * 0.17, 0.1, back + 0.12);
    topStripes(
      kit,
      0.2,
      0.1,
      [
        [1.07, 1.85],
        [1.88, 2.2],
      ],
      LIME,
    );
    // It breathes through a hole in the roof
    painted.add(pebble(0.34, 0.16, 0.6, 3), 0, 0, 1.26, -0.45);
    plain.add(pebble(0.25, 0.1, 0.05, 5), 0x0b0c0e, 0, 1.275, -0.17);
    bonnetSeam(kit, [1.06, 1.86]);
    numberPlate(0.5, back - 0.03, Math.PI);
  },
};
