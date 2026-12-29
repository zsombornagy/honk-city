import * as THREE from 'three';
import { DARK, PAINT } from '../loft';
import { BLACK, CHROME, PLASTIC } from './colors';
import { bonnetSeam, headlamp, sideStrips } from './parts';
import { truckTrim } from './truckTrim';
import type { CarDefinition } from './types';

/** A monster truck: tall, heavy, and hard to break. */
export const monster: CarDefinition = {
  spec: {
    id: 'monster',
    name: 'Big Stomper',
    blurb: 'What was that bump?',
    price: 600,
    gears: [10, 17, 25, 32, 39, 45],
    reverse: 10,
    power: 10,
    grip: 12,
    length: 4.6,
    width: 2.6,
    wheelRadius: 0.85,
    mass: 3,
    offroad: true,
    engine: {
      cylinders: 8,
      idle: 680,
      redline: 5200,
      burble: 1,
      pipe: 2,
      open: 1,
      clatter: 0,
      pops: 0.4,
      volume: 0.9,
    },
    hoseHeight: 3.2,
    smokeHeight: 2.4,
    crash: { height: 2, damage: 0.026 },
    bonnetView: { height: 3.4, forward: 0.35 },
    chaseDistance: 1.35,
    defaultPaint: 0x8d5bd6,
  },
  body: {
    sill: 1.56,
    radius: 0.1,
    flare: 0.06,
    nose: 0.2,
    trim: true,
    gaps: [-0.45, 0.5],
    top: [
      [-2.3, 2.34],
      [0.7, 2.36],
      [1.3, 2.34],
      [2, 2.27],
      [2.3, 2.14],
    ],
    width: [
      [-2.3, 0.95],
      [0, 0.99],
      [2.3, 0.92],
    ],
    cover: (z, across) => (z < -1.05 && z > -2.18 && across < 0.98 ? DARK : PAINT),
  },
  cabin: {
    low: { back: -0.98, front: 1.0, w: 0.9 },
    high: { back: -0.8, front: 0.32, w: 0.74, y: 3.0 },
    crown: 0.06,
    windows: [
      [0.05, 0.55],
      [0.6, 0.92],
    ],
  },
  panels: { door: [-0.45, 0.5], bonnet: [1.1, 2.18], boot: 'tailgate' },
  archGap: 0.1,
  eyeLevel: 0.6,
  mirrors: { height: 0.3, painted: true },
  doorHandles: { count: 2, color: CHROME },
  shirt: 0x5fcf80,
  wheels: { width: 0.72, rim: 0.5, spokes: 6, spokeWidth: 0.22, spokeColor: 0x9aa1aa, inset: 0.12, tread: true },
  addDetails(kit) {
    const { plain, metal, axles, bothSides } = kit;
    truckTrim(kit, { grille: 0.34, raise: 0.03, bumpers: PLASTIC });
    // Ladder frame, axles, springs and a light bar.
    bonnetSeam(kit, [1.1, 2.18]);
    sideStrips(kit, 1.86, 0.08, [
      [-0.43, 0.48],
      [0.52, 0.72],
    ]);
    bothSides((s) => {
      plain.box(PLASTIC, 0.12, 0.16, 4, s * 0.42, 1.3, 0);
      for (const z of axles) {
        metal.add(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 10), 0xd9a021, s * 0.62, 1.25, z, 0.25, 0, s * 0.25);
        for (let i = 0; i < 5; i++)
          metal.add(
            new THREE.TorusGeometry(0.1, 0.018, 6, 14),
            0xc0392b,
            s * (0.66 - i * 0.02),
            1.05 + i * 0.1,
            z,
            Math.PI / 2,
          );
        plain.add(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 8), PLASTIC, s * 0.36, 0.95, z * 0.6, Math.PI / 2 - 0.12);
      }
      metal.add(new THREE.CylinderGeometry(0.07, 0.07, 0.95, 12), CHROME, s * 0.84, 2.77, -1.12);
    });
    for (const z of axles)
      plain
        .add(new THREE.CylinderGeometry(0.09, 0.09, 2, 12), PLASTIC, 0, 0.85, z, 0, 0, Math.PI / 2)
        .ball(PLASTIC, 0.24, 0, 0.85, z, 14);
    plain.box(PLASTIC, 1.3, 0.05, 0.08, 0, 3.09, 0.2);
    for (const x of [-0.5, -0.17, 0.17, 0.5]) {
      plain.add(new THREE.CylinderGeometry(0.12, 0.09, 0.13, 16), BLACK, x, 3.22, 0.2, Math.PI / 2);
      headlamp(kit, new THREE.SphereGeometry(0.105, 18, 8).scale(1, 1, 0.3), 'round', [x, 3.22, 0.262], 0, 0, 0xfff3c4);
    }
  },
};
