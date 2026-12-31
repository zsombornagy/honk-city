import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { GameContext } from '../src/game/context';
import { PlayerCar } from '../src/game/playerCar';
import { Colliders, makeColliders } from '../src/world/colliders';
import { addIslandColliders } from '../src/world/island';
import { findTunnels } from '../src/world/island/tunnel';
import { makeGround, makeLayout } from '../src/world/plan';

vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new THREE.Object3D();
  },
}));

const STEP = 1 / 120,
  idle = { steer: 0, gas: 0, brake: 0, handbrake: false, clutch: 0, shiftUp: false, shiftDown: false };
/** A meadow, and from x = 3 on a mountain with a wall of rock in front. */
const cliff = { height: (x: number) => (x < 3 ? 0 : 30), surface: () => 'grass', hilly: () => true };
const flat = { height: () => 0, surface: () => 'road' };

function player(car: string, ground: object, obstacles: Colliders) {
  const game = {
    ground,
    obstacles,
    stage: { scene: new THREE.Scene() },
    save: { car, colors: {}, stats: {}, gearMode: 'auto' },
  };
  const made = new PlayerCar(game as unknown as GameContext);
  // Sounds, dents and smoke are not what this is about.
  Object.assign(made, { bump: () => {}, hearGears: () => {}, knockAway: () => {} });
  return made;
}
/** Says whether the car came further than `enough` metres. */
function drive(car: PlayerCar, enough: number, seconds: number, controls: Partial<typeof idle>) {
  const { x, z } = car.physics;
  for (let t = 0; t < seconds * 120; t++) {
    car.drive({ ...idle, ...controls }, STEP + 1e-9);
    if (Math.hypot(car.physics.x - x, car.physics.z - z) > enough) return true;
  }
  return false;
}
const escapes = (car: PlayerCar) =>
  [{ brake: 1 }, { brake: 1, steer: 1 }, { gas: 1, steer: -1 }, { gas: 1, steer: 1 }].some((way) =>
    drive(car, 3, 2.5, way),
  );

describe('the picture of the car', () => {
  it('stands still when the car was pushed into a cliff and is put back', () => {
    const car = player('bean', cliff, new Colliders());
    car.physics.place(2, 0, 0);
    car.drive(idle, STEP);
    car.physics.x += 2;
    // One step and a half: a picture between two steps shows the car as far on as it goes.
    car.drive(idle, STEP * 1.5);
    let shown = Number.NaN;
    car.atThisMoment(() => {
      shown = car.physics.x;
    });
    expect(car.physics.x).toBeCloseTo(2, 2);
    expect(shown).toBeCloseTo(2, 2);
  });
});

describe('a car across a thin wall', () => {
  it('comes off to the side where its middle is', () => {
    for (const id of ['bean', 'monster', 'bus'])
      for (const side of [-0.3, 0.3]) {
        const walls = new Colliders();
        walls.add({ x: 0, z: 0, hw: 20, hd: 0.2 });
        const car = player(id, flat, walls);
        car.physics.place(0, side, 0);
        drive(car, 99, 3, side > 0 ? { gas: 0.5 } : { brake: 0.5 });
        expect(car.physics.z * Math.sign(side), id).toBeGreaterThan(car.spec.length * 0.4);
      }
  });
  it('is still stopped by a wall in front of it', () => {
    const walls = new Colliders();
    walls.add({ x: 0, z: 12, hw: 20, hd: 0.2 });
    const car = player('monster', flat, walls);
    car.physics.place(0, 0, 0);
    drive(car, 99, 5, { gas: 1 });
    expect(car.physics.z).toBeLessThan(12);
  });
  it('comes out again wherever one drives off the roof of the tunnel', () => {
    const layout = makeLayout(),
      ground = makeGround(layout),
      walls = makeColliders(layout),
      [{ line }] = findTunnels(),
      caught: string[] = [];
    addIslandColliders(walls);
    let runs = 0;
    for (const id of ['bean', 'monster', 'rocket', 'bus'])
      for (const i of [1, 3, 4, -2, -4])
        for (const beside of [-9, 0, 9])
          for (let way = 0; way < 8; way++) {
            const p = line.at(i)!,
              car = player(id, ground, walls);
            car.physics.place(p.x + p.rx * beside, p.z + p.rz * beside, (way * Math.PI) / 4 + 0.2);
            runs++;
            // Whoever is that far away is not beside the roof any more.
            if (!drive(car, 25, 4, { gas: 1 }) && !escapes(car)) caught.push(`${id} from ${i}, ${beside}, way ${way}`);
          }
    expect(runs).toBe(480);
    expect(caught).toEqual([]);
  }, 30_000);
});
