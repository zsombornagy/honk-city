import { describe, expect, it } from 'vitest';
import { RoadArrows } from '../src/effects/roadArrows';
import { type Arrow, Guide } from '../src/world/plan';

const flat = { height: () => 0 } as unknown as ConstructorParameters<typeof RoadArrows>[0];
const straight = new Guide([
  { x: 0, z: 0 },
  { x: 0, z: 4000 },
]);
/** How much of each arrow is there. */
const seen = (a: RoadArrows) => Array.from(a.mesh.geometry.getAttribute('alpha').array).slice(0, a.mesh.count);

describe('the arrows in the picture', () => {
  it('are there for somebody who drives fast, also with few pictures a second', () => {
    for (const [kmh, fps] of [
      [60, 60],
      [140, 60],
      [180, 60],
      [108, 30],
    ]) {
      const arrows = new RoadArrows(flat);
      let sum = 0,
        n = 0;
      for (let k = 0; k < fps * 6; k++) {
        const at = (k / fps) * (kmh / 3.6),
          list = straight.arrows(at, 0);
        arrows.show(list, 0, k / fps);
        if (k < fps * 2) continue;
        const near = seen(arrows).filter((_, i) => i < list.length && list[i].z > at + 5 && list[i].z < at + 25);
        for (const v of near) sum += v;
        n += near.length;
      }
      expect(sum / n, `${kmh} km/h, ${fps} pictures`).toBeGreaterThan(0.93);
    }
  });
  it('never point two ways: the old ones go before the new ones come', () => {
    const arrows = new RoadArrows(flat),
      ahead = straight.arrows(100, 0),
      other: Arrow[] = ahead.map((a) => ({ ...a, x: a.x + 20 }));
    let time = 0;
    const run = (list: Arrow[], seconds: number) => {
      const all: number[][] = [];
      for (const end = time + seconds; time < end; time += 1 / 60) {
        arrows.show(list, 0, time);
        all.push(seen(arrows));
      }
      return all;
    };
    expect(Math.min(...run(ahead, 2).at(-1)!)).toBe(1);
    const change = run(other, 2),
      n = other.length;
    for (const now of change)
      expect(Math.min(Math.max(...now.slice(0, n)), Math.max(0, ...now.slice(n)))).toBeLessThan(0.2);
    expect(change[3].slice(n).every((v) => v > 0.8)).toBe(true);
    expect(Math.min(...change.at(-1)!)).toBe(1);
    expect(change.at(-1)!.length).toBe(n);
  });
});
