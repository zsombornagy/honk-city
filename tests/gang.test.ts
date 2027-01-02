import { describe, expect, it } from 'vitest';
import { startPlace } from '../src/game/together/games';
import { pickStreet } from '../src/game/together/startPlaces';
import type { Contender } from '../src/rules/games';
import { gangMinutes } from '../src/rules/games/gang';
import { huntReward } from '../src/rules/hunt';
import { Match, prize } from '../src/rules/together';

const DT = 0.1;
const member = (id: number, more: Partial<Contender> = {}): Contender => ({
  ...{ id, car: 'bean', paint: 0, speed: 20, paused: false, swims: 0, gates: 0, ahead: 0, grabbed: 0, hits: 0 },
  ...{ damage: 0, stopped: false, body: { x: id * 50, y: 0, z: 0, vx: 0, vz: 20, r: 1 } },
  ...more,
});
/** A gang that has just driven off. */
function start(players = [0, 1, 2], minutes = 3) {
  const match = new Match(1, 'gang', players, () => 0, '', [], { rules: [minutes] });
  while (match.state.phase === 'ready') look(match, players);
  return match;
}
function look(
  match: Match,
  players: readonly number[],
  stopped: readonly number[] = [],
  paused: readonly number[] = [],
) {
  match.update(
    DT,
    players.map((id) => member(id, { stopped: stopped.includes(id), paused: paused.includes(id) })),
  );
}

describe('the getaway gang', () => {
  it('has got away when the time is up, and everybody is paid the same', () => {
    const match = start();
    for (let t = 0; t < 181 && match.state.phase === 'run'; t += DT) look(match, [0, 1, 2], t > 100 ? [1] : []);
    expect([match.state.phase, match.state.result]).toEqual(['over', 'away']);
    expect([0, 1, 2].map((id) => prize(match.state, id))).toEqual(Array(3).fill(huntReward(3)));
  });
  it('goes on as long as one of them is free, and is over when all are stopped', () => {
    const match = start();
    for (let t = 0; t < 60; t += DT) look(match, [0, 1, 2], [0, 2]);
    expect(match.state.phase).toBe('run');
    expect(match.state.found).toEqual([0, 2]);
    look(match, [0, 1, 2], [0, 1, 2]);
    expect([match.state.phase, match.state.result]).toEqual(['over', 'caught']);
    expect(prize(match.state, 1)).toBe(huntReward(1));
  });
  it('gives nobody time in a menu while the others are stopped', () => {
    const match = start([0, 1]);
    for (let t = 0; t < 10; t += DT) look(match, [0, 1]);
    const { clock } = match.state;
    for (let t = 0; t < 30; t += DT) look(match, [0, 1], [0], [1]);
    expect(match.state.clock).toBe(clock);
    expect(match.state.phase).toBe('run');
    look(match, [0, 1], [0]);
    expect(match.state.clock).toBeGreaterThan(clock);
  });
  it('goes on when somebody leaves, and ends when only one is left', () => {
    const match = start();
    look(match, [0, 1]);
    expect(match.state.phase).toBe('run');
    look(match, [1]);
    expect(match.ended).toBe(true);
  });
  it('takes the usual time for anything that one cannot choose', () => {
    expect([gangMinutes([10]), gangMinutes([7]), gangMinutes([])]).toEqual([10, 5, 5]);
  });
  it('gives everybody a place of their own at the start', () => {
    const match = new Match(1, 'gang', [0, 1, 2, 3], () => pickStreet(() => 0.4)),
      places = [0, 1, 2, 3].map((id) => startPlace(match.state, id)!);
    places.forEach((a, i) => {
      for (const b of places.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(5);
    });
  });
});
