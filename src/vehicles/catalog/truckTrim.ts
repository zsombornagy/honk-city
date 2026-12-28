import * as THREE from 'three';
import { pebble } from '../loft';
import { AMBER, BLACK, CHROME, LAMP } from './colors';
import type { DetailKit } from './types';

export interface TruckTrim {
  /** Height of the grille. */
  grille: number;
  /** How far above the middle of the nose it sits. */
  raise: number;
  bumpers: number;
}

/** Grille, lamps, bumpers and plates that all trucks share. */
export function truckTrim(
  { plain, metal, lamps, brakes, front, back, noseHeight, sill, heightAt, bothSides, numberPlate }: DetailKit,
  { grille, raise, bumpers }: TruckTrim,
) {
  const y = noseHeight + raise,
    h = grille;
  plain.add(pebble(1.12, h, 0.08, 6), BLACK, 0, y, front - 0.01);
  for (let i = 0; i < 4; i++)
    metal.box(CHROME, 1.02, 0.022, 0.03, 0, y - h / 2 + 0.05 + (i * (h - 0.1)) / 3, front + 0.03);
  metal.add(pebble(0.2, 0.1, 0.03), CHROME, 0, y, front + 0.045);
  bothSides((s) => {
    lamps
      .add(pebble(0.22, 0.2, 0.12, 4), LAMP, s * 0.68, y + 0.02, front - 0.02, 0, s * 0.25)
      .add(pebble(0.06, 0.18, 0.13, 4), AMBER, s * 0.81, y + 0.02, front - 0.06, 0, s * 0.5);
    brakes.add(pebble(0.13, 0.36, 0.07, 5), 0xffffff, s * 0.78, y + 0.03, back - 0.005);
  });
  const by = sill + 0.1;
  (bumpers === CHROME ? metal : plain)
    .add(pebble(1.86, 0.19, 0.2, 6), bumpers, 0, by, front + 0.04)
    .add(pebble(1.8, 0.17, 0.18, 6), bumpers, 0, by, back - 0.04);
  plain
    .add(new THREE.BoxGeometry(1.36, 0.012, 0.012), BLACK, 0, heightAt(back) - 0.1, back - 0.004)
    .add(pebble(0.24, 0.05, 0.03), BLACK, 0, heightAt(back) - 0.17, back - 0.008);
  numberPlate(by, front + 0.145, 0);
  numberPlate(by, back - 0.135, Math.PI);
}
