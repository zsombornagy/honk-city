import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME } from './colors';
import { airIntake, bonnetSeam, exhaust, fuelFlap, headlamp, indicator, tailLamp } from './parts';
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
  addDetails(kit) {
    const { plain, metal, painted, front, back, bothSides, numberPlate } = kit;
    bothSides((s) => {
      plain.add(pebble(0.38, 0.05, 0.33), BLACK, s * 0.55, 0.614, front - 0.26, 0.5, s * 0.45);
      headlamp(kit, pebble(0.34, 0.07, 0.3), 'slit', [s * 0.55, 0.632, front - 0.25], s * 0.45, 0.5);
      airIntake(kit, 0.22, 0.13, 0.27, front - 0.035, s * 0.54, s * 0.62);
      plain.add(pebble(0.54, 0.09, 0.05), BLACK, s * 0.44, 0.68, back + 0.012);
      tailLamp(kit, pebble(0.46, 0.05, 0.06), 'slit', [s * 0.42, 0.68, back]);
      indicator(kit, pebble(0.02, 0.03, 0.09), [s * (kit.onSide(0.62, 0.8) + 0.004), 0.62, 0.8]);
      // Air for the engine behind the doors, with fins
      plain.add(pebble(0.07, 0.24, 0.42, 4), BLACK, s * 0.92, 0.56, -0.86);
      for (let i = 0; i < 3; i++)
        plain.add(new THREE.BoxGeometry(0.02, 0.012, 0.36), 0x3a3d44, s * 0.965, 0.49 + i * 0.07, -0.86);
      // Side skirt
      plain.add(pebble(0.06, 0.05, 1.5, 8), BLACK, s * 0.88, 0.17, 0.02);
      metal.add(new THREE.TorusGeometry(0.075, 0.014, 10, 26), CHROME, s * 0.3, 0.32, back - 0.03);
      exhaust(kit, s * 0.3, 0.32, 0.065);
      plain.box(BLACK, 0.05, 0.24, 0.16, s * 0.62, 0.88, back + 0.24);
      painted.add(pebble(0.03, 0.17, 0.34, 8), 0, s * 0.88, 1.16, back + 0.18);
      // Vents in the bonnet
      for (let i = 0; i < 4; i++) {
        const z = 1.42 - i * 0.07;
        plain.add(
          new THREE.BoxGeometry(0.24, 0.008, 0.025),
          BLACK,
          s * 0.4,
          kit.onTop(0.4, z) + 0.003,
          z,
          0.1,
          s * 0.2,
        );
      }
    });
    painted.add(pebble(1.76, 0.045, 0.32, 5), 0, 0, 1.13, back + 0.19, 0.1);
    airIntake(kit, 0.7, 0.13, 0.25, front - 0.01);
    plain
      .box(BLACK, 1.5, 0.03, 0.3, 0, 0.13, front - 0.18)
      .add(pebble(1.08, 0.15, 0.04, 9), BLACK, 0, 0.5, back + 0.004);
    metal.add(pebble(0.09, 0.1, 0.02), 0xf2c230, 0, kit.onTop(0, front - 0.2) + 0.005, front - 0.2, -1.0);
    // Diffuser, and fins over the engine
    for (let i = -2; i <= 2; i++) plain.box(BLACK, 0.025, 0.12, 0.3, i * 0.18, 0.16, back + 0.12);
    for (let i = 0; i < 5; i++)
      plain.add(new THREE.BoxGeometry(0.75, 0.016, 0.05), BLACK, 0, 0.957 - i * 0.007, -1.66 - i * 0.085, 0.25);
    bonnetSeam(kit, [1.12, 1.9]);
    fuelFlap(kit, 0.7, -0.72, 0.06);
    // Two white stripes from nose to tail
    for (const s of [-1, 1])
      for (const [from, to] of [
        [1.02, 1.12],
        [1.13, 1.89],
        [1.91, 2.1],
      ]) {
        const n = 24,
          strip = new THREE.PlaneGeometry(0.16, 1, 4, n),
          at = strip.attributes.position;
        for (let i = 0; i < at.count; i++) {
          const z = from + (0.5 - at.getY(i)) * (to - from),
            x = s * 0.13 + at.getX(i);
          at.setXYZ(i, x, kit.onTop(Math.abs(x), z) + 0.007, z);
        }
        strip.computeVertexNormals();
        plain.add(strip, 0xf7f7f2);
      }
    numberPlate(0.5, back - 0.022, Math.PI);
  },
};
