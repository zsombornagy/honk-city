import type * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import type { Collider } from '../colliders';
import { metal } from '../materials';
import { land, NODES } from '../plan';
import { wallBetween } from './bridges';
import { beam, type Station, stations, sweep } from './sweep';

/** How far the rail stands from the edge of the road, and the drop behind it that makes one necessary. */
const OUT = 1.1,
  DROP = 2.6;
/** Its upper edge above the road. */
const HIGH = 0.7;

/** Pieces of road with an abyss beside them: the line of each rail. */
function findRails(): Station[][] {
  const all: Station[][] = [];
  for (const road of land.roads.roads) {
    // On a track one may fall down.
    if (road.kind !== 'road') continue;
    const line = stations(road.points);
    for (const side of [-1, 1]) {
      let rail: Station[] = [];
      const finish = () => {
        if (rail.length > 3) all.push(rail);
        rail = [];
      };
      line.forEach((p, i) => {
        const at = (r: number) => ({ x: p.x + p.rx * r * side, z: p.z + p.rz * r * side }),
          far = at(road.half + 13),
          here = at(road.half + OUT),
          other = land.roads.near(here.x, here.z, 1.5);
        const free =
          !road.points[i].over &&
          p.s > 22 &&
          road.length - p.s > 22 &&
          land.open(far.x, far.z) < p.y - DROP &&
          other?.road === road &&
          // Not across another piece of the same road
          Math.abs(other.s - p.s) < 25;
        if (!free) return finish();
        rail.push({ ...p, ...here, rx: p.rx * side, rz: p.rz * side });
      });
      finish();
    }
  }
  return all.filter((r) =>
    Object.values(NODES).every((n) => r.every((p) => Math.hypot(p.x - n.at[0], p.z - n.at[1]) > 12)),
  );
}
let known: Station[][] | undefined;
const rails = () => (known ??= findRails());

export function makeRails(): THREE.Object3D[] {
  const b = new Batch();
  for (const line of rails()) {
    b.shape(sweep(line, beam(0, 0.42, 0.09, 0.32), 0xc9ced2, 6.4, true));
    for (const p of line) b.box(0x8e959a, 0.12, 1.5, 0.16, p.x + p.rx * 0.12, p.y - 0.8, p.z + p.rz * 0.12);
  }
  return [b.mesh(metal)!];
}
export const railWalls = (): Collider[] =>
  rails().flatMap((line) =>
    line.slice(1).map((b, i) => ({
      ...wallBetween(line[i].x, line[i].z, b.x, b.z, 0.15, line[i].y - 3, line[i].y + 1.1),
      top: HIGH,
    })),
  );
