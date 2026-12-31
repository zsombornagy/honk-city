import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import { clockHand, handMaterial } from '../../graphics/clockHands';
import { surface } from '../../graphics/textures';
import { signMesh } from '../buildings/sign';
import type { Collider } from '../colliders';
import { lampGlass, metal, plain } from '../materials';
import { besideTrack, PLATFORM, PLATFORM_HALF, RAILWAY, type TrainStation } from '../plan';
import { wallBetween } from './bridges';
import { beam, stations, sweep } from './sweep';

const STONE = 0xc9c2b4,
  EDGE = 0xf2efe6,
  YELLOW = 0xf2c230,
  GREEN = 0x3f6f57,
  IRON = 0x33413c,
  WOOD = 0x9a6a42;
const { from: FROM, to: TO, high: HIGH } = PLATFORM;

/** The edge of a platform as short straight pieces, because some of them lie in a bend. */
function lineOf({ s }: TrainStation) {
  const { track } = RAILWAY!,
    points = [];
  for (let k = -PLATFORM_HALF; k <= PLATFORM_HALF; k += 2.5) points.push({ ...besideTrack(track, s + k, 0), s: s + k });
  return stations(points);
}

/** Platforms with their roofs, benches, lamps and clocks. The houses belong to the settlements, like all houses. */
export function makeStations(): THREE.Object3D[] {
  const stone = new Batch(),
    solid = new Batch(),
    steel = new Batch(),
    bulbs = new Batch(),
    hands = new Batch(),
    boards: THREE.Object3D[] = [];
  RAILWAY!.stations.forEach((station, number) => {
    const { s, side, toRoad, name, lamps } = station,
      line = lineOf(station);
    stone.shape(sweep(line, beam((side * (FROM + TO)) / 2, -0.4, TO - FROM, HIGH + 0.4), STONE, 3.2, true));
    solid.shape(sweep(line, beam(side * (FROM + 0.2), HIGH, 0.4, 0.012), EDGE));
    solid.shape(sweep(line, beam(side * (FROM + 0.75), HIGH, 0.16, 0.012), YELLOW));
    /** Works at a place on the platform: x along the rails to the road, z away from them. */
    const at = (along: number, out: number, up = 0) => {
      const { x, y, z, yaw } = besideTrack(RAILWAY!.track, s + toRoad * along, side * out);
      return { x, y: y + HIGH + up, z, yaw: yaw - (side * Math.PI) / 2 };
    };
    const stand = (along: number, out: number) => {
      const { x, y, z, yaw } = at(along, out);
      for (const b of [solid, steel, bulbs, hands]) b.origin(x, y, z, yaw);
    };
    const hang = (board: THREE.Object3D, along: number, out: number, up: number, back = false) => {
      const { x, y, z, yaw } = at(along, out, up);
      board.position.set(x, y, z);
      // To the train, or to whoever stands with the back to it
      board.rotation.y = yaw + (back ? 0 : Math.PI);
      boards.push(board);
    };

    // A roof in front of the house, on iron posts
    for (let k = -22; k <= -6; k += 4) {
      stand(k, 4.6);
      steel.cylinder(IRON, 0.08, 0.1, 3.3, 0, 0, 0, 10).cylinder(IRON, 0.16, 0.2, 0.3, 0, 0, 0, 10);
      steel.add(new THREE.BoxGeometry(0.08, 0.08, 1.5), IRON, 0, 2.95, -0.55, 0.6);
    }
    for (let k = -22; k < -6; k += 4) {
      stand(k + 2, 4.1);
      solid.add(new THREE.BoxGeometry(4.12, 0.14, 3.5), GREEN, 0, 3.45, 0, -0.12);
      for (let i = 0; i < 8; i++)
        solid.box(i % 2 ? GREEN : EDGE, 0.515, 0.32, 0.05, -1.8 + i * 0.515, 2.93 + (i % 2) * 0.05, -1.74);
    }
    // The clock hangs from the roof, and one can read it from both sides.
    stand(-10, 3.6);
    steel.cylinder(IRON, 0.03, 0.03, 0.5, 0, 2.95, 0, 6);
    for (const [r, thick, color] of [
      [0.42, 0.2, IRON],
      [0.36, 0.22, EDGE],
    ])
      solid.add(new THREE.CylinderGeometry(r, r, thick, 28), color, 0, 2.6, 0, 0, 0, Math.PI / 2);
    for (const face of [-1, 1])
      hands
        .add(clockHand('hours', 0.2, 0.05), 0x22252a, face * 0.115, 2.6, 0, 0, (face * Math.PI) / 2)
        .add(clockHand('minutes', 0.29, 0.035), 0x22252a, face * 0.12, 2.6, 0, 0, (face * Math.PI) / 2);
    // Benches, a trolley with suitcases
    for (const k of [-19, 3, 16]) {
      stand(k, 5.1);
      for (let i = 0; i < 3; i++) solid.box(WOOD, 2, 0.05, 0.13, 0, 0.45, -0.22 + i * 0.16);
      for (let i = 0; i < 2; i++) solid.box(WOOD, 2, 0.13, 0.05, 0, 0.62 + i * 0.18, 0.24);
      for (const e of [-0.8, 0.8]) steel.box(IRON, 0.06, 0.95, 0.06, e, 0, 0.22).box(IRON, 0.06, 0.45, 0.4, e, 0, 0);
    }
    stand(9.5, 4.9);
    solid
      .box(0x8a5a38, 1.7, 0.1, 0.9, 0, 0.32, 0)
      .box(0xb5563f, 0.8, 0.5, 0.3, -0.35, 0.42, 0.1)
      .box(0x4a6f9a, 0.65, 0.42, 0.28, 0.42, 0.42, -0.1)
      .box(0xd9a441, 0.55, 0.3, 0.26, -0.3, 0.92, 0.1);
    for (const e of [-0.6, 0.6])
      for (const f of [-0.38, 0.38])
        steel.add(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 12), IRON, e, 0.16, f, Math.PI / 2);

    for (const lamp of lamps) {
      for (const b of [solid, steel, bulbs, hands]) b.origin(lamp.x, lamp.y, lamp.z);
      // From the platform to a little over the bulb
      steel.cylinder(IRON, 0.05, 0.08, 4, 0, -3.75, 0, 8).cylinder(IRON, 0.05, 0.34, 0.16, 0, 0.2, 0, 14);
      bulbs.ball(0xffe2a8, 0.19, 0, 0.05, 0, 12);
    }
    // The name, so that everybody knows where to get out
    const board = signMesh(name, 4.2, 0.8, '#3f6f57', '#fff3d0');
    for (const k of [-1, 18]) {
      hang(board.clone(), k, 5.25, 2.15);
      // The same for whoever comes by car, in front of the posts
      hang(board.clone(), k, 5.45, 2.15, true);
      stand(k, 5.33);
      solid.box(IRON, 4.36, 0.96, 0.08, 0, 1.67, 0);
      for (const e of [-1.9, 1.9]) steel.box(IRON, 0.1, 2.7, 0.1, e, 0, 0.05);
    }
    const count = signMesh(number === 2 ? '3½' : '1', 0.9, 0.6, '#2b3f63', '#fff');
    hang(count, -18, 2.75, 2.55);
    stand(-18, 2.79);
    solid.box(IRON, 1, 0.7, 0.06, 0, 2.2, 0);
    steel.cylinder(IRON, 0.02, 0.02, 0.5, -0.35, 2.9, 0, 6).cylinder(IRON, 0.02, 0.02, 0.5, 0.35, 2.9, 0, 6);
  });
  return [
    stone.mesh(surface('paving'))!,
    solid.mesh(plain)!,
    steel.mesh(metal)!,
    bulbs.mesh(lampGlass, false)!,
    hands.mesh(handMaterial(), false)!,
    ...boards,
  ];
}

/** Nobody drives over a platform. */
export function stationWalls(): Collider[] {
  return RAILWAY!.stations.flatMap((station) => {
    const middle = (station.side * (FROM + TO)) / 2,
      r = (TO - FROM) / 2,
      line = lineOf(station);
    return line.slice(1).map((b, i) => {
      const a = line[i],
        at = (p: typeof a) => [p.x + p.rx * middle, p.z + p.rz * middle] as const;
      return wallBetween(...at(a), ...at(b), r, a.y - 1, a.y + HIGH + 0.1);
    });
  });
}
