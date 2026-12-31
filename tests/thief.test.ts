import { Group } from 'three';
import { expect, it, vi } from 'vitest';
import { ThiefSystem } from '../src/game/thiefSystem';
import type { Job } from '../src/rules/jobs';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    body = new Group();
    constructor(readonly spec: unknown) {}
    decorate() {}
    repair() {}
    update() {}
  },
}));

/** A pursuit in which the two cars touch as `into` says: how hard, or not at all. Returns after how many seconds he was hit. */
function hits(into: (t: number) => number | undefined, seconds = 12): number[] {
  const times: number[] = [];
  let now = 0;
  const job = { definition: { chasesThief: true }, stop: { spot: {} }, left: 9 } as unknown as Job,
    system = new ThiefSystem(
      {
        stage: { scene: new Group() },
        effects: { debris: { burst() {} } },
        hud: { toast() {} },
        time: 0,
      } as never,
      { chaseBody: {}, physics: { vx: 0, vz: 0 }, hitChaser: (hit?: { into: number }) => hit?.into ?? 0 } as never,
      { current: job, arrive: () => times.push(now) } as never,
      () => [],
    );
  vi.spyOn(system.thief, 'update').mockImplementation(() => {});
  vi.spyOn(system.thief.car, 'touch').mockImplementation(() => {
    const hard = into(now);
    return hard === undefined ? undefined : ({ into: hard } as never);
  });
  for (; now < seconds; now += 0.05) system.update(0.05);
  return times;
}

it('loses his socks after a hard hit, once for each', () => {
  expect(hits((t) => (t < 0.3 ? 5 : undefined))).toHaveLength(1);
});
it('also loses them when somebody pushes him along the street, but not at every touch', () => {
  const [first, second] = hits(() => 0.1);
  expect(first).toBeCloseTo(2, 0);
  expect(second).toBeCloseTo(4, 0);
  // Now and then for a moment: that is only driving close
  expect(hits((t) => (t % 2 < 0.4 ? 0.3 : undefined))).toEqual([]);
});
