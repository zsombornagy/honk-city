import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import type { Collider } from '../colliders';
import type { Look, Owner } from '../looseThings';
import { metal } from '../materials';
import { land, NODES } from '../plan';
import { wallBetween } from './bridges';
import { type Station, stations } from './sweep';

/** How far the rail stands from the edge of the road, and the drop behind it that makes one necessary. */
const OUT = 1.1,
  DROP = 2.6;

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

/** One piece of rail between two stations. */
interface Piece {
  a: Station;
  b: Station;
}
let cut: Piece[] | undefined;
const pieces = () => (cut ??= rails().flatMap((line) => line.slice(1).map((b, i) => ({ a: line[i], b }))));

/** The shape is drawn for a piece of this length, in metres, and stretched a little for each place. */
const LONG = 6.5;

/** The rails beside the abyss. Every piece can be knocked away on its own. */
export class Rails implements Owner {
  readonly mesh: THREE.InstancedMesh;
  private readonly numbers = new Map<object, number>();

  constructor() {
    const b = new Batch();
    b.box(0xc9ced2, 0.09, 0.32, LONG, 0, 0.42).box(0x8e959a, 0.12, 1.5, 0.16, 0.12, -0.8);
    const all = pieces();
    this.mesh = new THREE.InstancedMesh(b.geometry()!, metal, Math.max(1, all.length));
    this.mesh.count = all.length;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    all.forEach((piece, i) => {
      this.numbers.set(piece, i);
      this.show(piece, true);
    });
  }
  look(thing: object): Look | undefined {
    if (!this.numbers.has(thing)) return undefined;
    const { a, b } = thing as Piece,
      dx = b.x - a.x,
      dz = b.z - a.z,
      flat = Math.hypot(dx, dz) || 1,
      // The post stands on the side of the abyss: the shape has it on its right.
      side = Math.sign(-dz * a.rx + dx * a.rz) || 1,
      yaw = Math.atan2(-dx * side, -dz * side),
      slope = Math.atan2((b.y - a.y) * side, flat);
    return {
      parts: [{ shape: this.mesh.geometry, material: metal }],
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      z: (a.z + b.z) / 2,
      turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(slope, yaw, 0, 'YXZ')),
      size: new THREE.Vector3(1, 1, (Math.hypot(flat, b.y - a.y) * 1.02) / LONG),
      middle: 0.5,
    };
  }
  show(thing: object, on: boolean) {
    const { x, y, z, turn, size } = this.look(thing)!;
    if (!on) size.setScalar(0);
    this.mesh.setMatrixAt(
      this.numbers.get(thing)!,
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), turn, size),
    );
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
export const railWalls = (): Collider[] =>
  pieces().map((piece) => {
    const { a, b } = piece;
    return { ...wallBetween(a.x, a.z, b.x, b.z, 0.15, a.y - 3, a.y + 1.1), loose: piece };
  });
