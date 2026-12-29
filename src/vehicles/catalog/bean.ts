import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME } from './colors';
import {
  airIntake,
  bonnetSeam,
  bootSeam,
  exhaust,
  fuelFlap,
  headlamp,
  indicator,
  rearWiper,
  sideStrips,
  tailLamp,
} from './parts';
import type { CarDefinition } from './types';

/** The first car: small, round, and free. */
export const bean: CarDefinition = {
  spec: {
    id: 'bean',
    name: 'The Bean',
    blurb: 'Small, round and always hungry.',
    price: 0,
    gears: [9, 15, 21, 27, 33, 38],
    reverse: 8,
    power: 7,
    grip: 12,
    length: 3.5,
    width: 1.8,
    wheelRadius: 0.34,
    mass: 1,
    offroad: false,
    engine: {
      cylinders: 4,
      idle: 900,
      redline: 6200,
      burble: 0,
      pipe: 1.5,
      open: 0.25,
      clatter: 0,
      pops: 0.1,
      volume: 0.8,
    },
    hoseHeight: 1.7,
    smokeHeight: 1,
    crash: { height: 0.72, damage: 0.042 },
    bonnetView: { height: 1.75, forward: 0.35 },
    chaseDistance: 1,
    defaultPaint: 0xffc93c,
  },
  body: {
    sill: 0.21,
    radius: 0.13,
    flare: 0.045,
    nose: 0.42,
    gaps: [-0.62, 0.62, 1.02],
    top: [
      [-1.75, 0.86],
      [-1.45, 0.97],
      [0.5, 0.98],
      [0.95, 0.94],
      [1.4, 0.83],
      [1.75, 0.66],
    ],
    width: [
      [-1.75, 0.8],
      [-1.1, 0.87],
      [0, 0.85],
      [1.1, 0.87],
      [1.75, 0.76],
    ],
  },
  cabin: {
    low: { back: -1.62, front: 0.92, w: 0.78 },
    high: { back: -1.22, front: 0.08, w: 0.6, y: 1.47 },
    crown: 0.07,
    windows: [
      [0.05, 0.55],
      [0.6, 0.86],
    ],
  },
  panels: { door: [-0.62, 0.62], bonnet: [1.02, 1.55], boot: 'hatch' },
  archGap: 0.06,
  eyeLevel: 0.6,
  mirrors: { height: 0.15, painted: true },
  doorHandles: { count: 1, color: CHROME },
  shirt: 0x4aa8ff,
  wheels: { width: 0.24, rim: 0.66, spokes: 8, spokeWidth: 0.22, spokeColor: CHROME, inset: 0.17 },
  antenna: [0, 1.52, -0.85],
  addDetails(kit) {
    const { plain, metal, front, back, bothSides, numberPlate } = kit;
    bothSides((s) => {
      metal.add(new THREE.TorusGeometry(0.15, 0.024, 10, 32), CHROME, s * 0.52, 0.66, front - 0.035, 0, s * 0.3);
      headlamp(
        kit,
        new THREE.SphereGeometry(0.15, 24, 10, 0, 6.3, 0, 1.4).rotateX(Math.PI / 2).scale(1, 1, 0.5),
        'round',
        [s * 0.52, 0.66, front - 0.065],
        s * 0.3,
      );
      indicator(kit, new THREE.SphereGeometry(0.055, 14, 10).scale(1, 1, 0.5), [s * 0.5, 0.43, front + 0.0], s * 0.3);
      metal.add(new THREE.TorusGeometry(0.057, 0.008, 6, 18), CHROME, s * 0.5, 0.43, front + 0.0, 0, s * 0.3);
      metal.add(pebble(0.135, 0.33, 0.07), CHROME, s * 0.58, 0.74, back + 0.02, 0, -s * 0.5);
      tailLamp(kit, pebble(0.11, 0.3, 0.09), 'tall', [s * 0.58, 0.74, back + 0.01], -s * 0.5);
      indicator(kit, pebble(0.02, 0.035, 0.08), [s * (kit.onSide(0.74, 0.86) + 0.004), 0.74, 0.86]);
      // Bumper guards
      metal
        .add(pebble(0.045, 0.14, 0.06), CHROME, s * 0.3, 0.5, back - 0.03)
        .add(pebble(0.045, 0.12, 0.05), CHROME, s * 0.36, 0.38, front + 0.03);
    });
    // The smile: a chrome whisker with a badge, and air for the engine
    metal
      .add(pebble(0.62, 0.035, 0.05), CHROME, 0, 0.6, front + 0.01)
      .add(new THREE.TorusGeometry(0.058, 0.01, 8, 24), CHROME, 0, 0.66, front + 0.018)
      .add(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 24), 0xc0392b, 0, 0.66, front + 0.005, Math.PI / 2);
    airIntake(kit, 0.95, 0.13, 0.33, front - 0.01);
    metal
      .add(pebble(1.25, 0.05, 0.06), CHROME, 0, 0.48, back - 0.01)
      .add(pebble(0.34, 0.03, 0.04), CHROME, 0, 0.7, back - 0.012);
    exhaust(kit, 0.42, 0.2);
    rearWiper(kit, 0.86, back - 0.012, 0);
    bonnetSeam(kit, [1.02, 1.55]);
    bootSeam(kit, 0.5, 0.53, 0.81);
    fuelFlap(kit, 0.74, -0.82);
    sideStrips(kit, 0.52, 0.045, [[-0.6, 0.6]], CHROME);
    plain.box(BLACK, 1.5, 0.05, 0.02, 0, 0.215, front - 0.22);
    numberPlate(0.36, front + 0.045, 0);
    numberPlate(0.6, back - 0.018, Math.PI);
  },
};
