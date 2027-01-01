import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/math';
import { Dog } from '../src/graphics/people/dog';

const DT = 1 / 60,
  lowest = (dog: Dog) => {
    dog.group.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(dog.group, true).min.y;
  };
const paws = (dog: Dog) =>
  (dog as unknown as { legs: THREE.Mesh[] }).legs.map((leg) => new THREE.Box3().setFromObject(leg, true).min.y);
describe('a dog', () => {
  const dogs = Array.from({ length: 12 }, (_, i) => new Dog(makeRng(i), new THREE.MeshBasicMaterial()));
  it('has its paws on the ground, when it trots and when it sits', () => {
    for (const dog of dogs) {
      for (let t = 0; t < 2; t += DT) {
        dog.move(1.3 * DT, DT, t);
        expect(Math.abs(lowest(dog))).toBeLessThan(0.07);
      }
      for (let t = 0; t < 2; t += DT) dog.move(0, DT, t);
      expect(Math.abs(lowest(dog))).toBeLessThan(0.07);
      // All four of them
      for (const paw of paws(dog)) expect(Math.abs(paw)).toBeLessThan(0.035);
    }
  });
  it('reaches no higher than the knee or the hip of somebody', () => {
    const sizes = dogs.map((d) => new THREE.Box3().setFromObject(d.group, true).max.y);
    expect(Math.min(...sizes)).toBeGreaterThan(0.35);
    expect(Math.max(...sizes)).toBeLessThan(1);
  });
  it('has its collar at the neck', () => {
    for (const dog of dogs) {
      const at = dog.collar(new THREE.Vector3());
      expect(at.z).toBeGreaterThan(0.05);
      expect(at.y).toBeGreaterThan(0.3);
    }
  });
});
