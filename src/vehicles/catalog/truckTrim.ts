import * as THREE from 'three';
import { pebble } from '../loft';
import { BLACK, CHROME } from './colors';
import { fuelFlap, headlamp, indicator, tailLamp } from './parts';
import type { DetailKit } from './types';

export interface TruckTrim {
  /** Height of the grille. */
  grille: number;
  /** How far above the middle of the nose it sits. */
  raise: number;
  bumpers: number;
}

/** Grille, lamps, bumpers and plates that all trucks share. */
export function truckTrim(kit: DetailKit, { grille, raise, bumpers }: TruckTrim) {
  const { plain, metal, front, back, noseHeight, sill, heightAt, bothSides, numberPlate } = kit,
    y = noseHeight + raise,
    h = grille;
  metal.add(pebble(1.18, h + 0.06, 0.06, 6), CHROME, 0, y, front - 0.012);
  plain.add(pebble(1.1, h - 0.01, 0.08, 6), 0x0b0c0e, 0, y, front - 0.008);
  for (let i = 0; i < 4; i++)
    metal.box(CHROME, 1.02, 0.02, 0.03, 0, y - h / 2 + 0.05 + (i * (h - 0.1)) / 3, front + 0.03);
  for (let i = 0; i < 15; i++)
    plain.box(0x2a2c31, 0.01, h - 0.08, 0.012, -0.49 + i * 0.07, y - h / 2 + 0.04, front + 0.028);
  metal
    .add(pebble(0.15, 0.15, 0.03, 2), CHROME, 0, y, front + 0.045)
    .add(pebble(0.11, 0.11, 0.03, 2), 0xffc93c, 0, y, front + 0.052);
  const top = heightAt(back),
    by = sill + 0.1;
  bothSides((s) => {
    plain.add(pebble(0.26, 0.25, 0.1, 5), BLACK, s * 0.68, y + 0.02, front - 0.03, 0, s * 0.25);
    headlamp(kit, pebble(0.22, 0.2, 0.12, 4), 'square', [s * 0.68, y + 0.02, front - 0.02], s * 0.25);
    indicator(kit, pebble(0.06, 0.18, 0.13, 4), [s * 0.81, y + 0.02, front - 0.06], s * 0.5);
    plain.add(pebble(0.155, 0.4, 0.05, 6), BLACK, s * 0.78, y + 0.03, back + 0.004);
    tailLamp(kit, pebble(0.13, 0.36, 0.07, 5), 'tall', [s * 0.78, y + 0.03, back - 0.005]);
    // Fog lamps in the bumper, towing hooks
    headlamp(kit, new THREE.SphereGeometry(0.045, 14, 8).scale(1, 1, 0.5), 'round', [s * 0.62, by, front + 0.142]);
    plain.add(new THREE.TorusGeometry(0.035, 0.012, 6, 14), 0xc0392b, s * 0.36, by - 0.1, front + 0.07, 0, Math.PI / 2);
  });
  (bumpers === CHROME ? metal : plain)
    .add(pebble(1.86, 0.19, 0.2, 6), bumpers, 0, by, front + 0.04)
    .add(pebble(1.8, 0.17, 0.18, 6), bumpers, 0, by, back - 0.04);
  plain
    .add(new THREE.BoxGeometry(1.36, 0.012, 0.012), BLACK, 0, top - 0.1, back - 0.004)
    .add(pebble(0.3, 0.08, 0.02, 5), BLACK, 0, top - 0.17, back - 0.002);
  metal.add(pebble(0.22, 0.03, 0.03), CHROME, 0, top - 0.165, back - 0.012);
  fuelFlap(kit, y + 0.12, back * 0.42);
  numberPlate(by, front + 0.152, 0);
  numberPlate(by, back - 0.142, Math.PI);
}
