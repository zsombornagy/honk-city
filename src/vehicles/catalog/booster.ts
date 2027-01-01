import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME } from './colors';
import { airIntake, bonnetSeam, headlamp, indicator, sideStrips, tailLamp, topStripes } from './parts';
import type { CarDefinition } from './types';

/** Somebody has found a jet engine and looked for a car to go with it. */
export const booster: CarDefinition = {
  spec: {
    id: 'booster',
    name: 'Jet Jennifer',
    blurb: 'The car is only there to hold the engine.',
    price: 1800,
    gears: [18, 32, 46, 59, 71, 82],
    reverse: 10,
    power: 16.5,
    grip: 17.5,
    air: 0.5,
    length: 4.7,
    width: 2.06,
    wheelRadius: 0.37,
    mass: 1.35,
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
      volume: 0.9,
    },
    hoseHeight: 1.8,
    smokeHeight: 1.05,
    crash: { height: 0.62, damage: 0.042 },
    bonnetView: { height: 1.4, forward: 0.4 },
    chaseDistance: 1.08,
    defaultPaint: 0xff5a1f,
  },
  body: {
    sill: 0.14,
    radius: 0.11,
    flare: 0.06,
    nose: 0.42,
    gaps: [-0.4, 0.58],
    top: [
      [-2.35, 0.8],
      [-2.0, 0.88],
      [-1.2, 0.9],
      [-0.3, 0.82],
      [0.7, 0.78],
      [1.45, 0.86],
      [1.9, 0.7],
      [2.35, 0.4],
    ],
    width: [
      [-2.35, 0.9],
      [-1.4, 0.99],
      [-0.2, 0.88],
      [1.45, 0.97],
      [2.35, 0.8],
    ],
  },
  cabin: {
    low: { back: -0.95, front: 1.1, w: 0.64 },
    high: { back: -0.5, front: 0.2, w: 0.5, y: 1.25 },
    crown: 0.06,
    windows: [[0.05, 0.84]],
  },
  panels: { door: [-0.4, 0.58], bonnet: [1.18, 1.9], boot: 'wing' },
  archGap: 0.04,
  eyeLevel: 0.64,
  mirrors: { height: 0.1, painted: false },
  doorHandles: { count: 0, color: BLACK },
  shirt: 0xf7f7f2,
  wheels: { width: 0.33, rim: 0.7, spokes: 5, spokeWidth: 0.24, spokeColor: 0x2a2c31, inset: 0.18 },
  addDetails(kit) {
    const { plain, metal, painted, front, back, bothSides, numberPlate } = kit;
    // The jet: a tube with a cone in front and a hot ring at the end
    const y = 1.18,
      z = -1.5,
      tube = (r0: number, r1: number, long: number) =>
        new THREE.CylinderGeometry(r0, r1, long, 26, 1, true).rotateX(Math.PI / 2);
    metal.add(tube(0.33, 0.36, 1.3), 0xd5dade, 0, y, z);
    metal.add(new THREE.TorusGeometry(0.35, 0.04, 10, 28), CHROME, 0, y, z + 0.65);
    plain.add(new THREE.CircleGeometry(0.34, 26), 0x0c0d10, 0, y, z + 0.6);
    metal.add(new THREE.ConeGeometry(0.15, 0.34, 20).rotateX(Math.PI / 2), 0xe8ecef, 0, y, z + 0.74);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      metal.box(0x8d949c, 0.03, 0.18, 0.02, Math.cos(a) * 0.23, y + Math.sin(a) * 0.23 - 0.09, z + 0.62);
    }
    plain.add(tube(0.3, 0.26, 0.34), 0x3a3230, 0, y, z - 0.78);
    // The fire in it is the third brake lamp.
    tailLamp(kit, new THREE.SphereGeometry(0.24, 24, 10).scale(1, 1, 0.3), 'round', [0, y, z - 0.82]);
    plain.box(BLACK, 0.12, 0.34, 0.8, 0, 0.82, z);
    bothSides((s) => {
      headlamp(kit, pebble(0.34, 0.07, 0.18, 4), 'slit', [s * 0.62, 0.56, front - 0.22], s * 0.35, 0.45);
      indicator(kit, pebble(0.02, 0.03, 0.1), [s * (kit.onSide(0.55, 0.95) + 0.004), 0.55, 0.95]);
      tailLamp(kit, new THREE.SphereGeometry(0.085, 18, 8).scale(1, 1, 0.4), 'round', [s * 0.66, 0.6, back + 0.005]);
      plain.add(pebble(0.08, 0.26, 0.4, 4), BLACK, s * 0.9, 0.5, -0.7);
      sideStrips(kit, 0.24, 0.05, [[-0.38, 0.56]], 0xffd23a);
      // Fins that stand apart, one on each side of the jet
      painted.add(pebble(0.045, 0.62, 0.66, 4), 0, s * 0.78, 1.14, back + 0.32, 0.3);
    });
    airIntake(kit, 0.84, 0.11, 0.24, front - 0.01);
    for (let i = -4; i <= 4; i++) plain.box(BLACK, 0.02, 0.16, 0.34, i * 0.17, 0.12, back + 0.12);
    topStripes(kit, 0, 0.3, [[1.2, 1.88]], 0xffd23a);
    bonnetSeam(kit, [1.18, 1.9]);
    numberPlate(0.46, back - 0.03, Math.PI);
  },
};
