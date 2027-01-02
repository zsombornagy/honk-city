import { beforeEach, describe, expect, it } from 'vitest';
import { Moving } from '../src/game/moving';

// The screen gets dark, and a moment later the player is somewhere else. A game with friends may begin in just that moment.
describe('two moves at the same time', () => {
  let waiting: (() => void)[] = [];
  const places: number[] = [],
    nothing = () => {};
  const moving = () =>
    new Moving(
      { hud: { blink: (middle: () => void) => waiting.push(middle) } } as never,
      { physics: { place: (x: number) => places.push(x) }, forgetSteps: nothing } as never,
      {
        camera: { snap: nothing },
        stunts: { forgetJump: nothing },
        drifting: { drop: nothing },
        trial: { stop: nothing },
        explorer: { brought: nothing },
        rides: () => undefined,
      } as never,
    );
  beforeEach(() => {
    waiting = [];
    places.length = 0;
  });
  it('nobody drives before the last one is over', () => {
    const it = moving();
    it.changeSeat(nothing);
    it.toTheStart({ x: 50, y: 0, z: 0, yaw: 0 }, false);
    expect(waiting).toHaveLength(2);
    waiting[0]();
    expect(it.dark).toBe(true);
    waiting[1]();
    expect([it.dark, places]).toEqual([false, [50]]);
  });
  it('a second one has to wait, apart from the start of a game', () => {
    const it = moving();
    it.changeSeat(nothing);
    it.changeSeat(nothing);
    it.jumpTo({ x: 1, y: 0, z: 0, yaw: 0 });
    expect(waiting).toHaveLength(1);
    waiting[0]();
    expect(it.dark).toBe(false);
  });
});
