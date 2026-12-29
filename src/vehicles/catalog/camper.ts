import * as THREE from 'three';
import { GLASS, PAINT, pebble } from '../loft';
import { BLACK, CHROME, PLASTIC } from './colors';
import { bonnetSeam, bootSeam, exhaust, fuelFlap, headlamp, indicator, sidePanes, sideStrips, tailLamp } from './parts';
import type { CarDefinition } from './types';

/** A holiday on wheels, with boards for the sea. */
export const camper: CarDefinition = {
  spec: {
    id: 'camper',
    name: 'Snoozy',
    blurb: 'Home is where you park it.',
    price: 240,
    gears: [8, 13, 19, 25, 31, 36],
    reverse: 8,
    power: 6.4,
    grip: 10.5,
    length: 4.5,
    width: 2,
    wheelRadius: 0.35,
    mass: 1.6,
    offroad: false,
    engine: {
      cylinders: 4,
      idle: 850,
      redline: 4600,
      burble: 0.15,
      pipe: 1.4,
      open: 0.35,
      clatter: 0.5,
      pops: 0.4,
      volume: 0.85,
    },
    hoseHeight: 2.6,
    smokeHeight: 1,
    crash: { height: 0.72, damage: 0.042 },
    bonnetView: { height: 2.15, forward: 1.35 },
    chaseDistance: 1.12,
    defaultPaint: 0x4fb8b0,
  },
  body: {
    sill: 0.27,
    radius: 0.2,
    flare: 0.03,
    nose: 0.3,
    gaps: [0.5, 1.26],
    top: [
      [-2.25, 1.9],
      [-2.0, 2.0],
      [1.0, 2.02],
      [1.2, 1.94],
      [1.72, 1.2],
      [1.95, 1.1],
      [2.25, 0.96],
    ],
    width: [
      [-2.25, 0.93],
      [0, 0.97],
      [1.4, 0.96],
      [2.25, 0.88],
    ],
    cover: (z, across) => (z > 1.26 && z < 1.66 && across < 0.94 ? GLASS : PAINT),
    window: [0.66, 1.18, 1.22, 1.72],
  },
  panels: { door: [0.5, 1.26], bonnet: [1.78, 2.18], boot: 'hatch' },
  archGap: 0.06,
  eyeLevel: 0.6,
  mirrors: { height: 0.2, painted: false, at: [1.36, 1.3] },
  doorHandles: { count: 1, color: CHROME, y: 1.08 },
  shirt: 0xffa24a,
  wheels: { width: 0.22, rim: 0.6, spokes: 8, spokeWidth: 0.24, spokeColor: 0xf6f2e6, inset: 0.18 },
  seat: { eye: [0.42, 1.56, 0.72], cowl: 1.72, cowlY: 1.2, half: 0.92, roof: 1.94, header: 1.22, belt: 1.18 },
  addDetails(kit) {
    const { plain, metal, front, back, bothSides, numberPlate } = kit;
    const CREAM = 0xf6f2e6;
    // Cream around the belt, and a nose that smiles
    sideStrips(
      kit,
      1.06,
      0.07,
      [
        [-2.0, 0.48],
        [0.52, 1.24],
        [1.28, 1.9],
      ],
      CHROME,
    );
    sideStrips(
      kit,
      0.96,
      0.1,
      [
        [-2.0, 0.48],
        [0.52, 1.24],
        [1.28, 1.8],
      ],
      CREAM,
    );
    bothSides((s) => {
      metal.add(new THREE.TorusGeometry(0.13, 0.02, 8, 26), CHROME, s * 0.56, 0.72, front - 0.02, 0, s * 0.25);
      const glass = new THREE.SphereGeometry(0.125, 22, 10, 0, 6.3, 0, 1.45).rotateX(Math.PI / 2).scale(1, 1, 0.4);
      headlamp(kit, glass, 'round', [s * 0.56, 0.72, front - 0.04], s * 0.25);
      indicator(kit, pebble(0.12, 0.05, 0.05), [s * 0.56, 0.53, front - 0.03], s * 0.25);
      metal.add(pebble(0.13, 0.3, 0.04, 4), CHROME, s * 0.66, 0.78, back + 0.01);
      tailLamp(kit, pebble(0.1, 0.27, 0.06, 4), 'tall', [s * 0.66, 0.78, back - 0.004]);
    });
    // An arc from lamp to lamp, and five slits for air below it
    metal.add(new THREE.TorusGeometry(0.36, 0.022, 8, 30, 1.9), CREAM, 0, 0.98, front + 0.008, 0, 0, Math.PI + 0.62);
    for (let i = 0; i < 3; i++)
      plain.add(pebble(0.34 - i * 0.05, 0.022, 0.03, 4), BLACK, 0, 0.8 - i * 0.05, front + 0.004);
    sidePanes(kit, 1.47, 0.46, [
      [-1.92, -1.2],
      [-1.08, -0.36],
      [-0.24, 0.42],
    ]);
    plain.add(pebble(1.1, 0.46, 0.03, 8), BLACK, 0, 1.42, back - 0.002);
    metal.add(pebble(1.02, 0.39, 0.036, 8), 0x20303c, 0, 1.42, back - 0.002);
    // Bumpers, and a roof that can be lifted for the bed
    metal
      .add(pebble(1.66, 0.13, 0.14, 6), CREAM, 0, 0.4, front + 0.02)
      .add(pebble(1.7, 0.13, 0.14, 6), CREAM, 0, 0.4, back - 0.02);
    plain.add(pebble(1.35, 0.17, 2.3, 6), CREAM, 0, 2.09, -0.75);
    // Two boards for the waves
    for (const [x, c, d] of [
      [-0.3, 0xff7043, 0xffffff],
      [0.3, 0xffd54a, 0x2f7fb8],
    ] as const) {
      plain.add(pebble(0.44, 0.06, 2.5, 2), c, x, 2.27, -0.7).add(pebble(0.07, 0.064, 2.3, 2), d, x, 2.272, -0.7);
      plain.add(new THREE.ConeGeometry(0.09, 0.18, 4).scale(0.2, 1, 1), BLACK, x, 2.36, -1.72);
    }
    for (const z of [-1.4, 0]) plain.box(PLASTIC, 1.3, 0.05, 0.06, 0, 2.18, z);
    bonnetSeam(kit, [1.78, 2.18]);
    bootSeam(kit, 0.56, 0.56, 1.1);
    exhaust(kit, 0.5, 0.26);
    fuelFlap(kit, 0.72, -1.95);
    numberPlate(0.4, front + 0.1, 0);
    numberPlate(0.62, back - 0.02, Math.PI);
  },
};
