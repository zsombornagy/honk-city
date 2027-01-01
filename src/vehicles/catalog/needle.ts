import { pebble } from '../loft';
import { BLACK } from './colors';
import { bonnetSeam, exhaust, headlamp, indicator, sideStrips, tailLamp, topStripes } from './parts';
import type { CarDefinition } from './types';

/** Built for one thing: a long straight road and a big number. */
export const needle: CarDefinition = {
  spec: {
    id: 'needle',
    name: 'Record Ruby',
    blurb: '300? Only if the road is long enough.',
    price: 2200,
    gears: [19, 34, 49, 63, 76, 88],
    reverse: 9,
    power: 17.5,
    grip: 18,
    air: 0.42,
    length: 5.6,
    width: 1.96,
    wheelRadius: 0.35,
    mass: 1.3,
    offroad: false,
    engine: {
      cylinders: 10,
      idle: 1100,
      redline: 8800,
      burble: 0,
      pipe: 1.1,
      open: 1,
      clatter: 0,
      pops: 0.3,
      volume: 0.9,
    },
    hoseHeight: 1.8,
    smokeHeight: 0.95,
    crash: { height: 0.6, damage: 0.042 },
    bonnetView: { height: 1.35, forward: 0.5 },
    chaseDistance: 1.15,
    defaultPaint: 0xb01030,
  },
  body: {
    sill: 0.12,
    radius: 0.24,
    flare: 0,
    nose: 0.75,
    gaps: [-0.42, 0.56],
    top: [
      [-2.8, 0.56],
      [-2.3, 0.74],
      [-1.5, 0.88],
      [-0.4, 0.84],
      [0.8, 0.82],
      [1.6, 0.8],
      [2.2, 0.64],
      [2.8, 0.36],
    ],
    width: [
      [-2.8, 0.42],
      [-1.8, 0.86],
      [-0.2, 0.92],
      [1.5, 0.92],
      [2.3, 0.78],
      [2.8, 0.5],
    ],
  },
  cabin: {
    low: { back: -1.5, front: 1.06, w: 0.62 },
    high: { back: -0.55, front: 0.14, w: 0.46, y: 1.26 },
    crown: 0.09,
    windows: [[0.05, 0.72]],
  },
  panels: { door: [-0.42, 0.56], bonnet: [1.16, 2.1], boot: 'hatch' },
  archGap: 0.03,
  eyeLevel: 0.64,
  mirrors: { height: 0.07, painted: true },
  doorHandles: { count: 0, color: BLACK },
  shirt: 0xffd23e,
  wheels: { width: 0.26, rim: 0.84, spokes: 1, spokeWidth: 3, spokeColor: 0xd9dde2, inset: 0.15 },
  addDetails(kit) {
    const { plain, painted, front, back, bothSides, numberPlate } = kit;
    const GOLD = 0xffcf3a;
    // One tall fin keeps it straight
    painted.add(pebble(0.05, 0.78, 1.5, 3), 0, 0, 1.05, back + 0.95, -0.16);
    plain.add(pebble(0.06, 0.1, 0.5, 4), GOLD, 0, 1.34, back + 0.66, -0.16);
    bothSides((s) => {
      headlamp(kit, pebble(0.2, 0.12, 0.3, 3), 'round', [s * 0.48, 0.55, front - 0.42], s * 0.3, 0.5, 0xfff3d0);
      indicator(kit, pebble(0.02, 0.03, 0.12), [s * (kit.onSide(0.52, 1.05) + 0.004), 0.52, 1.05]);
      tailLamp(kit, pebble(0.1, 0.1, 0.06, 2), 'round', [s * 0.24, 0.46, back + 0.01]);
      // Covers over the back wheels, and small ones in front
      painted.add(pebble(0.06, 0.34, 0.86, 6), 0, s * 0.93, 0.56, -1.68);
      plain.add(pebble(0.06, 0.16, 0.5, 4), BLACK, s * 0.9, 0.5, -0.78);
      sideStrips(kit, 0.24, 0.035, [[-0.4, 0.54]], GOLD);
      exhaust(kit, s * 0.09, 0.2, 0.04);
    });
    plain.add(pebble(0.5, 0.11, 0.16, 3), 0x0b0c0e, 0, 0.27, front - 0.06);
    topStripes(
      kit,
      0.16,
      0.06,
      [
        [1.18, 2.08],
        [2.12, 2.6],
      ],
      GOLD,
    );
    bonnetSeam(kit, [1.16, 2.1]);
    numberPlate(0.38, back - 0.02, Math.PI);
  },
};
