import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ChaseRing } from '../src/effects/chaseRing';
import { GroundDisc } from '../src/effects/groundDisc';

type Height = (x: number, z: number) => number;
const world = (height: Height) => ({ height }) as never;
/** Metres between the disc and the ground at a place, seen from above. */
function over(shape: THREE.BufferGeometry, at: THREE.Vector3, size: number, height: Height, x: number, z: number) {
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.position.copy(at);
  mesh.scale.set(size, 1, size);
  mesh.updateMatrixWorld();
  const [hit] = new THREE.Raycaster(new THREE.Vector3(x, 90, z), new THREE.Vector3(0, -1, 0)).intersectObject(mesh);
  return hit ? hit.point.y - height(x, z) : Number.NaN;
}

describe('a disc on the ground', () => {
  it('lies on a road whose sides fall away, and does not sink into it', () => {
    // A road that is 10 m wide, on a dam 4 m high
    const dam: Height = (x) => (Math.abs(x) < 5 ? 4 : 0),
      disc = new GroundDisc(9);
    disc.lay(0, 0, 4, world(dam));
    for (const x of [-4.5, -3, -1, 1, 3, 4.5])
      for (const z of [-3, 0, 3]) {
        const gap = over(disc.shape, new THREE.Vector3(0, 4, 0), 1, dam, x, z);
        expect(gap, `${x} ${z}`).toBeGreaterThan(-0.05);
        expect(gap, `${x} ${z}`).toBeLessThan(0.3);
      }
  });
  it('bends over a hill, and a slope is no edge', () => {
    const slope: Height = (x, z) => 20 + x * 0.45 + Math.sin(z / 9),
      disc = new GroundDisc(1);
    disc.lay(3, 5, slope(3, 5), world(slope), 9);
    for (const [x, z] of [
      [10, 5],
      [-4, 5],
      [3, 11],
      [7, 1],
    ])
      expect(Math.abs(over(disc.shape, new THREE.Vector3(3, slope(3, 5), 5), 9, slope, x, z))).toBeLessThan(0.3);
  });
});

describe('the circle around a car that is chased', () => {
  const flat: Height = () => 2,
    show = (caught: number, y = 2, police: { x: number; z: number }[] = []) => {
      const ring = new ChaseRing(world(flat));
      ring.show({ x: 0, y, z: 0 }, caught, police, 0);
      return ring;
    };
  it('gets tighter the nearer the end is', () => {
    const [none, some, nearly] = [0, 0.4, 1].map((c) => show(c).state);
    expect(none.strength).toBe(0);
    expect(some.metres).toBeLessThan(none.metres);
    expect(nearly.metres).toBeCloseTo(2.5, 1);
  });
  it('stays on the road when the car jumps', () => {
    for (const y of [2, 4, 9]) {
      const { mesh } = show(0.5, y);
      for (const [x, z] of [
        [0, 0],
        [5, 0],
        [0, -7],
      ])
        expect(over(mesh.geometry, mesh.position, 1, flat, x, z), `${y}`).toBeCloseTo(0.24, 1);
    }
  });
  it('has a mark for each police car that is near, and is gone with the chase', () => {
    const ring = show(0, 2, [
      { x: 9, z: 0 },
      { x: 0, z: 40 },
      { x: 0, z: 300 },
    ]);
    expect(ring.state.marks).toBe(2);
    ring.update();
    expect(ring.state.visible).toBe(true);
    ring.update();
    expect(ring.state.visible).toBe(false);
  });
});
