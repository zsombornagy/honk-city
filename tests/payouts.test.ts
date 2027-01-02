import { describe, expect, it } from 'vitest';
import { BusSystem } from '../src/game/busSystem';
import { DriftSystem } from '../src/game/driftSystem';
import { NearMissSystem } from '../src/game/nearMissSystem';
import { newSave } from '../src/rules/save';

/** Whatever it is asked for, it does nothing. */
const silent = new Proxy({}, { get: () => () => {} });
/** A game that writes down how many coins were kept the last time. */
function game() {
  const save = newSave(),
    kept = { coins: -1, drift: -1 };
  return {
    save,
    kept,
    sound: silent,
    hud: silent,
    store() {
      kept.coins = save.money;
      kept.drift = save.stats.bestDrift;
    },
  };
}
const player = { bumped: { on() {} }, dented: { on() {} } };

describe('coins that somebody has seen', () => {
  it('are kept at once after a near miss', () => {
    const g = game(),
      misses = new NearMissSystem(g as never, player as never, () => []) as unknown as {
        pay(coins: number, row: number): void;
      };
    misses.pay(4, 1);
    misses.pay(4, 2);
    expect(g.kept.coins).toBe(8);
  });
  it('are kept at once after a drift, and so is a record without coins', () => {
    const g = game(),
      drifts = new DriftSystem(g as never, player as never, {} as never) as unknown as { bank(points: number): void };
    drifts.bank(3000);
    expect(g.save.money).toBeGreaterThan(0);
    expect(g.kept).toEqual({ coins: g.save.money, drift: 3000 });
  });
  it('are kept at once after a stop of the bus', () => {
    const g = game(),
      driver = {
        ...{ groundSpeed: 0, ride: undefined, physics: { x: 0, y: 0, z: 0, yaw: 0 } },
        ...{ spec: { id: 'bus', width: 2, length: 9 }, mesh: { broken: false } },
      },
      bus = new BusSystem(g as never, driver as never, silent as never, [{ x: 0, z: 0, yaw: 0 }] as never);
    (bus as unknown as { line: { update: unknown } }).line.update = () => ({ kind: 'out', people: 2, coins: 6 });
    bus.update(1 / 60, true);
    expect(g.save.money).toBe(6);
    expect(g.kept.coins).toBe(6);
  });
});
