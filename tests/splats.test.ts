import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { blotsOn, NO_PAINT, splat, touchOf, wash } from '../src/vehicles/splats';

/** A narrow body with a shadow below it that is much wider, like a car. */
function car() {
  const thing = new THREE.Group(),
    body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 4), new THREE.MeshBasicMaterial()),
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  body.position.y = 1;
  shadow.name = NO_PAINT;
  thing.add(body, shadow);
  thing.position.set(50, 7, -20);
  thing.rotation.y = 0.7;
  return thing;
}
const MIDDLE = { x: 50, y: 8, z: -20 },
  ABOVE = { x: 50, y: 60, z: -20 };

describe('a blot of paint', () => {
  it('sticks where the blob touches, seen from the thing itself', () => {
    const [x, y, z, , up] = touchOf(car(), ABOVE, MIDDLE);
    expect([x, y, z].map((v) => Math.round(v * 100) / 100 + 0)).toEqual([0, 1.5, 0]);
    expect(up).toBeCloseTo(1);
  });
  it('never hangs in the air beside it, and never lies on its shadow', () => {
    for (let a = 0; a < 6.28; a += 0.3)
      for (const wide of [0.8, 1.6, 2.4]) {
        const aside = { x: MIDDLE.x + Math.sin(a) * wide, y: MIDDLE.y + 0.3, z: MIDDLE.z + Math.cos(a) * wide },
          [x, y, z] = touchOf(car(), ABOVE, aside);
        expect(Math.abs(x), `${a} ${wide}`).toBeLessThan(0.51);
        expect(Math.abs(z), `${a} ${wide}`).toBeLessThan(2.01);
        expect(y, `${a} ${wide}`).toBeGreaterThan(0.49);
      }
  });
  it('finds the body also when it is on its back or on its side', () => {
    for (let roll = 0; roll < 6.28; roll += 0.5) {
      const thing = car();
      thing.rotation.set(0.4, 0.7, roll, 'YXZ');
      for (const from of [ABOVE, { x: 50, y: 8, z: -90 }, { x: 120, y: 10, z: -20 }]) {
        const [x, y, z] = touchOf(thing, from, { x: 53, y: 10, z: -18 });
        expect(Math.abs(x), `${roll}`).toBeLessThan(0.51);
        expect(Math.abs(y - 1), `${roll}`).toBeLessThan(0.51);
        expect(Math.abs(z), `${roll}`).toBeLessThan(2.01);
      }
    }
  });
  it('does not stick on another blot, can be washed off, and there are never too many', () => {
    const thing = car(),
      at = touchOf(thing, ABOVE, MIDDLE);
    for (let i = 0; i < 90; i++) splat(thing, at, 0xff0000);
    expect(blotsOn(thing)).toBeLessThanOrEqual(40);
    expect(touchOf(thing, ABOVE, MIDDLE)[1]).toBeCloseTo(at[1]);
    wash(thing);
    expect([blotsOn(thing), thing.children.length]).toEqual([0, 2]);
  });
});
