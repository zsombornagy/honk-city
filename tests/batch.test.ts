import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Batch } from '../src/graphics/batch';

/** What is drawn: the three corners of every triangle, one after the other. */
function triangles(g: THREE.BufferGeometry, name: string) {
  const at = g.attributes[name] as THREE.BufferAttribute,
    n = g.index?.count ?? at.count;
  return Array.from({ length: n }, (_, i) => {
    const k = g.index ? g.index.getX(i) : i;
    return [at.getX(k), at.getY(k), at.itemSize > 2 ? at.getZ(k) : 0].map((v) => Number(v.toFixed(5)));
  });
}
const NAMES = ['position', 'normal', 'uv', 'color'];

describe('shapes that become one', () => {
  it('share the corners between their triangles', () => {
    const g = new Batch().box(0xff0000, 1, 1, 1).cylinder(0x00ff00, 1, 1, 2, 4).geometry()!;
    // Twelve triangles of a box have 24 different corners, not 36.
    expect(g.index!.count).toBe(36 + 12 * 4 * 3);
    expect(g.attributes.position.count).toBe(24 + new THREE.CylinderGeometry(1, 1, 2, 12).attributes.position.count);
  });
  it('look the same as when every triangle has corners of its own', () => {
    const square: [number, number, number][] = [
      [0, 0, 0],
      [2, 0, 0],
      [2, 1, 0],
      [0, 1, 0],
    ];
    const g = new Batch()
      .origin(5, 1, -3, 0.6)
      .box(0xff8800, 1, 2, 3, 4, 5, 6, 0.3)
      .poly(0x0088ff, square)
      .soft(0x88ff00, 1, 1, 1, 2)
      .ball(0x112233, 0.5, 1, 1, 1)
      .geometry()!;
    const alone = new THREE.BoxGeometry(1, 2, 3).toNonIndexed(),
      place = new THREE.Matrix4()
        .makeRotationY(0.6)
        .setPosition(5, 1, -3)
        .multiply(new THREE.Matrix4().makeRotationY(0.3).setPosition(4, 6, 6));
    alone.applyMatrix4(place);
    const box = triangles(g, 'position').slice(0, 36);
    for (const [i, p] of triangles(alone, 'position').entries())
      for (let k = 0; k < 3; k++) expect(box[i][k]).toBeCloseTo(p[k], 4);
    for (const name of NAMES) expect(triangles(g, name).flat().every(Number.isFinite), name).toBe(true);
  });
  it('know of every wall where its foot and its top are, and of nothing else', () => {
    // The wall of a second floor, and a box in front of it
    const g = new Batch().origin(100, 50, 0, 1).box(0xffffff, 1, 1, 1).wall(0xffffff, 8, 3, 6, 0, 4).geometry()!;
    const ends = g.attributes.ends;
    for (let i = 0; i < 24; i++) expect([ends.getX(i), ends.getY(i)]).toEqual([0, 0]);
    for (let i = 24; i < 48; i++) {
      const high = g.attributes.position.getY(i) - 50;
      // Counted from 1, and from the ground of the house and not from the sea
      expect(ends.getX(i)).toBeCloseTo(high + 1, 4);
      expect(ends.getY(i)).toBeCloseTo(7 - high + 1, 4);
    }
    // A slab of pavement is no wall.
    expect(new Batch().wall(0xffffff, 8, 0.2, 6).geometry()!.attributes.ends).toBeUndefined();
  });
  it('do not change the shape that they were made from', () => {
    const shape = new THREE.BoxGeometry(1, 1, 1);
    const g = new Batch().add(shape, 0xffffff, 10).add(shape, 0xffffff, 20).geometry()!;
    g.computeBoundingBox();
    expect(g.boundingBox!.min.x).toBeCloseTo(9.5);
    expect(g.boundingBox!.max.x).toBeCloseTo(20.5);
    expect(shape.attributes.position.getX(0)).toBe(0.5);
  });
});
