import * as THREE from 'three';
import { pebble } from '../loft';
import { CHROME } from './colors';
import { bonnetSeam, carFace, exhaust, fuelFlap } from './parts';
import type { CarDefinition } from './types';

/** A sausage in a bun, with a car below. */
export const hotdog: CarDefinition = {
  spec: {
    id: 'hotdog',
    name: 'Sir Sausage',
    blurb: 'Smells better than it steers.',
    price: 300,
    gears: [9, 15, 22, 28, 35, 41],
    reverse: 8,
    power: 8,
    grip: 11.5,
    length: 4.8,
    width: 2,
    wheelRadius: 0.36,
    mass: 1.5,
    offroad: false,
    engine: {
      cylinders: 4,
      idle: 900,
      redline: 5600,
      burble: 0.2,
      pipe: 1.6,
      open: 0.4,
      clatter: 0.1,
      pops: 0.7,
      volume: 0.85,
    },
    hoseHeight: 2.6,
    smokeHeight: 1,
    crash: { height: 0.72, damage: 0.042 },
    bonnetView: { height: 1.75, forward: 0.6 },
    chaseDistance: 1.18,
    defaultPaint: 0xe23b2e,
  },
  body: {
    sill: 0.24,
    radius: 0.14,
    flare: 0.05,
    nose: 0.45,
    gaps: [0.05, 0.98],
    top: [
      [-2.4, 0.86],
      [-2.0, 0.98],
      [0.9, 1.0],
      [1.5, 0.98],
      [2.1, 0.88],
      [2.4, 0.74],
    ],
    width: [
      [-2.4, 0.84],
      [-1.5, 0.93],
      [0, 0.92],
      [1.5, 0.92],
      [2.4, 0.78],
    ],
  },
  cabin: {
    low: { back: -0.35, front: 1.3, w: 0.8 },
    high: { back: -0.2, front: 0.62, w: 0.64, y: 1.52 },
    crown: 0.05,
    windows: [[0.05, 0.93]],
  },
  panels: { door: [0.05, 0.98], bonnet: [1.4, 2.12], boot: 'hatch' },
  archGap: 0.06,
  eyeLevel: 0.6,
  mirrors: { height: 0.14, painted: true },
  doorHandles: { count: 1, color: CHROME },
  shirt: 0xffd54a,
  wheels: { width: 0.24, rim: 0.62, spokes: 6, spokeWidth: 0.26, spokeColor: 0xffd54a, inset: 0.17 },
  addDetails(kit) {
    const { plain, metal, bothSides } = kit;
    const BUN = 0xe0a458,
      CRUST = 0xc9853b;
    carFace(kit, {
      lamps: 'round',
      at: 0.5,
      turn: 0.4,
      grille: [0.5, 0.13],
      bumper: CHROME,
      tail: 'round',
      hatch: [0.48, 0.72],
    });
    bonnetSeam(kit, [1.4, 2.12]);
    exhaust(kit, 0.45, 0.22);
    fuelFlap(kit, 0.8, -0.6, 0.055);
    // The bun lies on the back and holds the sausage from both sides
    bothSides((s) => {
      plain
        .add(pebble(0.66, 1.16, 2.5, 2.6), BUN, s * 0.52, 1.44, -1.38, 0, 0, s * 0.12)
        .add(pebble(0.52, 0.66, 2.35, 2.4), CRUST, s * 0.62, 1.6, -1.38, 0, 0, s * 0.12);
      for (let i = 0; i < 9; i++)
        plain.add(
          pebble(0.03, 0.03, 0.06, 2),
          0xfff1cf,
          s * (0.845 + 0.03 * (i % 3)),
          1.76 - 0.09 * (i % 3),
          -2.15 + i * 0.19,
          0.5 * i,
          0,
          s * 0.4,
        );
    });
    plain.add(new THREE.CapsuleGeometry(0.4, 3.3, 10, 26), 0xb5482f, 0, 1.98, -0.75, Math.PI / 2);
    for (const z of [-2.81, 1.31]) plain.ball(0x8c3322, 0.07, 0, 1.98, z, 10);
    // Mustard, in waves
    const wave = new THREE.CatmullRomCurve3(
      Array.from({ length: 27 }, (_, i) => {
        const x = Math.sin(i * 1.57) * 0.17;
        return new THREE.Vector3(x, 1.98 + Math.sqrt(0.4 ** 2 - x * x) + 0.012, -2.35 + i * 0.123);
      }),
    );
    plain.add(new THREE.TubeGeometry(wave, 130, 0.042, 8), 0xffcf24);
    // Four short posts hold the sausage over the cabin
    bothSides((s) => {
      metal.add(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), CHROME, s * 0.2, 1.6, 0.45);
    });
  },
};
