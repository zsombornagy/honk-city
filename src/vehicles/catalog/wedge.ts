import { pebble } from '../loft';
import { BLACK } from './colors';
import { airIntake, bonnetSeam, exhaust, headlamp, indicator, sideStrips, tailLamp } from './parts';
import type { CarDefinition } from './types';

/** A flat sports car with its engine behind the driver, under glass so that everybody can look. */
export const wedge: CarDefinition = {
  spec: {
    id: 'wedge',
    name: 'Lady Lightning',
    blurb: 'Mind the speed bumps, darling.',
    price: 1100,
    gears: [15, 25, 35, 45, 54, 62],
    reverse: 10,
    power: 12.4,
    grip: 16.5,
    length: 4.5,
    width: 2.02,
    wheelRadius: 0.36,
    mass: 1.2,
    offroad: false,
    engine: {
      cylinders: 10,
      idle: 950,
      redline: 8600,
      burble: 0.05,
      pipe: 1.2,
      open: 0.85,
      clatter: 0,
      pops: 0.6,
      volume: 0.85,
    },
    hoseHeight: 1.6,
    smokeHeight: 0.98,
    crash: { height: 0.62, damage: 0.044 },
    bonnetView: { height: 1.4, forward: 0.4 },
    chaseDistance: 1.02,
    defaultPaint: 0xe4472f,
  },
  body: {
    sill: 0.12,
    radius: 0.1,
    flare: 0.055,
    nose: 0.36,
    gaps: [-0.36, 0.7],
    top: [
      [-2.25, 0.86],
      [-2.0, 0.93],
      [-1.35, 0.95],
      [-0.4, 0.83],
      [0.9, 0.78],
      [1.45, 0.84],
      [1.9, 0.72],
      [2.25, 0.5],
    ],
    width: [
      [-2.25, 0.9],
      [-1.4, 0.98],
      [-0.1, 0.87],
      [1.45, 0.95],
      [2.25, 0.83],
    ],
  },
  cabin: {
    low: { back: -1.75, front: 1.06, w: 0.68 },
    high: { back: -0.56, front: 0.16, w: 0.52, y: 1.23 },
    crown: 0.05,
    windows: [[0.4, 0.88]],
  },
  panels: { door: [-0.36, 0.7], bonnet: [1.14, 1.96], boot: 'wing' },
  archGap: 0.04,
  eyeLevel: 0.62,
  mirrors: { height: 0.1, painted: false },
  doorHandles: { count: 0, color: BLACK },
  shirt: 0xf4f1ea,
  wheels: { width: 0.31, rim: 0.76, spokes: 5, spokeWidth: 0.16, spokeColor: 0xc4c9d0, inset: 0.17 },
  addDetails(kit) {
    const { plain, metal, painted, front, back, bothSides, numberPlate } = kit;
    const SILVER = 0xb4bac2;
    airIntake(kit, 0.72, 0.15, 0.3, front + 0.002);
    bothSides((s) => {
      airIntake(kit, 0.34, 0.18, 0.31, front - 0.012, s * 0.6, s * 0.16);
      // Narrow eyes, with a row of pearls below
      plain.add(pebble(0.36, 0.09, 0.2, 4), 0x15171b, s * 0.62, 0.535, front - 0.12, 0.35, s * 0.32);
      headlamp(kit, pebble(0.3, 0.05, 0.16, 5), 'slit', [s * 0.62, 0.555, front - 0.1], s * 0.32, 0.35);
      for (let i = 0; i < 6; i++)
        headlamp(
          kit,
          pebble(0.026, 0.02, 0.04, 3),
          'plain',
          [s * (0.49 + i * 0.05), 0.492, front - 0.02 - i * 0.017],
          s * 0.32,
        );
      indicator(kit, pebble(0.02, 0.03, 0.1), [s * (kit.onSide(0.5, 0.86) + 0.003), 0.5, 0.86]);
      // A big blade of silver behind each door leads the air to the engine
      metal.add(pebble(0.045, 0.62, 0.3, 5), SILVER, s * (kit.onSide(0.55, -0.56) + 0.008), 0.56, -0.56, -0.12);
      plain.add(pebble(0.06, 0.36, 0.1, 4), 0x0b0c0e, s * (kit.onSide(0.55, -0.4) + 0.002), 0.58, -0.4, -0.12);
      plain.add(pebble(0.44, 0.13, 0.05, 5), 0x15171b, s * 0.56, 0.68, back + 0.002, 0, -s * 0.1);
      tailLamp(kit, pebble(0.38, 0.075, 0.07, 6), 'slit', [s * 0.56, 0.69, back - 0.01], -s * 0.1);
      airIntake(kit, 0.4, 0.13, 0.5, back + 0.0, s * 0.56);
      exhaust(kit, s * 0.52, 0.27, 0.062);
      plain.box(BLACK, 0.03, 0.06, 0.12, s * 0.6, 0.965, back + 0.2);
    });
    // Slats over the engine
    for (let i = 0; i < 5; i++)
      plain.add(pebble(0.8 - i * 0.03, 0.02, 0.1, 5), BLACK, 0, 1.135 - i * 0.052, -0.92 - i * 0.15, -0.36);
    painted.add(pebble(1.6, 0.032, 0.22, 5), 0, 0, 1.03, back + 0.17, 0.14);
    plain
      .add(pebble(1.5, 0.16, 0.12, 6), 0x15171b, 0, 0.27, back + 0.02)
      .add(pebble(1.62, 0.026, 0.28, 5), BLACK, 0, 0.115, front - 0.08);
    for (let i = -3; i <= 3; i++) plain.box(BLACK, 0.02, 0.14, 0.2, i * 0.12, 0.2, back + 0.02);
    sideStrips(kit, 0.19, 0.05, [[-0.34, 0.68]], SILVER);
    bonnetSeam(kit, [1.14, 1.96]);
    numberPlate(0.4, front + 0.05, 0);
    numberPlate(0.46, back - 0.03, Math.PI);
  },
};
