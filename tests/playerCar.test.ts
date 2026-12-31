import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { GameContext } from '../src/game/context';
import { PlayerCar } from '../src/game/playerCar';

vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new THREE.Object3D();
  },
}));

const STEP = 1 / 120,
  idle = { steer: 0, gas: 0, brake: 0, handbrake: false, clutch: 0, shiftUp: false, shiftDown: false };

/** A meadow, and from x = 3 on a mountain with a wall of rock in front. */
const ground = { height: (x: number) => (x < 3 ? 0 : 30), surface: () => 'grass', hilly: () => true };

function player() {
  const game = {
    ground,
    stage: { scene: new THREE.Scene() },
    save: { car: 'bean', colors: {}, stats: {}, gearMode: 'auto' },
    obstacles: { hit: () => undefined },
  };
  return new PlayerCar(game as unknown as GameContext);
}

describe('the picture of the car', () => {
  it('stands still when the car was pushed into a cliff and is put back', () => {
    const car = player();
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
