import { pebble } from '../loft';
import { BLACK } from './colors';
import { airIntake, bonnetSeam, exhaust, headlamp, indicator, sideStrips, tailLamp } from './parts';
import type { CarDefinition } from './types';

/** For the highway: a drop with a long tail. It needs kilometres to get fast, and then it does not want to stop. */
export const streak: CarDefinition = {
  spec: {
    id: 'streak',
    name: 'Silver Streak',
    blurb: 'Starts on Monday, arrives on Sunday.',
    price: 1500,
    gears: [17, 30, 43, 55, 66, 76],
    reverse: 11,
    power: 14.5,
    grip: 17.5,
    air: 0.5,
    length: 4.9,
    width: 2.04,
    wheelRadius: 0.35,
    mass: 1.2,
    offroad: false,
    engine: {
      cylinders: 12,
      idle: 1000,
      redline: 9000,
      burble: 0,
      pipe: 1.3,
      open: 1,
      clatter: 0,
      pops: 0.4,
      volume: 0.9,
    },
    hoseHeight: 1.7,
    smokeHeight: 0.95,
    crash: { height: 0.6, damage: 0.044 },
    bonnetView: { height: 1.35, forward: 0.4 },
    chaseDistance: 1.05,
    defaultPaint: 0xc3ccd6,
  },
  body: {
    sill: 0.11,
    radius: 0.16,
    flare: 0.03,
    nose: 0.55,
    gaps: [-0.5, 0.5],
    top: [
      [-2.45, 0.6],
      [-2.1, 0.74],
      [-1.5, 0.86],
      [-0.5, 0.78],
      [0.6, 0.74],
      [1.4, 0.84],
      [1.95, 0.66],
      [2.45, 0.36],
    ],
    width: [
      [-2.45, 0.66],
      [-1.5, 0.96],
      [-0.2, 0.9],
      [1.4, 0.96],
      [2.45, 0.72],
    ],
  },
  cabin: {
    low: { back: -2.05, front: 1.02, w: 0.64 },
    high: { back: -0.75, front: 0.1, w: 0.48, y: 1.21 },
    crown: 0.07,
    windows: [
      [0.05, 0.52],
      [0.58, 0.8],
    ],
  },
  panels: { door: [-0.5, 0.5], bonnet: [1.1, 1.9], boot: 'hatch' },
  archGap: 0.03,
  eyeLevel: 0.64,
  mirrors: { height: 0.08, painted: true },
  doorHandles: { count: 0, color: BLACK },
  shirt: 0x2f8fd0,
  wheels: { width: 0.3, rim: 0.78, spokes: 12, spokeWidth: 0.07, spokeColor: 0xe6ebf0, inset: 0.18 },
  addDetails(kit) {
    const { plain, painted, front, back, bothSides, numberPlate } = kit;
    const ICE = 0x49c9ff;
    bothSides((s) => {
      headlamp(kit, pebble(0.44, 0.05, 0.16), 'slit', [s * 0.6, 0.55, front - 0.26], s * 0.5, 0.4, 0xe8f6ff);
      indicator(kit, pebble(0.02, 0.03, 0.12), [s * (kit.onSide(0.55, 0.9) + 0.004), 0.55, 0.9]);
      tailLamp(kit, pebble(0.46, 0.035, 0.05), 'slit', [s * 0.3, 0.5, back + 0.01]);
      // Half covers over the back wheels, as on old record cars
      painted.add(pebble(0.05, 0.3, 0.78, 6), 0, s * 0.965, 0.6, -1.46);
      plain.add(pebble(0.07, 0.2, 0.44, 4), BLACK, s * 0.9, 0.46, -0.72);
      sideStrips(kit, 0.24, 0.035, [[-0.48, 0.48]], ICE);
      // Two low fins that run out with the tail
      painted.add(pebble(0.035, 0.2, 0.9, 4), 0, s * 0.56, 0.84, -1.95, 0.16);
      exhaust(kit, s * 0.34, 0.24, 0.05);
    });
    airIntake(kit, 0.9, 0.08, 0.2, front - 0.02);
    plain.box(BLACK, 1.3, 0.025, 0.3, 0, 0.09, front - 0.12);
    for (let i = -3; i <= 3; i++) plain.box(BLACK, 0.02, 0.13, 0.3, i * 0.15, 0.11, back + 0.12);
    bonnetSeam(kit, [1.1, 1.9]);
    numberPlate(0.38, back - 0.02, Math.PI);
  },
};
