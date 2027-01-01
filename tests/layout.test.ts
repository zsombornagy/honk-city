import { describe, expect, it } from 'vitest';
import { makeColliders } from '../src/world/colliders';
import {
  BLOCK_HALF,
  BLOCKS,
  makeGround,
  makeLayout,
  NETWORK,
  onRoad,
  pathLength,
  rampHeight,
  roadAt,
  route,
  shore,
} from '../src/world/plan';

const layout = makeLayout();
const ground = makeGround(layout);
const solid = makeColliders(layout);

describe('the city plan', () => {
  it('keeps the roads free', () => {
    for (let i = 0; i <= BLOCKS; i++)
      for (let a = -216; a <= 216; a += 2)
        for (const off of [-4, 0, 4]) {
          expect(solid.hit(roadAt(i) + off, a, 1.5), `road ${i} at ${a}`).toBeUndefined();
          expect(solid.hit(a, roadAt(i) + off, 1.5), `road ${i} at ${a}`).toBeUndefined();
        }
  });

  it('starts in the lane that leads to the pizzeria, on the right', () => {
    const { start, pizzeria } = layout,
      { at, d, edge } = NETWORK.nearest(start),
      [fx, fz] = [Math.sin(start.yaw), Math.cos(start.yaw)];
    // To the right of somebody who looks along +z is -x.
    expect((start.x - at.x) * -fz + (start.z - at.z) * fx).toBeCloseTo(d, 5);
    expect(d).toBeCloseTo(edge.lane, 1);
    const ahead = (pizzeria.stop.x - start.x) * fx + (pizzeria.stop.z - start.z) * fz;
    expect(ahead).toBeGreaterThan(15);
    // Not on a crossing
    for (let i = 0; i <= BLOCKS; i++) expect(Math.abs(start.x - roadAt(i))).toBeGreaterThan(9);
  });

  it('gives every building an address on a road', () => {
    for (const b of layout.buildings) {
      expect(onRoad(b.stop.x, b.stop.z), b.stop.label).toBe(true);
      expect(b.stop.label).not.toContain('undefined');
    }
    const labels = layout.buildings.map((b) => b.stop.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('has 20 stars a car can reach', () => {
    expect(layout.stars).toHaveLength(20);
    for (const s of layout.stars) {
      expect(solid.hit(s.x, s.z, 1.2), `star ${s.x} ${s.z}`).toBeUndefined();
      expect(ground.surface(s.x, s.z), `star ${s.x} ${s.z}`).not.toBe('water');
    }
  });

  it('keeps ramps and their runways free and dry', () => {
    for (const r of layout.ramps) {
      expect(solid.hit(r.x, r.z, r.w / 2), `ramp ${r.x} ${r.z}`).toBeUndefined();
      expect(shore(r.x, r.z)).toBeLessThan(-5);
      expect(rampHeight(r, r.x, r.z)).toBeCloseTo(r.h / 2);
    }
  });
});

describe('the way there', () => {
  it('follows the roads from anywhere to every address', () => {
    for (const from of [
      { x: 3, z: 40 },
      { x: -200, z: 215 },
      { x: 240, z: 0 },
    ]) {
      for (const { stop } of layout.buildings) {
        const path = route(from, stop, { x: 0, z: 1 });
        expect(path.at(-1)).toEqual(stop);
        expect(pathLength(path)).toBeLessThan(1100);
        for (const p of path.slice(1)) expect(onRoad(p.x, p.z)).toBe(true);
      }
    }
  });
});

describe('a shop at a corner', () => {
  it('looks at the street beside it as well, and no other shop does', () => {
    const shops = layout.buildings.filter((b) => b.kind === 'shop');
    expect(shops.some((b) => b.corner)).toBe(true);
    for (const b of shops) {
      const yaw = (b.facing * Math.PI) / 2 + ((b.corner ?? 1) * Math.PI) / 2,
        block = layout.blocks.find((o) => Math.hypot(o.x - b.x, o.z - b.z) < BLOCK_HALF * 1.4)!,
        // Out of the side wall and over the pavement
        x = b.x + Math.sin(yaw) * (b.w / 2 + 4),
        z = b.z + Math.cos(yaw) * (b.w / 2 + 4),
        street = Math.max(Math.abs(x - block.x), Math.abs(z - block.z)) > BLOCK_HALF;
      if (b.corner) expect(street, b.sign).toBe(true);
      else if (block.kind === 'shops') expect(Math.abs(b.x - block.x), b.sign).toBeLessThan(1);
    }
  });
});
