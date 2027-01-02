import { Group } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { wrapAngle } from '../src/core/math';
import { Police } from '../src/game/pursuit/police';
import { CarPhysics } from '../src/vehicles/carPhysics';
import { carSpec } from '../src/vehicles/catalog';
import { makeColliders } from '../src/world/colliders';
import { LANE, makeGround, makeLayout, roadAt } from '../src/world/plan';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    body = new Group();
    constructor(readonly spec: unknown) {}
    decorate() {}
    repair() {}
    update() {}
  },
}));
afterEach(() => vi.restoreAllMocks());

const layout = makeLayout(),
  around = { obstacles: makeColliders(layout), ground: makeGround(layout) },
  DT = 1 / 60;

/**
 * How hard the chase is. A robot drives around the blocks of the city with a real car, slower in the corners. It never dodges the police who chase it, but like anybody with eyes
 * it aims at the gap of a road block. Returns whether the police have it before the minutes are over.
 */
function caught(id: 'bean' | 'rocket' | 'monster', seed: number, minutes: number): boolean {
  let n = seed;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  });
  const car = new CarPhysics(carSpec(id), around.ground),
    police = new Police();
  let from = [2, 2],
    to = [2, 3];
  car.place(roadAt(2) - LANE, roadAt(2) + 10, 0);
  police.startHunt(minutes * 60);
  for (let t = 0; t < minutes * 60 + 1; t += DT) {
    const dx = to[0] - from[0],
      dz = to[1] - from[1],
      end = { x: roadAt(to[0]) - dz * LANE, z: roadAt(to[1]) + dx * LANE },
      left = (end.x - car.x) * dx + (end.z - car.z) * dz;
    if (left < 10) {
      const ways = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]
        .map(([a, b]) => [to[0] + a, to[1] + b])
        .filter(([a, b]) => a >= 0 && b >= 0 && a <= 6 && b <= 6 && !(a === from[0] && b === from[1]));
      from = to;
      to = ways[Math.floor(Math.random() * ways.length)];
    }
    const back = Math.max(0, left - 14),
      aim = police.block.through(car, { x: end.x + dx * 40, z: end.z + dz * 40 }) ?? {
        x: end.x - dx * back,
        z: end.z - dz * back,
      },
      turn = wrapAngle(Math.atan2(aim.x - car.x, aim.z - car.z) - car.yaw),
      want = left < 14 || Math.abs(turn) > 0.3 ? 9 : Math.sqrt(81 + 14 * left),
      controls = {
        steer: Math.max(-1, Math.min(1, -turn * 2.2)),
        gas: car.speed < want ? 1 : 0,
        brake: car.speed > want + 2 ? 1 : 0,
        clutch: 0,
        handbrake: false,
        shiftUp: false,
        shiftDown: false,
      };
    for (let i = 0; i < 2; i++) car.step(controls, DT / 2);
    // They slow it down, as `PoliceSystem` does in the game.
    const keeps = Math.exp(-(0.22 * police.caught + 0.5 * Math.max(0, police.holding - 1)) * DT);
    car.vx *= keeps;
    car.vz *= keeps;
    const { x, y, z, vx, vz, yaw } = car,
      body = { x, y, z, vx, vz, r: 1.2, yaw, mass: car.spec.mass },
      event = police.update(DT, t, body, around);
    for (const c of police.cars) {
      const hit = c.visible && c.touch(body);
      if (!hit) continue;
      car.x += hit.nx * hit.depth;
      car.z += hit.nz * hit.depth;
      if (hit.into <= 0) continue;
      // What `PlayerCar.hitChaser` does: nobody gets faster because somebody pushes from behind.
      const share = (0.55 / car.spec.mass) * hit.into,
        v = Math.hypot(car.vx, car.vz),
        ahead = v < 1 ? 0 : Math.max(0, (hit.nx * car.vx + hit.nz * car.vz) / v);
      car.vx += (hit.nx - (ahead * car.vx) / (v || 1)) * share;
      car.vz += (hit.nz - (ahead * car.vz) / (v || 1)) * share;
    }
    if (event === 'caught' || event === 'found') return true;
    if (event === 'won') return false;
  }
  return false;
}

it('a slow car that never dodges is caught more often than not, a fast one gets away most of the time', () => {
  const of = (id: 'bean' | 'rocket' | 'monster', tries: number) =>
    Array.from({ length: tries }, (_, k) => caught(id, 1000 + k * 77, 3)).filter(Boolean).length / tries;
  // Of 64 chases it was 39, 23 and 11 in version 2.27.0, and 40, 18 and 15 with the five levels. With fewer of them luck says more than the police.
  const [bean, monster, rocket] = [of('bean', 24), of('monster', 16), of('rocket', 32)],
    all = `bean ${bean}, monster ${monster}, rocket ${rocket}`;
  expect(bean, all).toBeGreaterThan(0.4);
  expect(monster, all).toBeGreaterThan(0.05);
  expect(rocket, all).toBeGreaterThan(0.05);
  expect(rocket, all).toBeLessThan(0.5);
  expect(rocket, all).toBeLessThan(bean);
}, 90000);
