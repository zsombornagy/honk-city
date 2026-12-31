import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/math';
import { MAP, spreadPins, withGoal } from '../src/ui/mapPins';

type Pin = { name: string; x: number; y: number; goal?: boolean; drives?: boolean };
const far = (a: Pin, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('pins on the small map', () => {
  it('make room for each other where many places are in the same direction', () => {
    const pins: Pin[] = [0, 1, 2, 3].map((i) => ({ name: `${i}`, x: MAP.edge, y: i * 3 }));
    const all = spreadPins(pins);
    for (const a of all) {
      expect(Math.hypot(a.x, a.y)).toBeLessThan(MAP.edge + 0.01);
      for (const b of all) if (a !== b) expect(far(a, b)).toBeGreaterThan(MAP.apart * 0.8);
    }
  });
  it('stay where they are when there is room', () => {
    const pins: Pin[] = [
      { name: 'a', x: -100, y: 0 },
      { name: 'b', x: 20, y: -90 },
    ];
    expect(spreadPins(pins)).toEqual(pins);
  });
  it('never move the place where the player wants to go, and draw it last', () => {
    const all = spreadPins([
      { name: 'goal', x: 60, y: 10, goal: true } as Pin,
      { name: 'other', x: 62, y: 10 },
      { name: 'police', x: 58, y: 12, drives: true },
    ]);
    expect(all.at(-1)).toEqual({ name: 'goal', x: 60, y: 10, goal: true });
    for (const p of all.slice(0, -1)) expect(far(p, all[2])).toBeGreaterThan(MAP.apart * 0.8);
  });
  it('show a police car beside the arrow of the player, not below it', () => {
    for (const [x, y] of [
      [0, 50],
      [3, 58],
      [-8, 40],
    ]) {
      const [p] = spreadPins([{ name: 'police', x, y, drives: true }]);
      expect(far(p, MAP.arrow)).toBeGreaterThan(MAP.arrow.room - 0.01);
    }
    // A place where the car stands is below the arrow: the player is there.
    expect(spreadPins([{ name: 'garage', ...MAP.arrow }])[0]).toMatchObject({ x: 0, y: 50 });
  });
  it('do not jump when the car drives on', () => {
    const rng = makeRng(4),
      pins: Pin[] = Array.from({ length: 8 }, (_, i) => ({ name: `${i}`, x: rng() * 240 - 120, y: rng() * 240 - 120 }));
    let before = spreadPins(pins);
    for (let step = 0; step < 200; step++) {
      for (const p of pins) p.y += 0.5;
      const inside = pins.map((p) => {
        const out = Math.max(1, Math.hypot(p.x, p.y) / MAP.edge);
        return { ...p, x: p.x / out, y: p.y / out };
      });
      const now = spreadPins(inside);
      now.forEach((p, i) => expect(far(p, before[i]), `${p.name} in step ${step}`).toBeLessThan(12));
      before = now;
    }
  });
  it('show the robber once, although the robber is a player and the goal of the police', () => {
    const others = [
        { x: 10, z: 4, icon: '🦝', far: true, drives: true },
        { x: 40, z: 4, icon: '🚓', far: true, drives: true },
        { x: 80, z: 4, icon: '🍕' },
      ],
      pins = withGoal(others, { x: 11, z: 5, icon: '🦝', far: true });
    expect(pins.map((p) => p.icon)).toEqual(['🚓', '🍕', '🦝']);
    expect(pins.at(-1)).toMatchObject({ x: 11, goal: true });
  });
});
