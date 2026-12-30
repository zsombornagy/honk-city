import * as THREE from 'three';
import { pebble } from '../loft';
import { CHROME } from './colors';
import { airIntake, bonnetSeam, bootSeam, exhaust, fuelFlap, headlamp, indicator, sideStrips, tailLamp } from './parts';
import type { CarDefinition } from './types';

/** A big quiet saloon for important people, with chrome on everything that can carry it. */
export const baron: CarDefinition = {
  spec: {
    id: 'baron',
    name: 'Baron Bling',
    blurb: 'Please wipe your shoes first.',
    price: 850,
    gears: [12, 21, 30, 39, 48, 56],
    reverse: 9,
    power: 10,
    grip: 13.5,
    length: 5.2,
    width: 2,
    wheelRadius: 0.37,
    mass: 2,
    offroad: false,
    engine: {
      cylinders: 12,
      idle: 600,
      redline: 6200,
      burble: 0.1,
      pipe: 2.2,
      open: 0.15,
      clatter: 0,
      pops: 0,
      volume: 0.65,
    },
    hoseHeight: 1.8,
    smokeHeight: 1.05,
    crash: { height: 0.75, damage: 0.036 },
    bonnetView: { height: 1.75, forward: 0.35 },
    chaseDistance: 1.1,
    defaultPaint: 0x1d2430,
  },
  body: {
    sill: 0.2,
    radius: 0.13,
    flare: 0.045,
    nose: 0.18,
    gaps: [-0.78, 0.14, 1.0],
    top: [
      [-2.6, 0.9],
      [-2.2, 1.0],
      [-1.5, 1.03],
      [0.9, 1.0],
      [1.7, 0.98],
      [2.35, 0.92],
      [2.6, 0.82],
    ],
    width: [
      [-2.6, 0.82],
      [-1.6, 0.91],
      [0, 0.9],
      [1.6, 0.91],
      [2.6, 0.83],
    ],
  },
  cabin: {
    low: { back: -1.86, front: 1.12, w: 0.78 },
    high: { back: -1.05, front: 0.26, w: 0.62, y: 1.5 },
    crown: 0.07,
    windows: [
      [0.1, 0.38],
      [0.41, 0.62],
      [0.65, 0.92],
    ],
  },
  panels: { door: [0.14, 1.0], bonnet: [1.22, 2.36], boot: 'hatch' },
  archGap: 0.05,
  eyeLevel: 0.62,
  mirrors: { height: 0.13, painted: true },
  doorHandles: { count: 2, color: CHROME },
  shirt: 0x20242c,
  wheels: { width: 0.27, rim: 0.72, spokes: 16, spokeWidth: 0.09, spokeColor: 0xe3e6ea, inset: 0.17 },
  addDetails(kit) {
    const { plain, metal, front, back, bothSides, numberPlate } = kit;
    // The front of a small palace: columns between two beams
    metal.add(pebble(0.78, 0.42, 0.08, 4), CHROME, 0, 0.66, front + 0.0);
    plain.add(pebble(0.68, 0.33, 0.09, 5), 0x0b0c0e, 0, 0.655, front + 0.008);
    for (let i = -5; i <= 5; i++) metal.box(CHROME, 0.022, 0.31, 0.03, i * 0.058, 0.655, front + 0.05);
    // On the bonnet a little crown shows the way
    const crown = kit.onTop(0, front - 0.26);
    metal
      .add(new THREE.CylinderGeometry(0.035, 0.028, 0.03, 16), CHROME, 0, crown + 0.012, front - 0.26)
      .add(new THREE.CylinderGeometry(0.05, 0.036, 0.035, 5), 0xe5b53c, 0, crown + 0.045, front - 0.26);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      metal.add(
        new THREE.ConeGeometry(0.012, 0.045, 6),
        0xe5b53c,
        Math.sin(a) * 0.041,
        crown + 0.08,
        front - 0.26 + Math.cos(a) * 0.041,
      );
    }
    bothSides((s) => {
      // Two eyes on each side, a big one and a small one, in one frame
      for (const [x, r, z] of [
        [0.68, 0.115, 0.05],
        [0.49, 0.085, 0.005],
      ]) {
        const glass = new THREE.SphereGeometry(r, 22, 10, 0, 6.3, 0, 1.45).rotateX(Math.PI / 2).scale(1, 1.12, 0.45);
        headlamp(kit, glass, 'round', [s * x, 0.68, front - z], s * 0.25);
        metal.add(
          new THREE.TorusGeometry(r, 0.013, 8, 26).scale(1, 1.12, 1),
          CHROME,
          s * x,
          0.68,
          front - z + 0.018,
          0,
          s * 0.25,
        );
      }
      indicator(kit, pebble(0.18, 0.04, 0.05), [s * 0.64, 0.51, front - 0.015], s * 0.25);
      metal.add(pebble(0.24, 0.3, 0.05, 5), CHROME, s * 0.62, 0.77, back + 0.006, 0, -s * 0.1);
      tailLamp(kit, pebble(0.21, 0.27, 0.07, 5), 'tall', [s * 0.62, 0.77, back - 0.006], -s * 0.1);
      metal.add(pebble(0.26, 0.09, 0.09, 5), CHROME, s * 0.56, 0.3, back - 0.01);
      exhaust(kit, s * 0.56, 0.3, 0.04);
      // Curtains, because nobody should see who is in there
      for (let i = 0; i < 5; i++) plain.box(0x7a1f35, 0.012, 0.23, 0.035, s * 0.63, 1.22, -0.72 - i * 0.045);
    });
    for (const y of [0.34, 0.92])
      sideStrips(
        kit,
        y,
        y < 0.5 ? 0.06 : 0.022,
        [
          [-0.76, 0.12],
          [0.16, 0.98],
          [-1.12, -0.8],
        ],
        CHROME,
      );
    metal
      .add(pebble(1.7, 0.1, 0.16, 5), CHROME, 0, 0.35, front + 0.02)
      .add(pebble(1.7, 0.1, 0.16, 5), CHROME, 0, 0.42, back - 0.02)
      .add(pebble(0.8, 0.03, 0.03), CHROME, 0, 0.88, back + 0.004);
    airIntake(kit, 1.0, 0.08, 0.255, front - 0.01);
    bonnetSeam(kit, [1.22, 2.36]);
    bootSeam(kit, 0.46, 0.52, 0.86);
    fuelFlap(kit, 0.84, -1.95, 0.065);
    numberPlate(0.35, front + 0.11, 0);
    numberPlate(0.68, back - 0.015, Math.PI);
  },
};
