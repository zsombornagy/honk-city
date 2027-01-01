import { describe, expect, it } from 'vitest';
import { RingStay, SLOW } from '../src/rules/ringStay';

const RADIUS = 4.6,
  NEEDED = 0.9,
  DT = 1 / 60,
  ring = {};
/** Follows a car whose distance and speed are given for every moment. Returns when the ring was full. */
function stay(at: (t: number) => number, speed: (t: number) => number, seconds = 5): number[] {
  const s = new RingStay(),
    full: number[] = [];
  for (let t = 0; t < seconds; t += DT)
    if (s.update(DT, s.holds(ring, at(t), RADIUS) ? ring : undefined, speed(t), NEEDED)) full.push(t);
  return full;
}

describe('a ring', () => {
  it('is full after a moment, and once for each stay of that length', () => {
    const [first, second] = stay(
      () => 0,
      () => 0,
    );
    expect(first).toBeCloseTo(NEEDED, 1);
    expect(second).toBeCloseTo(NEEDED * 2, 1);
  });
  it('fills up for somebody who still rolls, and not for somebody who drives through', () => {
    expect(
      stay(
        () => 1,
        () => SLOW - 0.2,
      ).length,
    ).toBeGreaterThan(0);
    expect(
      stay(
        (t) => Math.abs(6 - t * 8),
        () => 8,
      ),
    ).toEqual([]);
  });
  it('lets one stand on its edge, and roll a bit too far', () => {
    expect(
      stay(
        () => RADIUS + 0.4,
        () => 0,
      ).length,
    ).toBeGreaterThan(0);
    // In, and then two metres over the edge
    expect(
      stay(
        (t) => (t < 0.3 ? 4 : RADIUS + 2),
        () => 0,
      ).length,
    ).toBeGreaterThan(0);
    // Somebody who stops there without having been in it wanted something else.
    expect(
      stay(
        () => RADIUS + 2,
        () => 0,
      ),
    ).toEqual([]);
  });
  it('forgets slowly: a short hop out of it costs little', () => {
    const [full] = stay(
      (t) => (t > 0.6 && t < 0.8 ? 12 : 1),
      () => 0,
    );
    expect(full).toBeLessThan(1.4);
  });
  it('has been left only by who is further away than it lets somebody roll', () => {
    expect([RADIUS, RADIUS + 2, RADIUS + 3].map((m) => RingStay.left(m, RADIUS))).toEqual([false, false, true]);
  });
  it('does not take over what another ring has seen', () => {
    const s = new RingStay();
    for (let t = 0; t < 0.8; t += DT) s.update(DT, ring, 0, NEEDED);
    expect(s.update(DT, {}, 0, NEEDED)).toBe(false);
    expect(s.seconds).toBeLessThan(0.1);
  });
});
