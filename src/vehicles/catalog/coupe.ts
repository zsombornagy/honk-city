import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, LAMP } from './colors';
import { airIntake, bonnetSeam, bootSeam, exhaust, fuelFlap, headlamp, indicator, sideStrips, tailLamp } from './parts';
import type { CarDefinition } from './types';

/** A sporty car with a long bonnet that likes corners more than straight roads. */
export const coupe: CarDefinition = {
  spec: {
    id: 'coupe',
    name: 'Zippy Zoe',
    blurb: 'Left, right, left, wheee!',
    price: 950,
    gears: [14, 24, 34, 43, 52, 60],
    reverse: 10,
    power: 11.6,
    grip: 15.5,
    length: 4.7,
    width: 1.98,
    wheelRadius: 0.36,
    mass: 1.4,
    offroad: false,
    engine: {
      cylinders: 6,
      idle: 900,
      redline: 7800,
      burble: 0.15,
      pipe: 1.4,
      open: 0.75,
      clatter: 0,
      pops: 0.7,
      volume: 0.85,
    },
    hoseHeight: 1.7,
    smokeHeight: 0.98,
    crash: { height: 0.68, damage: 0.042 },
    bonnetView: { height: 1.56, forward: 0.35 },
    chaseDistance: 1.03,
    defaultPaint: 0x2f7fd6,
  },
  body: {
    sill: 0.15,
    radius: 0.1,
    flare: 0.065,
    nose: 0.26,
    gaps: [-0.62, 0.62],
    top: [
      [-2.35, 0.9],
      [-2.15, 0.97],
      [-1.4, 0.97],
      [-0.1, 0.89],
      [1.0, 0.92],
      [1.8, 0.86],
      [2.35, 0.7],
    ],
    width: [
      [-2.35, 0.84],
      [-1.45, 0.96],
      [-0.1, 0.87],
      [1.45, 0.94],
      [2.35, 0.82],
    ],
  },
  cabin: {
    low: { back: -1.88, front: 0.86, w: 0.75 },
    high: { back: -0.86, front: 0.0, w: 0.57, y: 1.36 },
    crown: 0.05,
    windows: [
      [0.14, 0.42],
      [0.46, 0.9],
    ],
  },
  panels: { door: [-0.62, 0.62], bonnet: [0.98, 2.12], boot: 'hatch' },
  archGap: 0.045,
  eyeLevel: 0.62,
  mirrors: { height: 0.12, painted: true },
  doorHandles: { count: 1, color: BLACK },
  shirt: 0xf2b134,
  wheels: { width: 0.3, rim: 0.74, spokes: 5, spokeWidth: 0.2, spokeColor: 0x2b2e34, inset: 0.17 },
  addDetails(kit) {
    const { plain, metal, painted, front, back, bothSides, numberPlate } = kit;
    // A wide grin: one low mouth with teeth that lean outwards
    plain.add(pebble(1.18, 0.2, 0.06, 5), BLACK, 0, 0.4, front + 0.006);
    for (let i = -6; i <= 6; i++)
      metal.add(new THREE.BoxGeometry(0.016, 0.16, 0.02), 0x9aa1aa, i * 0.082, 0.4, front + 0.04, 0, 0, -i * 0.05);
    bothSides((s) => {
      // Two eyes on each side with a ring of light around each
      plain.add(pebble(0.44, 0.17, 0.1, 5), 0x15171b, s * 0.56, 0.61, front - 0.045, 0, s * 0.28);
      for (const [x, z] of [
        [0.47, -0.02],
        [0.65, 0.032],
      ]) {
        const glass = new THREE.SphereGeometry(0.05, 18, 8, 0, 6.3, 0, 1.45).rotateX(Math.PI / 2).scale(1, 1, 0.45);
        headlamp(kit, glass, 'round', [s * x, 0.61, front - z + 0.012], s * 0.28);
        headlamp(
          kit,
          new THREE.TorusGeometry(0.067, 0.009, 8, 26),
          'plain',
          [s * x, 0.61, front - z + 0.018],
          s * 0.28,
          0,
          LAMP,
        );
      }
      indicator(kit, pebble(0.02, 0.035, 0.12), [s * (kit.onSide(0.58, 0.86) + 0.003), 0.58, 0.86]);
      airIntake(kit, 0.2, 0.2, 0.36, front - 0.05, s * 0.72, s * 0.35);
      // Lamps like a bent arm
      tailLamp(kit, pebble(0.4, 0.07, 0.07, 6), 'plain', [s * 0.56, 0.79, back - 0.004], -s * 0.1);
      tailLamp(kit, pebble(0.09, 0.16, 0.07, 6), 'plain', [s * 0.71, 0.71, back + 0.004], -s * 0.1);
      for (const x of [0.34, 0.48]) exhaust(kit, s * x, 0.25, 0.048);
      // Gills behind the front wheels
      for (let i = 0; i < 3; i++)
        plain.add(
          pebble(0.02, 0.12, 0.035, 5),
          BLACK,
          s * (kit.onSide(0.68, 0.72 + i * 0.06) + 0.003),
          0.68,
          0.72 + i * 0.06,
          0.3,
        );
      // Three stripes behind the door: strawberry, lemon and mint
      for (const [i, c] of [0xe8485a, 0xf6cf3f, 0x43c59e].entries())
        plain.add(
          pebble(0.012, 0.2, 0.05, 7),
          c,
          s * (kit.onSide(0.55, -0.72 - i * 0.07) + 0.004),
          0.55,
          -0.72 - i * 0.07,
          0.35,
        );
    });
    plain
      .add(pebble(1.4, 0.15, 0.12, 6), 0x15171b, 0, 0.25, back + 0.02)
      .add(pebble(1.6, 0.028, 0.24, 5), BLACK, 0, 0.14, front - 0.06);
    painted.add(pebble(1.42, 0.035, 0.16, 5), 0, 0, 0.995, back + 0.1, 0.25);
    // The bonnet has a bump because the engine stands upright
    painted.add(pebble(0.46, 0.07, 0.9, 3), 0, 0, 0.895, 1.5, 0.09);
    sideStrips(kit, 0.22, 0.05, [[-0.6, 0.6]]);
    bonnetSeam(kit, [0.98, 2.12]);
    bootSeam(kit, 0.42, 0.55, 0.86);
    fuelFlap(kit, 0.76, -1.75, 0.06);
    numberPlate(0.26, front + 0.05, 0);
    numberPlate(0.6, back - 0.015, Math.PI);
  },
};
