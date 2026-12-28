import { describe, expect, it } from 'vitest';
import { makeLayout } from '../src/world/plan';
import { BUSH_REACH, doorOffset, LAWN_HALF, planGardens } from '../src/world/plan/gardens';
import { directionOf } from '../src/world/plan/grid';

const layout = makeLayout(),
  { bushes, paths } = planGardens(layout),
  houses = layout.buildings.filter((b) => b.kind === 'house');
/** From a point to the nearest wall. The width of a building runs along its front, whichever way that looks. */
const toWall = (x: number, z: number) =>
  Math.min(
    ...layout.buildings.map((b) => {
      const turned = directionOf(b.facing)[0] !== 0,
        [w, d] = turned ? [b.d, b.w] : [b.w, b.d];
      return Math.hypot(Math.max(0, Math.abs(x - b.x) - w / 2), Math.max(0, Math.abs(z - b.z) - d / 2));
    }),
  );

describe('the gardens', () => {
  it('exist', () => {
    expect(bushes.length).toBeGreaterThan(100);
    expect(paths.length).toBeGreaterThan(10);
  });
  it('are the same every time, and do not change the city', () => {
    const before = JSON.stringify(layout);
    expect(planGardens(layout)).toEqual({ bushes, paths });
    expect(JSON.stringify(layout)).toBe(before);
  });
  it('keep bushes so close to a wall that no car drives through them', () => {
    for (const b of bushes) expect(toWall(b.x, b.z), `bush at ${b.x}, ${b.z}`).toBeLessThanOrEqual(BUSH_REACH);
  });
  it('leave the way to the door free', () => {
    for (const p of paths)
      for (const b of bushes)
        expect(Math.abs(b.x - p.x) < p.w / 2 && Math.abs(b.z - p.z) < p.d / 2, `bush at ${b.x}, ${b.z} on a path`).toBe(
          false,
        );
  });
  it('end at the pavement', () => {
    for (const p of paths) {
      const block = layout.blocks.find((o) => Math.abs(o.x - p.x) < 29 && Math.abs(o.z - p.z) < 29)!;
      expect(Math.abs(p.x - block.x) + p.w / 2).toBeLessThanOrEqual(LAWN_HALF + 0.01);
      expect(Math.abs(p.z - block.z) + p.d / 2).toBeLessThanOrEqual(LAWN_HALF + 0.01);
    }
  });
  it('have their path in front of the door', () => {
    for (const p of paths) {
      const near = houses.some((b) => {
        const [fx, fz] = directionOf(b.facing),
          along = (p.x - b.x) * fz - (p.z - b.z) * fx;
        return Math.abs(along - doorOffset(b)) < 0.01 && (p.x - b.x) * fx + (p.z - b.z) * fz > 0;
      });
      expect(near, `path at ${p.x}, ${p.z}`).toBe(true);
    }
  });
});
