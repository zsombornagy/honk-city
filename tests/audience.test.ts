import type { Material, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Audience, FADES, jumpOf, SIGHT, STEPS, seats, stepAt } from '../src/world/island/audience';
import { FIELD } from '../src/world/plan';

const all = seats();
describe('the audience of the stadium', () => {
  it('sits on the steps, the fans of a team near to its own goal', () => {
    expect(all.length).toBeGreaterThan(180);
    const steps = Array.from({ length: STEPS.rows }, (_, row) => stepAt(row).y);
    for (const s of all) {
      expect(steps).toContain(s.y);
      expect(Math.abs(s.x - FIELD.x)).toBeLessThan(FIELD.length);
      if (s.side === 0) expect(s.x).toBeLessThan(FIELD.x);
      if (s.side === 1) expect(s.x).toBeGreaterThan(FIELD.x);
    }
  });
  it('jumps at a goal of its own team, not all together, and sits down again', () => {
    for (const team of [0, 1] as const)
      for (const s of all) {
        const high = Array.from({ length: 80 }, (_, i) => jumpOf(s, team, i / 16));
        if (s.side === 1 - team) expect(Math.max(...high)).toBe(0);
        else expect(Math.max(...high)).toBeGreaterThan(0.25);
        expect(Math.min(...high)).toBeGreaterThanOrEqual(0);
        expect(jumpOf(s, team, 5.1)).toBe(0);
      }
    const now = all.filter((s) => s.side === 0).map((s) => jumpOf(s, 0, 2));
    expect(Math.max(...now) - Math.min(...now)).toBeGreaterThan(0.2);
  });
  it('costs nothing while nobody shoots', () => {
    const a = new Audience(),
      visible = () => a.group.children.filter((c) => c.visible).length,
      half = a.group.children.length / 2,
      here = { x: FIELD.x, z: FIELD.z };
    a.update(0.1, here);
    expect(visible()).toBe(half);
    a.cheer(0);
    a.update(0.5, here);
    // Everybody is there once: sitting, or on their feet.
    expect(visible()).toBe(half);
    for (let t = 0; t < 6; t += 0.1) a.update(0.1, here);
    expect(a.group.children.map((c) => c.visible)).toEqual(a.group.children.map((_, i) => i % 2 === 0));
    a.update(0.1, { x: FIELD.x + 900, z: 0 });
    expect(a.group.visible).toBe(false);
  });
  it('fades away before it is hidden', () => {
    // Measured from each of them, and hidden by the distance from the middle of the field
    const furthest = Math.max(...all.map((s) => Math.hypot(s.x - FIELD.x, s.z - FIELD.z)));
    expect(SIGHT).toBeGreaterThan(FADES[1] + furthest);
    const [mesh] = new Audience().group.children as Mesh[];
    expect((mesh.material as Material).customProgramCacheKey()).toContain(String(FADES[1]));
  });
});
