import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '../src/game/cameraRig';
import type { GameContext } from '../src/game/context';
import type { PlayerCar } from '../src/game/playerCar';

/** Where the camera on the bonnet stands and looks, seen from the car. */
function onBonnet(pose: { pitch?: number; lean?: number; yaw?: number }) {
  const camera = new THREE.PerspectiveCamera(),
    physics = { x: 30, y: 5, z: -20, yaw: 0, pitch: 0, lean: 0, speed: 0, vx: 0, vz: 0, ...pose },
    game = {
      stage: { camera, setFieldOfView() {} },
      hud: { visible: true },
      save: { view: 'bonnet' },
      input: { look: { held: false, x: 0, y: 0, turn: 0, lift: 0, back: false } },
      time: 0,
    },
    player = { view: 'bonnet', physics, spec: { bonnetView: { height: 1.7, forward: 0.4 } }, shake: 0 };
  new CameraRig(game as unknown as GameContext, player as unknown as PlayerCar).update(1 / 60);
  const car = new THREE.Object3D();
  car.position.set(physics.x, physics.y, physics.z);
  car.rotation.set(physics.pitch, physics.yaw, physics.lean, 'YXZ');
  car.updateMatrixWorld();
  camera.updateMatrixWorld();
  const seen = car.matrixWorld.clone().invert().multiply(camera.matrixWorld);
  return seen.elements.map((v) => Number(v.toFixed(4)) + 0);
}

describe('the camera on the bonnet', () => {
  it('is fixed to the car, whichever way that tilts', () => {
    const level = onBonnet({});
    for (const pose of [{ pitch: -0.4 }, { pitch: 0.25 }, { lean: 0.3 }, { yaw: 2, pitch: -0.3, lean: -0.2 }])
      expect(onBonnet(pose), JSON.stringify(pose)).toEqual(level);
  });
  it('looks ahead, and a little down', () => {
    const m = new THREE.Matrix4().fromArray(onBonnet({})),
      way = new THREE.Vector3(0, 0, -1).transformDirection(m);
    expect(way.z).toBeGreaterThan(0.99);
    expect(way.y).toBeLessThan(-0.02);
    expect([m.elements[13], m.elements[14]]).toEqual([1.7, 0.4]);
  });
});
