import { Chart } from '../chart';
import { WORLD } from '../nature';
import { chosenPlace } from './chosen';

/** So many houses within `AROUND` metres make a village. */
const HOUSES = 4,
  AROUND = 70,
  CELL = 35;

const houses = chosenPlace()?.buildings.filter((b) => b.kind === 'house');
let chart: Chart | undefined;
/** Whether people live here, on the map of a real place. */
export function inVillage(x: number, z: number): boolean {
  if (!houses) return false;
  if (!chart) {
    const cells = new Map<string, { x: number; z: number }[]>();
    for (const b of houses) {
      const key = `${Math.floor(b.x / AROUND)},${Math.floor(b.z / AROUND)}`;
      cells.set(key, [...(cells.get(key) ?? []), b]);
    }
    chart = new Chart(WORLD, CELL, (u, v) => {
      let count = 0;
      const i = Math.floor(u / AROUND),
        j = Math.floor(v / AROUND);
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (const h of cells.get(`${i + a},${j + b}`) ?? []) if (Math.hypot(h.x - u, h.z - v) < AROUND) count++;
      return Math.min(1, count / HOUSES);
    });
  }
  return chart.at(x, z) > 0.9;
}
