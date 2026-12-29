import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME, PLASTIC } from './colors';
import { bonnetSeam, headlamp, roofRack, sideStrips } from './parts';
import { truckTrim } from './truckTrim';
import type { CarDefinition } from './types';

/** A square off-roader that climbs everything. */
export const goat: CarDefinition = {
  spec: {
    id: 'goat',
    name: 'Billy Goat',
    blurb: 'Eats mountains for breakfast.',
    price: 180,
    gears: [8, 14, 20, 26, 32, 37],
    reverse: 8,
    power: 8.8,
    grip: 13,
    length: 4.2,
    width: 2.05,
    wheelRadius: 0.46,
    mass: 1.8,
    offroad: true,
    engine: {
      cylinders: 4,
      idle: 700,
      redline: 4400,
      burble: 0.1,
      pipe: 2,
      open: 0.35,
      clatter: 0.7,
      pops: 0,
      volume: 0.85,
    },
    hoseHeight: 2.3,
    smokeHeight: 1.2,
    crash: { height: 0.85, damage: 0.036 },
    bonnetView: { height: 2.3, forward: 0.35 },
    chaseDistance: 1.1,
    defaultPaint: 0x8a9a4b,
  },
  body: {
    sill: 0.46,
    radius: 0.06,
    flare: 0.07,
    nose: 0.12,
    trim: true,
    gaps: [-0.75, -0.02, 0.86],
    top: [
      [-2.1, 1.22],
      [0.9, 1.23],
      [1.4, 1.22],
      [2.1, 1.16],
    ],
    width: [
      [-2.1, 0.92],
      [0, 0.93],
      [2.1, 0.9],
    ],
  },
  cabin: {
    low: { back: -2.03, front: 0.98, w: 0.87 },
    high: { back: -1.98, front: 0.74, w: 0.8, y: 2.02 },
    crown: 0.03,
    windows: [
      [0.04, 0.34],
      [0.38, 0.62],
      [0.67, 0.95],
    ],
  },
  panels: { door: [-0.02, 0.86], bonnet: [1.08, 2.0], boot: 'hatch' },
  archGap: 0.09,
  eyeLevel: 0.44,
  mirrors: { height: 0.2, painted: false },
  doorHandles: { count: 2, color: BLACK },
  shirt: 0xd98f3a,
  wheels: { width: 0.3, rim: 0.56, spokes: 5, spokeWidth: 0.36, spokeColor: 0x3a3d44, inset: 0.14, tread: true },
  addDetails(kit) {
    const { plain, metal, front, back, bothSides } = kit;
    truckTrim(kit, { grille: 0.24, raise: 0.12, bumpers: PLASTIC });
    bonnetSeam(kit, [1.08, 2.0]);
    // Spare wheel on the back
    plain
      .add(new THREE.TorusGeometry(0.3, 0.12, 12, 28), 0x1d1d20, 0, 1.12, back - 0.13)
      .add(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 20), 0x3a3d44, 0, 1.12, back - 0.13, Math.PI / 2);
    metal.add(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 12), CHROME, 0, 1.12, back - 0.16, Math.PI / 2);
    // Roof rack with a box, a shovel and lamps
    roofRack(kit, 2.07, 0.7, [-1.9, 0.6], PLASTIC);
    plain
      .soft(0x5b4632, 0.75, 0.24, 0.6, -0.2, 2.2, -1.35, 0.03)
      .add(new THREE.CylinderGeometry(0.018, 0.018, 1.1, 8), 0xc79a5b, 0.45, 2.21, -1.0, Math.PI / 2)
      .add(pebble(0.2, 0.03, 0.28, 5), 0x8b929c, 0.45, 2.21, -0.35)
      .box(0xc0392b, 0.18, 0.3, 0.36, 0.45, 2.2, -1.72);
    for (const x of [-0.48, -0.16, 0.16, 0.48]) {
      plain.add(new THREE.CylinderGeometry(0.1, 0.075, 0.1, 16), BLACK, x, 2.24, 0.62, Math.PI / 2);
      headlamp(kit, new THREE.SphereGeometry(0.088, 18, 8).scale(1, 1, 0.3), 'round', [x, 2.24, 0.67], 0, 0, 0xfff3c4);
    }
    // It breathes through a pipe when the water is deep
    plain
      .add(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 10), PLASTIC, -0.93, 1.66, 0.94, -0.22)
      .add(pebble(0.11, 0.13, 0.16, 4), PLASTIC, -0.93, 2.16, 0.86);
    bothSides((s) => {
      metal.add(new THREE.CylinderGeometry(0.035, 0.035, 1.55, 10), CHROME, s * 0.98, 0.44, 0, Math.PI / 2);
    });
    // A bar for pushing, below the lamps
    metal.add(new THREE.CylinderGeometry(0.032, 0.032, 0.9, 10), CHROME, 0, 0.7, front + 0.13, 0, 0, Math.PI / 2);
    sideStrips(kit, 0.86, 0.06, [
      [-0.73, -0.04],
      [0, 0.84],
    ]);
  },
};
