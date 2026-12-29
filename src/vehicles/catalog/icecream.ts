import * as THREE from 'three';
import { GLASS, PAINT, pebble } from '../loft';
import { BLACK, CHROME } from './colors';
import { airIntake, bonnetSeam, exhaust, fuelFlap, headlamp, indicator, seam, tailLamp } from './parts';
import type { CarDefinition } from './types';

/** A van in one piece: it has no separate cabin, so it says itself where the driver sits. */
export const icecream: CarDefinition = {
  spec: {
    id: 'icecream',
    name: 'Sir Scoops',
    blurb: 'An ice cream van with big dreams.',
    price: 200,
    gears: [8, 14, 20, 26, 32, 37],
    reverse: 8,
    power: 6.8,
    grip: 10.5,
    length: 4.6,
    width: 2.05,
    wheelRadius: 0.38,
    mass: 1.6,
    offroad: false,
    engine: {
      cylinders: 3,
      idle: 820,
      redline: 5000,
      burble: 0.1,
      pipe: 1.8,
      open: 0.2,
      clatter: 0.25,
      pops: 0.15,
      volume: 0.9,
    },
    hoseHeight: 1.7,
    smokeHeight: 1,
    crash: { height: 0.72, damage: 0.042 },
    bonnetView: { height: 2.35, forward: 1.3 },
    chaseDistance: 1,
    defaultPaint: 0xffffff,
  },
  body: {
    sill: 0.3,
    radius: 0.2,
    flare: 0.03,
    nose: 0.2,
    gaps: [0.42, 1.2],
    top: [
      [-2.3, 2.3],
      [-2.1, 2.36],
      [0.9, 2.38],
      [1.08, 2.3],
      [1.56, 1.3],
      [1.95, 1.14],
      [2.3, 0.94],
    ],
    width: [
      [-2.3, 0.98],
      [0, 1],
      [1.4, 0.99],
      [2.3, 0.9],
    ],
    cover: (z, across) => (z > 1.14 && z < 1.5 && across < 0.95 ? GLASS : PAINT),
    window: [0.6, 1.12, 1.4, 1.96],
  },
  panels: { door: [0.42, 1.2], bonnet: [1.62, 2.18], boot: 'hatch' },
  archGap: 0.06,
  eyeLevel: 0.6,
  mirrors: { height: 0.3, painted: false },
  doorHandles: { count: 1, color: CHROME, y: 1.12 },
  shirt: 0xff8fc4,
  wheels: { width: 0.24, rim: 0.66, spokes: 6, spokeWidth: 0.22, spokeColor: CHROME, inset: 0.17 },
  seat: { eye: [0.42, 1.84, 0.62], cowl: 1.56, cowlY: 1.36, half: 0.95, roof: 2.3, header: 1.1, belt: 1.3 },
  addDetails(kit) {
    const { plain, metal, front, back, bothSides, numberPlate } = kit;
    bothSides((s) => {
      metal.add(new THREE.TorusGeometry(0.14, 0.02, 8, 24), CHROME, s * 0.6, 0.72, front + 0.01);
      headlamp(
        kit,
        new THREE.SphereGeometry(0.135, 24, 10, 0, 6.3, 0, 1.5).rotateX(Math.PI / 2).scale(1, 1, 0.4),
        'round',
        [s * 0.6, 0.72, front - 0.01],
      );
      indicator(kit, pebble(0.12, 0.06, 0.05), [s * 0.6, 0.52, front]);
      metal.add(pebble(0.125, 0.38, 0.03, 6), CHROME, s * 0.76, 0.86, back + 0.004);
      tailLamp(kit, pebble(0.1, 0.34, 0.05, 5), 'tall', [s * 0.76, 0.86, back - 0.005]);
      // Rubber around the cab window, serving hatch with counter and awning, coloured stripes
      const x = s * (kit.onSide(1.68, 0.86) + 0.003);
      seam(
        kit,
        [
          [x, 1.41, 0.62],
          [x, 1.95, 0.62],
          [x, 1.95, 1.1],
          [x, 1.41, 1.1],
          [x, 1.41, 0.62],
        ],
        0.014,
      );
      plain.add(pebble(0.03, 0.86, 1.66, 9), 0xf6f6f2, s * 1.022, 1.62, -0.85);
      metal.add(pebble(0.035, 0.74, 1.54, 9), 0x20303c, s * 1.027, 1.62, -0.85);
      metal.box(CHROME, 0.26, 0.035, 1.66, s * 1.12, 1.16, -0.85);
      for (let i = 0; i < 8; i++)
        plain.add(
          new THREE.BoxGeometry(0.46, 0.025, 0.215),
          i % 2 ? 0xffffff : 0xff6f9f,
          s * 1.2,
          2.04,
          -1.6 + i * 0.215,
          0,
          0,
          -s * 0.32,
        );
      // In two parts, so that the front one goes with the door.
      for (const [y, c] of [
        [0.98, 0xff6f9f],
        [0.9, 0xffd166],
        [0.82, 0x5cc8d8],
      ])
        plain.box(c, 0.012, 0.06, 1.42, s * 1.018, y, -0.29).box(c, 0.012, 0.06, 0.54, s * 1.018, y, 0.69);
      for (let i = 0; i < 3; i++)
        plain
          .add(new THREE.ConeGeometry(0.05, 0.16, 10), 0xd99a4e, s * 1.13, 1.24, -1.35 + i * 0.4, Math.PI)
          .ball([0xffb3cf, 0xfff0c9, 0x8a5a3c][i], 0.062, s * 1.13, 1.34, -1.35 + i * 0.4, 10);
    });
    airIntake(kit, 0.72, 0.2, 0.72, front);
    bonnetSeam(kit, [1.62, 2.18]);
    exhaust(kit, 0.55, 0.28, 0.035);
    fuelFlap(kit, 0.72, -1.95);
    for (let i = 0; i < 3; i++) metal.box(CHROME, 0.64, 0.02, 0.03, 0, 0.65 + i * 0.06, front + 0.02);
    metal
      .add(pebble(1.66, 0.15, 0.16, 6), CHROME, 0, 0.4, front + 0.03)
      .add(pebble(1.8, 0.15, 0.14, 6), CHROME, 0, 0.4, back - 0.03);
    plain
      .box(BLACK, 0.012, 1.7, 0.012, 0, 0.5, back - 0.006)
      .add(pebble(0.62, 0.55, 0.02, 7), BLACK, -0.42, 1.8, back - 0.002)
      .add(pebble(0.62, 0.55, 0.02, 7), BLACK, 0.42, 1.8, back - 0.002);
    numberPlate(0.4, front + 0.12, 0);
    numberPlate(0.66, back - 0.02, Math.PI);
    // The big cone: waffle lines, two scoops, sauce, a cherry
    plain
      .box(0xf6f6f2, 0.9, 0.08, 0.9, 0, 2.4, -0.5)
      .add(new THREE.ConeGeometry(0.4, 1, 20), 0xd99a4e, 0, 2.96, -0.5, Math.PI);
    for (let i = 0; i < 10; i++)
      for (const t of [-1, 1]) {
        const a = (i / 10) * Math.PI * 2;
        plain.add(
          new THREE.BoxGeometry(0.02, 0.95, 0.02),
          0xb87935,
          Math.cos(a) * 0.215,
          3,
          -0.5 + Math.sin(a) * 0.215,
          Math.sin(a) * 0.4,
          0,
          -Math.cos(a) * 0.4 + t * 0.12,
        );
      }
    plain
      .ball(0xffa9c9, 0.47, 0, 3.62, -0.5, 22)
      .add(new THREE.TorusGeometry(0.4, 0.1, 10, 22), 0xffa9c9, 0, 3.44, -0.5, Math.PI / 2);
    plain
      .ball(0xfff3d6, 0.38, 0, 4.12, -0.5, 20)
      .add(new THREE.SphereGeometry(0.39, 18, 8, 0, 6.3, 0, 0.9), 0x6b3f26, 0, 4.13, -0.5)
      .ball(0xd21f2b, 0.12, 0, 4.58, -0.5, 14);
  },
};
