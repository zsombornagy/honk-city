import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Batch } from '../src/graphics/batch';
import { Architect } from '../src/world/buildings/architect';
import type { Building } from '../src/world/plan';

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
  it('do not change the shape that they were made from', () => {
    const shape = new THREE.BoxGeometry(1, 1, 1);
    const g = new Batch().add(shape, 0xffffff, 10).add(shape, 0xffffff, 20).geometry()!;
    g.computeBoundingBox();
    expect(g.boundingBox!.min.x).toBeCloseTo(9.5);
    expect(g.boundingBox!.max.x).toBeCloseTo(20.5);
    expect(shape.attributes.position.getX(0)).toBe(0.5);
  });
});

describe('a wall', () => {
  /** What the corners of the walls know: how high they are over the ground, how far under the top, and which way they look. */
  const walls = (draw: (a: Architect) => void, y = 50) => {
    const a = new Architect();
    a.build(
      { kind: 'house', x: 100, y, z: 0, w: 8, d: 6, h: 3, facing: 0, yaw: 0, color: 0, accent: 0 } as Building,
      draw,
    );
    const { position, normal, ends } = a.get('stucco').geometry()!.attributes;
    return Array.from({ length: position.count }, (_, i) => ({
      y: position.getY(i) - y - 0.05,
      up: ends ? ends.getX(i) - 1 : -1,
      down: ends ? ends.getY(i) - 1 : -1,
      side: Math.abs(normal.getX(i)) > 0.9,
      front: Math.abs(normal.getZ(i)) > 0.9,
    }));
  };
  it('knows how far its foot and its top are, counted from the ground of its house and not from the sea', () => {
    for (const { y, up, down } of walls((a) => a.get('stucco').wall(0, 8, 3, 6, 0, 4))) {
      expect(up).toBeCloseTo(y, 3);
      expect(down).toBeCloseTo(7 - y, 3);
    }
  });
  it('of a window on the roof does not stand on the street', () => {
    const all = walls((a) => a.within(1, 5, 0, () => a.get('stucco').wall(0, 1.5, 1.5, 2)));
    expect(Math.min(...all.map((c) => c.up))).toBeCloseTo(5, 3);
  });
  it('goes on up under a gable, and has shade only below the two sides of the roof', () => {
    const all = walls((a) => {
      a.get('stucco').wall(0, 8, 3, 6);
      a.gables(a.get('stucco'), 0, 8, 2, 6, 3);
    });
    const top = all.filter((c) => Math.abs(c.y - 3) < 0.01);
    expect(top.some((c) => c.front) && top.some((c) => c.side)).toBe(true);
    for (const c of top) if (c.front) expect(c.down).toBeCloseTo(0, 3);
    for (const c of all) if (c.side) expect(c.down === -1 || c.down > 20).toBe(true);
  });
  it('without a house, such as the pier of a bridge, knows nothing of this', () => {
    expect(new Batch().wall(0xffffff, 8, 3, 6, 0, -5).geometry()!.attributes.ends).toBeUndefined();
  });
});
