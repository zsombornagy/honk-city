import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME, PLASTIC } from './colors';
import { airIntake, bonnetSeam, exhaust, fuelFlap, headlamp, indicator, roofRack, sideStrips, tailLamp } from './parts';
import type { CarDefinition } from './types';

/** An off-roader drawn with a ruler. Its spare wheel rides on the back door. */
export const boxy: CarDefinition = {
  spec: {
    id: 'boxy',
    name: 'Boxy Boris',
    blurb: 'He was a fridge once.',
    price: 750,
    gears: [11, 19, 27, 35, 43, 50],
    reverse: 10,
    power: 10.2,
    grip: 13,
    length: 4.6,
    width: 2.06,
    wheelRadius: 0.44,
    mass: 2.3,
    offroad: true,
    engine: {
      cylinders: 8,
      idle: 650,
      redline: 6000,
      burble: 0.8,
      pipe: 1.3,
      open: 0.8,
      clatter: 0,
      pops: 0.5,
      volume: 0.9,
    },
    hoseHeight: 2.3,
    smokeHeight: 1.35,
    crash: { height: 0.95, damage: 0.03 },
    bonnetView: { height: 2.25, forward: 0.35 },
    chaseDistance: 1.14,
    defaultPaint: 0x5c6b4a,
  },
  body: {
    sill: 0.42,
    radius: 0.045,
    flare: 0.02,
    nose: 0.06,
    gaps: [-0.66, 0.1, 0.86],
    top: [
      [-2.3, 1.27],
      [0.9, 1.27],
      [1.05, 1.25],
      [2.3, 1.22],
    ],
    width: [
      [-2.3, 0.88],
      [0.9, 0.89],
      [2.3, 0.87],
    ],
  },
  cabin: {
    low: { back: -2.24, front: 0.98, w: 0.85 },
    high: { back: -2.16, front: 0.76, w: 0.79, y: 1.98 },
    crown: 0.03,
    windows: [
      [0.05, 0.44],
      [0.48, 0.69],
      [0.72, 0.96],
    ],
  },
  panels: { door: [0.1, 0.86], bonnet: [1.1, 2.2], boot: 'hatch' },
  archGap: 0.07,
  eyeLevel: 0.6,
  mirrors: { height: 0.16, painted: false },
  doorHandles: { count: 2, color: BLACK },
  shirt: 0xd8a13a,
  wheels: { width: 0.32, rim: 0.66, spokes: 5, spokeWidth: 0.26, spokeColor: 0x2a2d33, inset: 0.1 },
  addDetails(kit) {
    const { plain, metal, painted, front, back, axles, bothSides, numberPlate } = kit;
    // A garden fence between two round eyes
    plain.add(pebble(1.58, 0.36, 0.05, 6), BLACK, 0, 0.98, front - 0.004);
    for (let i = 0; i < 5; i++) painted.box(0, 0.74, 0.03, 0.04, 0, 0.85 + i * 0.064, front + 0.02);
    bothSides((s) => {
      const glass = new THREE.SphereGeometry(0.135, 24, 10, 0, 6.3, 0, 1.45).rotateX(Math.PI / 2).scale(1, 1, 0.4);
      headlamp(kit, glass, 'round', [s * 0.6, 0.98, front + 0.014]);
      metal.add(new THREE.TorusGeometry(0.138, 0.016, 8, 28), CHROME, s * 0.6, 0.98, front + 0.028);
      // Indicators stand on the wings like two loaves of bread
      plain.add(pebble(0.13, 0.05, 0.24, 4), BLACK, s * 0.72, 1.245, front - 0.24);
      indicator(kit, pebble(0.11, 0.075, 0.2, 3), [s * 0.72, 1.28, front - 0.24]);
      // Wide lips over the wheels, and a step between them
      for (const z of axles)
        plain.add(
          new THREE.TorusGeometry(0.55, 0.05, 6, 22, Math.PI).rotateY(Math.PI / 2).scale(1.5, 1, 1),
          PLASTIC,
          s * (kit.onSide(0.7, z) + 0.02),
          0.46,
          z,
        );
      plain.box(PLASTIC, 0.16, 0.05, 1.7, s * 0.93, 0.4, 0);
      metal.add(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 12), CHROME, s * 0.86, 0.33, -0.2, Math.PI / 2);
      tailLamp(kit, pebble(0.13, 0.26, 0.06, 6), 'tall', [s * 0.78, 0.86, back - 0.008]);
      for (const y of [1.08, 1.2]) metal.add(new THREE.CylinderGeometry(0.02, 0.02, 0.09, 8), BLACK, s * 0.9, y, 0.88);
      exhaust(kit, s * 0.5, 0.42, 0.045);
      metal.add(new THREE.TorusGeometry(0.05, 0.016, 8, 16), 0xc0392b, s * 0.55, 0.5, front + 0.13, 0, Math.PI / 2);
    });
    sideStrips(kit, 0.78, 0.09, [
      [-1.0, -0.68],
      [-0.64, 0.08],
      [0.12, 0.84],
      [0.88, 1.0],
    ]);
    plain
      .add(pebble(1.86, 0.2, 0.2, 7), PLASTIC, 0, 0.55, front + 0.04)
      .add(pebble(1.86, 0.16, 0.16, 7), PLASTIC, 0, 0.55, back - 0.03);
    airIntake(kit, 0.9, 0.09, 0.56, front + 0.12);
    // The spare wheel in a tin, with a face so that nobody drives too close
    painted.add(new THREE.CylinderGeometry(0.4, 0.4, 0.2, 32), 0, 0.12, 1.12, back - 0.1, Math.PI / 2);
    metal.add(new THREE.TorusGeometry(0.4, 0.016, 8, 36), CHROME, 0.12, 1.12, back - 0.2);
    for (const x of [-0.13, 0.13])
      plain.add(new THREE.SphereGeometry(0.036, 10, 8).scale(1, 1.4, 0.3), BLACK, 0.12 + x, 1.2, back - 0.202);
    plain.add(
      new THREE.TorusGeometry(0.17, 0.016, 6, 20, Math.PI * 0.8).rotateZ(Math.PI * 1.1),
      BLACK,
      0.12,
      1.12,
      back - 0.203,
    );
    roofRack(kit, 2.02, 0.68, [-1.95, 0.3], BLACK);
    bonnetSeam(kit, [1.1, 2.2]);
    fuelFlap(kit, 1.08, -1.95, 0.075);
    numberPlate(0.55, front + 0.175, 0);
    numberPlate(0.55, back - 0.12, Math.PI);
  },
};
