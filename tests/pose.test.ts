import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/math';
import { Body } from '../src/graphics/people/body';
import { personShape } from '../src/graphics/people/personShape';
import {
  between,
  cheering,
  JOINTS,
  leaping,
  lying,
  type Pose,
  scolding,
  standing,
  strideOf,
  tumbling,
  walking,
  waving,
} from '../src/graphics/people/pose';

const body = new Body(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()),
  at = new THREE.Vector3(),
  /** Where the joints of somebody are who holds this pose. */
  joints = (pose: Pose) => {
    body.hold(pose);
    body.mesh.updateMatrixWorld(true);
    return Object.keys(JOINTS).map((_, i) => body.mesh.skeleton.bones[i].getWorldPosition(at).clone());
  },
  names = Object.keys(JOINTS);

describe('somebody who walks', () => {
  for (const speed of [0.9, 1.3, 1.9, 2.6, 4])
    it(`never slides at ${speed} m/s: a foot on the ground stays where it is`, () => {
      const steps = 400,
        long = strideOf(speed);
      for (const foot of ['footL', 'footR']) {
        let slides = 0,
          stood = 0,
          lowest = 9,
          last: number | undefined;
        for (let i = 0; i < steps * 2; i++) {
          const stride = i / steps,
            p = joints(walking(stride, speed))[names.indexOf(foot)],
            z = p.z + stride * long;
          lowest = Math.min(lowest, p.y);
          // Flat on the ground
          if (p.y < 0.088) {
            if (last !== undefined) slides += Math.abs(z - last);
            last = z;
            stood++;
          } else last = undefined;
        }
        // Centimetres in two double steps, while the body has gone some metres
        expect(slides, foot).toBeLessThan(0.05);
        expect(stood / steps / 2, foot).toBeGreaterThan(0.15);
        expect(lowest, foot).toBeGreaterThan(0.05);
      }
    });
  it('has one foot in front while the other arm is', () => {
    const [l, r, hand, other] = ['footL', 'footR', 'elbowL', 'elbowR'].map(
      (n) => joints(walking(0, 1.3))[names.indexOf(n)].z,
    );
    expect(l).toBeGreaterThan(r + 0.3);
    expect(other).toBeGreaterThan(hand + 0.05);
  });
});

describe('every pose', () => {
  const all = { standing, waving, scolding, tumbling, cheering: (t: number) => cheering(t, 0.5), leaping, lying };
  for (const [name, pose] of Object.entries(all))
    it(`bends knees and elbows only the way they go: ${name}`, () => {
      for (let t = 0; t < 6; t += 0.05) {
        const { arms, legs } = pose(t);
        for (const { bend } of [...arms, ...legs]) {
          expect(bend).toBeGreaterThanOrEqual(0);
          expect(bend).toBeLessThan(2.5);
        }
      }
    });
  it('goes over into another one without a jump', () => {
    const [a, b] = [walking(0.3, 1.3), cheering(1, 1)];
    expect(between(a, b, 0)).toEqual(a);
    const there = joints(b);
    expect(Math.max(...joints(between(a, b, 1)).map((p, i) => p.distanceTo(there[i])))).toBeLessThan(1e-9);
    const half = between(a, b, 0.5).arms[0].out;
    expect(half).toBeCloseTo((a.arms[0].out + b.arms[0].out) / 2);
  });
});

describe('a body', () => {
  const people = Array.from({ length: 40 }, (_, i) => ({
    near: personShape(makeRng(i)),
    far: personShape(makeRng(i), false),
  }));
  it('is held by its bones everywhere, each corner by all of its weight', () => {
    for (const { near } of people) {
      const { position, skinWeight, skinIndex } = near.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const sum = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i);
        if (Math.abs(sum - 1) > 1e-5 || skinIndex.getX(i) < 0) throw new Error(`corner ${i} weighs ${sum}`);
      }
    }
  });
  it('stands on the ground, and has the height of people', () => {
    for (const { near, far } of people) {
      for (const { geometry } of [near, far]) {
        geometry.computeBoundingBox();
        const { min, max } = geometry.boundingBox!;
        expect(Math.abs(min.y)).toBeLessThan(0.02);
        expect(max.y).toBeGreaterThan(1.68);
        expect(max.y).toBeLessThan(2);
      }
      expect(near.size).toBe(far.size);
    }
    const sizes = people.map((p) => p.near.size);
    expect(Math.min(...sizes)).toBeLessThan(0.8);
    expect(Math.max(...sizes)).toBeGreaterThan(1);
  });
  it('is much simpler far away', () => {
    const corners = (k: 'near' | 'far') =>
      people.reduce((n, p) => n + p[k].geometry.index!.count / 3, 0) / people.length;
    expect(corners('far')).toBeLessThan(corners('near') * 0.6);
  });
});
