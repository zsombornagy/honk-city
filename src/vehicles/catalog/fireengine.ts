import * as THREE from 'three';
import { GLASS, PAINT, pebble } from '../loft';
import { BLACK, CHROME, PLASTIC } from './colors';
import { beacon, bonnetSeam, exhaust, sideStrips } from './parts';
import { truckTrim } from './truckTrim';
import type { CarDefinition } from './types';

/** An old fire engine with ladder, hoses and a bell. */
export const fireengine: CarDefinition = {
  spec: {
    id: 'fireengine',
    name: 'Captain Splash',
    blurb: 'Red, loud and full of water.',
    price: 550,
    gears: [9, 15, 21, 28, 35, 42],
    reverse: 8,
    power: 8.2,
    grip: 12,
    length: 6.4,
    width: 2.35,
    wheelRadius: 0.48,
    mass: 3.2,
    offroad: false,
    engine: {
      cylinders: 6,
      idle: 640,
      redline: 3800,
      burble: 0.3,
      pipe: 2.4,
      open: 0.45,
      clatter: 0.7,
      pops: 0,
      volume: 0.95,
    },
    hoseHeight: 2.9,
    smokeHeight: 1.5,
    crash: { height: 1, damage: 0.026 },
    bonnetView: { height: 2.4, forward: 1.3 },
    chaseDistance: 1.45,
    defaultPaint: 0xd8261c,
  },
  body: {
    sill: 0.4,
    radius: 0.1,
    flare: 0.05,
    nose: 0.2,
    trim: true,
    gaps: [0.3, 1.14],
    top: [
      [-3.2, 2.08],
      [-3.05, 2.12],
      [0.9, 2.14],
      [1.08, 2.05],
      [1.5, 1.44],
      [1.9, 1.36],
      [2.9, 1.3],
      [3.2, 1.12],
    ],
    width: [
      [-3.2, 1.05],
      [-2, 1.08],
      [1.2, 1.06],
      [2.05, 1.0],
      [3.2, 0.86],
    ],
    cover: (z, across) => (z > 1.12 && z < 1.44 && across < 0.95 ? GLASS : PAINT),
    window: [0.44, 1.04, 1.42, 1.9],
  },
  panels: { door: [0.3, 1.14], bonnet: [1.62, 3.0], boot: 'hatch' },
  archGap: 0.07,
  eyeLevel: 0.6,
  mirrors: { height: 0.3, painted: false, at: [1.66, 1.2] },
  doorHandles: { count: 1, color: CHROME, y: 1.3 },
  shirt: 0x2b3042,
  wheels: { width: 0.28, rim: 0.58, spokes: 8, spokeWidth: 0.24, spokeColor: 0xe8ebef, inset: 0.22 },
  seat: { eye: [0.5, 1.72, 0.56], cowl: 1.5, cowlY: 1.42, half: 1.0, roof: 2.06, header: 1.1, belt: 1.42 },
  addDetails(kit) {
    const { plain, metal, back, bothSides } = kit;
    truckTrim(kit, { grille: 0.4, raise: 0.1, bumpers: CHROME });
    bonnetSeam(kit, [1.62, 3.0]);
    sideStrips(
      kit,
      1.24,
      0.12,
      [
        [-3.0, 0.28],
        [0.32, 1.12],
        [1.16, 1.5],
      ],
      0xf7f7f2,
    );
    sideStrips(
      kit,
      1.24,
      0.03,
      [
        [-3.0, 0.28],
        [0.32, 1.12],
      ],
      0xffc93c,
    );
    bothSides((s) => {
      // Shutters with everything behind them, and a hose on its reel
      for (const [from, to] of [
        [-2.95, -1.7],
        [-1.58, -0.85],
      ]) {
        const z = (from + to) / 2;
        plain.add(pebble(0.03, 0.62, to - from + 0.06, 9), BLACK, s * kit.onSide(1.68, z), 1.68, z);
        for (let i = 0; i < 9; i++)
          metal.box(0xc9ced5, 0.035, 0.052, to - from, s * (kit.onSide(1.68, z) + 0.002), 1.4 + i * 0.063, z);
        metal.box(CHROME, 0.05, 0.025, 0.3, s * (kit.onSide(1.68, z) + 0.01), 1.44, z);
      }
      plain.add(
        new THREE.CylinderGeometry(0.33, 0.33, 0.04, 26),
        BLACK,
        s * kit.onSide(1.68, -0.3),
        1.68,
        -0.3,
        0,
        0,
        Math.PI / 2,
      );
      for (const r of [0.13, 0.19, 0.25])
        plain.add(
          new THREE.TorusGeometry(r, 0.032, 8, 26),
          0xe8d9b0,
          s * (kit.onSide(1.68, -0.3) + 0.03),
          1.68,
          -0.3,
          0,
          Math.PI / 2,
        );
      metal.add(
        new THREE.CylinderGeometry(0.07, 0.07, 0.09, 14),
        CHROME,
        s * (kit.onSide(1.68, -0.3) + 0.03),
        1.68,
        -0.3,
        0,
        0,
        Math.PI / 2,
      );
      // Taps and gauges between the wheels
      for (const z of [-0.9, -0.62, -0.34])
        metal.add(
          new THREE.CylinderGeometry(0.07, 0.07, 0.1, 14),
          0xffc93c,
          s * (kit.onSide(0.86, z) + 0.03),
          0.86,
          z,
          0,
          0,
          Math.PI / 2,
        );
      metal.box(CHROME, 0.2, 0.04, 2.2, s * 1.05, 0.42, 0);
      beacon(kit, 0x3f8cff, s * 0.72, 2.2, 0.62, 0.12);
      beacon(kit, 0x3f8cff, s * 0.8, 2.16, -2.95, 0.1);
      // The ladder: two parts, one on the other
      metal.box(0xdfe4ea, 0.05, 0.11, 4.1, s * 0.36, 2.42, -1.0).box(0xdfe4ea, 0.04, 0.09, 3.5, s * 0.26, 2.56, -1.0);
    });
    for (let i = 0; i < 13; i++) {
      metal.add(
        new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8),
        0xdfe4ea,
        0,
        2.47,
        -2.92 + i * 0.32,
        0,
        0,
        Math.PI / 2,
      );
      if (i < 11)
        metal.add(
          new THREE.CylinderGeometry(0.015, 0.015, 0.52, 8),
          0xdfe4ea,
          0,
          2.6,
          -2.6 + i * 0.32,
          0,
          0,
          Math.PI / 2,
        );
    }
    plain
      .add(new THREE.CylinderGeometry(0.42, 0.5, 0.2, 24), PLASTIC, 0, 2.24, -2.5)
      .box(PLASTIC, 0.9, 0.24, 0.1, 0, 2.18, 0.2);
    // The bell
    metal
      .add(new THREE.SphereGeometry(0.13, 18, 10, 0, 6.3, 0, 1.6), 0xf2c230, -0.5, 1.58, 1.72)
      .add(new THREE.CylinderGeometry(0.135, 0.165, 0.07, 18), 0xf2c230, -0.5, 1.545, 1.72)
      .box(CHROME, 0.03, 0.14, 0.03, -0.5, 1.4, 1.72);
    // Shutter at the back
    for (let i = 0; i < 12; i++) metal.box(0xc9ced5, 1.0, 0.055, 0.03, 0, 1.08 + i * 0.066, back - 0.008);
    exhaust(kit, -0.7, 0.4, 0.045);
  },
};
