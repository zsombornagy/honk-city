import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Batch } from '../src/graphics/batch';
import { clockHand } from '../src/graphics/clockHands';

describe('the hands of a clock', () => {
  // The shader works out the middle of the clock from every corner of a hand. If the corners do not agree, the hand is torn apart when it turns.
  it('know the middle of their clock in every corner, wherever the house stands', () => {
    for (const which of ['hours', 'minutes'] as const)
      for (const yaw of [0, 0.7, Math.PI / 2, 3]) {
        const batch = new Batch()
            .origin(12, 3, -40, yaw)
            .add(clockHand(which, 0.8, 0.1), 0x222222, 0.5, 4, 1.6, 0, 1.2),
          { position, normal, uv } = batch.geometry()!.attributes,
          middle = new THREE.Vector3(0.5, 4, 1.6).applyMatrix4(batch.at);
        for (let i = 0; i < position.count; i++) {
          const n = new THREE.Vector3().fromBufferAttribute(normal, i),
            right = new THREE.Vector3(0, 1, 0).cross(n),
            u = uv.getX(i) - (which === 'minutes' ? 100 : 0),
            from = new THREE.Vector3().fromBufferAttribute(position, i).addScaledVector(right, -u);
          from.y -= uv.getY(i);
          expect(from.distanceTo(middle)).toBeLessThan(1e-3);
        }
      }
  });
  it('are of two sorts that the shader can tell apart', () => {
    const us = (which: 'hours' | 'minutes') => {
      const { uv } = clockHand(which, 1, 0.1).attributes;
      return Array.from({ length: uv.count }, (_, i) => uv.getX(i));
    };
    expect(Math.max(...us('hours'))).toBeLessThan(50);
    expect(Math.min(...us('minutes'))).toBeGreaterThan(50);
  });
});
