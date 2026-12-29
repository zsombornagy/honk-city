import * as THREE from 'three';
import { GLASS, PAINT, pebble } from '../loft';
import { BLACK, CHROME, PLASTIC } from './colors';
import { bonnetSeam, exhaust, headlamp, indicator, sidePanes, sideStrips, tailLamp } from './parts';
import { truckTrim } from './truckTrim';
import type { CarDefinition } from './types';

/** The yellow school bus with a bonnet. */
export const bus: CarDefinition = {
  spec: {
    id: 'bus',
    name: 'Big Banana',
    blurb: 'Sit down, please! Everybody!',
    price: 350,
    gears: [7, 12, 18, 24, 30, 35],
    reverse: 7,
    power: 6.4,
    grip: 11,
    length: 6.6,
    width: 2.35,
    wheelRadius: 0.48,
    mass: 3,
    offroad: false,
    engine: {
      cylinders: 6,
      idle: 620,
      redline: 3400,
      burble: 0.15,
      pipe: 2.6,
      open: 0.3,
      clatter: 0.8,
      pops: 0,
      volume: 0.95,
    },
    hoseHeight: 2.9,
    smokeHeight: 1.5,
    crash: { height: 1, damage: 0.028 },
    bonnetView: { height: 2.8, forward: 1.7 },
    chaseDistance: 1.5,
    defaultPaint: 0xffc21f,
  },
  body: {
    sill: 0.42,
    radius: 0.16,
    flare: 0.03,
    nose: 0.24,
    trim: true,
    gaps: [0.78, 1.56],
    top: [
      [-3.3, 2.5],
      [-3.1, 2.58],
      [1.3, 2.6],
      [1.5, 2.5],
      [1.95, 1.58],
      [2.25, 1.46],
      [3.0, 1.38],
      [3.3, 1.18],
    ],
    width: [
      [-3.3, 1.04],
      [-2.5, 1.08],
      [1.4, 1.08],
      [2.2, 1.0],
      [3.3, 0.86],
    ],
    cover: (z, across) => (z > 1.56 && z < 1.89 && across < 0.94 ? GLASS : PAINT),
    window: [0.92, 1.46, 1.62, 2.22],
  },
  panels: { door: [0.78, 1.56], bonnet: [2.04, 3.08], boot: 'hatch' },
  archGap: 0.07,
  eyeLevel: 0.6,
  mirrors: { height: 0.34, painted: false, at: [1.95, 1.62] },
  doorHandles: { count: 1, color: CHROME, y: 1.42 },
  shirt: 0x4f86c6,
  wheels: { width: 0.28, rim: 0.56, spokes: 8, spokeWidth: 0.24, spokeColor: 0xd7dbe0, inset: 0.22 },
  seat: { eye: [0.5, 2.0, 1.0], cowl: 1.93, cowlY: 1.6, half: 1.02, roof: 2.5, header: 1.52, belt: 1.58 },
  addDetails(kit) {
    const { plain, metal, back, bothSides } = kit;
    truckTrim(kit, { grille: 0.42, raise: 0.1, bumpers: PLASTIC });
    bonnetSeam(kit, [2.04, 3.08]);
    sidePanes(
      kit,
      1.96,
      0.56,
      Array.from({ length: 5 }, (_, i): [number, number] => [-3.0 + i * 0.75, -2.38 + i * 0.75]),
    );
    for (const y of [1.5, 1.12, 0.8])
      sideStrips(
        kit,
        y,
        y > 1 ? 0.06 : 0.05,
        [
          [-3.0, 0.76],
          [0.8, 1.54],
        ],
        BLACK,
      );
    // Back window and the emergency door
    plain
      .add(pebble(0.72, 0.6, 0.03, 8), BLACK, 0, 1.94, back - 0.002)
      .box(BLACK, 0.012, 1.5, 0.012, -0.42, 0.75, back - 0.006)
      .box(BLACK, 0.012, 1.5, 0.012, 0.42, 0.75, back - 0.006);
    metal.add(pebble(0.64, 0.52, 0.036, 8), 0x20303c, 0, 1.94, back - 0.002);
    // Lamps for "children are getting out", front and back
    plain
      .add(pebble(1.7, 0.24, 0.5, 6), 0xffc21f, 0, 2.62, 1.12)
      .add(pebble(1.3, 0.13, 0.03, 8), BLACK, 0, 2.66, 1.375);
    bothSides((s) => {
      headlamp(
        kit,
        new THREE.SphereGeometry(0.075, 16, 8).scale(1, 1, 0.5),
        'plain',
        [s * 0.74, 2.64, 1.36],
        0,
        0,
        0xff4a3a,
      );
      indicator(kit, new THREE.SphereGeometry(0.06, 16, 8).scale(1, 1, 0.5), [s * 0.57, 2.64, 1.375]);
      tailLamp(kit, new THREE.SphereGeometry(0.08, 16, 8).scale(1, 1, 0.5), 'round', [s * 0.72, 2.34, back - 0.01]);
    });
    // The stop sign on the side, and a hatch in the roof
    metal
      .add(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 8), 0xf7f7f2, 1.15, 1.32, 0.52, 0, Math.PI / 8, Math.PI / 2)
      .add(new THREE.CylinderGeometry(0.185, 0.185, 0.03, 8), 0xc8281e, 1.15, 1.32, 0.52, 0, Math.PI / 8, Math.PI / 2);
    plain.box(0xf7f7f2, 0.034, 0.05, 0.24, 1.15, 1.295, 0.52);
    for (const z of [-2.1, -0.5]) plain.add(pebble(0.7, 0.07, 0.7, 6), 0xf7f7f2, 0, 2.64, z);
    exhaust(kit, -0.7, 0.42, 0.045);
  },
};
