import * as THREE from 'three';
import { pebble } from '../loft';
import { CHROME } from './colors';
import { bonnetSeam, bootSeam, headlamp, indicator, tailLamp } from './parts';
import type { CarDefinition } from './types';

/** A hot rod: hardly any car around an engine. */
export const hotrod: CarDefinition = {
  spec: {
    id: 'hotrod',
    name: 'Flaming Fred',
    blurb: 'More engine than car.',
    price: 700,
    gears: [13, 22, 31, 40, 48, 55],
    reverse: 10,
    power: 12,
    grip: 12.5,
    length: 4.1,
    width: 1.96,
    wheelRadius: 0.41,
    mass: 1.1,
    offroad: false,
    engine: {
      cylinders: 8,
      idle: 850,
      redline: 6600,
      burble: 0.6,
      pipe: 1.5,
      open: 0.75,
      clatter: 0.1,
      pops: 0.9,
      volume: 0.9,
    },
    hoseHeight: 1.6,
    smokeHeight: 1.1,
    crash: { height: 0.75, damage: 0.044 },
    bonnetView: { height: 1.75, forward: 0.2 },
    chaseDistance: 1,
    defaultPaint: 0x1c1d22,
  },
  // The wheels stand beside the body, so there are no arches in it.
  body: {
    sill: 0.36,
    radius: 0.12,
    flare: 0,
    nose: 0.12,
    gaps: [-0.42, 0.42],
    top: [
      [-2.05, 0.82],
      [-1.7, 1.02],
      [-1.0, 1.08],
      [0.4, 1.06],
      [1.2, 1.04],
      [2.05, 1.02],
    ],
    width: [
      [-2.05, 0.56],
      [-1.31, 0.66],
      [-0.4, 0.75],
      [0.45, 0.73],
      [1.31, 0.52],
      [2.05, 0.4],
    ],
  },
  cabin: {
    low: { back: -1.2, front: 0.52, w: 0.68 },
    high: { back: -1.0, front: 0.26, w: 0.58, y: 1.56 },
    crown: 0.06,
    windows: [
      [0.06, 0.62],
      [0.7, 0.9],
    ],
  },
  panels: { door: [-0.42, 0.42], bonnet: [0.72, 1.92], boot: 'hatch' },
  archGap: -0.4,
  // Higher than in other cars, to look over the engine
  eyeLevel: 0.73,
  mirrors: { height: 0.11, painted: false },
  doorHandles: { count: 1, color: CHROME },
  shirt: 0xf5f5f0,
  wheels: { width: 0.3, rim: 0.6, spokes: 5, spokeWidth: 0.32, spokeColor: 0xd8261c, inset: 0.13 },
  addDetails(kit) {
    const { plain, metal, front, back, axles, bothSides, numberPlate } = kit;
    // Grille like a shield
    metal.add(pebble(0.72, 0.66, 0.1, 4), CHROME, 0, 0.7, front - 0.01);
    plain.add(pebble(0.6, 0.55, 0.12, 4), 0x0b0c0e, 0, 0.7, front - 0.006);
    for (let i = 0; i < 9; i++) metal.box(CHROME, 0.012, 0.5, 0.02, -0.24 + i * 0.06, 0.45, front + 0.05);
    // Axles, springs, and lamps on stalks
    for (const z of axles)
      metal
        .add(new THREE.CylinderGeometry(0.045, 0.045, 1.6, 12), CHROME, 0, 0.41, z, 0, 0, Math.PI / 2)
        .ball(CHROME, 0.13, 0, 0.41, z, 14);
    bothSides((s) => {
      metal
        .add(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), CHROME, s * 0.52, 0.84, front - 0.22, 0, 0, Math.PI / 2)
        .add(new THREE.SphereGeometry(0.135, 20, 12).scale(1, 1, 1.15), CHROME, s * 0.66, 0.86, front - 0.24)
        .add(
          new THREE.CylinderGeometry(0.025, 0.025, 1.0, 10),
          CHROME,
          s * 0.46,
          0.44,
          axles[1] - 0.42,
          Math.PI / 2,
          s * 0.35,
        );
      headlamp(kit, new THREE.SphereGeometry(0.12, 20, 8).scale(1, 1, 0.35), 'round', [s * 0.66, 0.86, front - 0.105]);
      indicator(kit, new THREE.SphereGeometry(0.035, 12, 8), [s * 0.66, 0.68, front - 0.2]);
      metal.add(new THREE.TorusGeometry(0.085, 0.014, 8, 24), CHROME, s * 0.36, 0.68, back - 0.004);
      tailLamp(kit, new THREE.SphereGeometry(0.08, 18, 8).scale(1, 1, 0.45), 'round', [s * 0.36, 0.68, back - 0.002]);
      // Four pipes on each side that meet in one
      for (let i = 0; i < 4; i++) {
        metal.add(
          new THREE.CylinderGeometry(0.04, 0.04, 0.28, 10),
          CHROME,
          s * 0.33,
          1.085,
          1.62 - i * 0.2,
          0,
          0,
          Math.PI / 2,
        );
        const z = 1.62 - i * 0.2,
          bend = new THREE.CatmullRomCurve3([
            new THREE.Vector3(s * 0.47, 1.085, z),
            new THREE.Vector3(s * 0.56, 1.07, z),
            new THREE.Vector3(s * 0.66, 0.94, z - 0.08),
            new THREE.Vector3(s * 0.74, 0.5, z - 0.42),
          ]);
        metal.add(new THREE.TubeGeometry(bend, 14, 0.04, 10), CHROME);
      }
      metal.add(new THREE.CylinderGeometry(0.06, 0.06, 1.25, 14), CHROME, s * 0.78, 0.46, 0.2, Math.PI / 2);
      plain.add(new THREE.CircleGeometry(0.05, 14), 0x08080a, s * 0.78, 0.46, -0.43, 0, Math.PI);
      // Flames that begin at the nose
      for (const [y, long, c, out] of [
        [0.88, 1.1, 0xff7a1a, 0.004],
        [0.72, 1.45, 0xff7a1a, 0.004],
        [0.57, 1.0, 0xff7a1a, 0.004],
        [0.88, 0.7, 0xffd23a, 0.01],
        [0.72, 1.0, 0xffd23a, 0.01],
        [0.57, 0.6, 0xffd23a, 0.01],
      ]) {
        const g = new THREE.PlaneGeometry(1, 1, 14, 1),
          p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const f = 0.5 - p.getX(i),
            z = 1.9 - f * long,
            h = y + p.getY(i) * 0.17 * (1 - f ** 1.6) + Math.sin(f * 7 + y * 9) * 0.03 * f;
          p.setXYZ(i, s * (kit.onSide(h, z) + out), h, z);
        }
        if (s > 0) g.index!.array.reverse();
        g.computeVertexNormals();
        plain.add(g, c);
      }
    });
    // The engine looks out of the bonnet: block, covers, blower and two noses that breathe
    metal
      .soft(0x9aa1aa, 0.42, 0.15, 0.86, 0, 1.01, 1.36, 0.03)
      .soft(CHROME, 0.3, 0.06, 0.56, 0, 1.14, 1.38, 0.03)
      .add(pebble(0.3, 0.09, 0.36, 4), 0xd8261c, 0, 1.215, 1.42);
    plain.add(pebble(0.24, 0.055, 0.05, 5), 0x0b0c0e, 0, 1.22, 1.6);
    for (const s of [-1, 1]) metal.add(pebble(0.13, 0.11, 0.8, 5), CHROME, s * 0.24, 1.11, 1.36, 0, 0, -s * 0.5);
    metal.add(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 20), CHROME, 0, 1.18, 1.82, Math.PI / 2);
    metal
      .add(pebble(0.9, 0.06, 0.07, 4), CHROME, 0, 0.44, back - 0.06)
      .add(pebble(0.9, 0.06, 0.07, 4), CHROME, 0, 0.44, front + 0.05);
    bonnetSeam(kit, [0.72, 1.92]);
    bootSeam(kit, 0.24, 0.55, 0.84);
    numberPlate(0.52, back - 0.03, Math.PI);
  },
};
