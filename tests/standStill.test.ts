import * as THREE from 'three';
import { expect, it } from 'vitest';
import { standStill } from '../src/graphics/standStill';

it('leaves houses where they are, and lets windmills turn', () => {
  const scene = new THREE.Scene(),
    town = new THREE.Group(),
    house = new THREE.Object3D(),
    mill = new THREE.Object3D();
  scene.add(town.add(house, mill));
  town.position.x = 100;
  house.position.x = mill.position.x = 5;
  standStill(scene, [mill]);
  scene.updateMatrixWorld();
  const at = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).x;
  expect([at(house), at(mill)]).toEqual([105, 105]);
  house.position.x = mill.position.x = 6;
  // A house that is built later stands where it should, too.
  const late = new THREE.Object3D();
  late.position.x = 7;
  town.add(late);
  scene.updateMatrixWorld();
  expect([at(house), at(mill), at(late)]).toEqual([105, 106, 107]);
});
