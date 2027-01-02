import { describe, expect, it } from 'vitest';
import { startPlace } from '../src/game/together/games';
import { type Contender, READY } from '../src/rules/games/game';
import { hideSeconds, hiding, SEEK, seeks } from '../src/rules/games/hide';
import { SAFE, tagMinutes } from '../src/rules/games/tag';
import { Match, prize } from '../src/rules/together';
import { NETWORK } from '../src/world/plan';

type Who = { id: number; x: number; y?: number; paused?: boolean };
const contender = ({ id, x, y = 0, paused = false }: Who): Contender => ({
  id,
  car: 'bean',
  paint: id,
  body: { x, y, z: 0, vx: 0, vz: 0, r: 1 } as Contender['body'],
  speed: 10,
  paused,
  swims: 0,
  gates: 0,
  ahead: 0,
  points: 0,
  damage: 0,
  grabbed: 0,
  stopped: false,
  hits: 0,
});
/** Everybody far from each other at first. */
function game(kind: 'tag' | 'hide', players: number[], goal: number) {
  const who = new Map<number, Who>(players.map((id) => [id, { id, x: id * 400 }])),
    match = new Match(1, kind, players, () => 20, '', [], { rules: [goal] }),
    look = (seconds: number) => {
      for (let t = 0; t < seconds - 1e-6; t += 0.1) match.update(0.1, [...who.values()].map(contender));
    };
  look(READY + 0.1);
  return { match, who, look, at: (id: number, x: number) => Object.assign(who.get(id)!, { x }) };
}

describe('tag', () => {
  it('hands on "it" with a touch, and not back at once', () => {
    const { match, look, at } = game('tag', [0, 1, 2], 3);
    expect([match.state.phase, match.state.robber]).toEqual(['run', 0]);
    look(4);
    at(0, 402);
    look(0.2);
    expect(match.state.robber).toBe(1);
    // They still stand beside each other.
    look(SAFE - 0.4);
    expect(match.state.robber).toBe(1);
    look(0.8);
    expect(match.state.robber).toBe(0);
  });
  it('gives everybody a moment to get away at the start', () => {
    const { match, look, at } = game('tag', [0, 1], 3);
    at(0, 400);
    look(2);
    expect(match.state.robber).toBe(0);
  });
  it('is won by who was it for the shortest time', () => {
    const { match, look, at } = game('tag', [0, 1, 2], 2);
    look(40);
    at(0, 802);
    look(1);
    expect(match.state.robber).toBe(2);
    at(0, 0);
    look(81);
    expect(match.state.phase).toBe('over');
    expect(match.state.list.map(([id]) => id)).toEqual([1, 0, 2]);
    expect(match.state.list[0][1]).toBe(0);
    expect([0, 1, 2].map((id) => prize(match.state, id))).toEqual([0, 30, 0]);
  });
  it('nobody is touched on a bridge above, or behind a menu, and the clock waits for somebody who is it and has a break', () => {
    const { match, who, look, at } = game('tag', [0, 1], 2);
    look(4);
    at(0, 400);
    Object.assign(who.get(1)!, { y: 9 });
    look(1);
    Object.assign(who.get(1)!, { y: 0, paused: true });
    look(1);
    expect(match.state.robber).toBe(0);
    const { clock } = match.state;
    Object.assign(who.get(0)!, { paused: true });
    look(5);
    expect(match.state.clock).toBe(clock);
  });
  it('is not won by somebody who has left, and two who are equally good both win', () => {
    const { match, who, look } = game('tag', [0, 1, 2, 3], 2);
    look(20);
    who.delete(1);
    look(101);
    expect(match.state.phase).toBe('over');
    expect(match.state.list.map(([id]) => id)).toEqual([2, 3, 0]);
    expect([0, 1, 2, 3].map((id) => prize(match.state, id))).toEqual([0, 0, 30, 30]);
  });
  it('goes on when "it" leaves', () => {
    const { match, who, look } = game('tag', [0, 1, 2], 2);
    look(10);
    who.delete(0);
    look(1);
    expect([match.state.phase, [1, 2].includes(match.state.robber)]).toEqual(['run', true]);
  });
});

describe('hide and seek', () => {
  it('first gives time to hide, and nobody is found then', () => {
    const { match, look, at } = game('hide', [0, 1, 2], 30);
    expect(hiding(match.state)).toBe(true);
    at(1, 3);
    look(29);
    expect([hiding(match.state), match.state.found]).toEqual([true, []]);
    look(2);
    expect([hiding(match.state), match.state.found]).toEqual([false, [1]]);
  });
  it('whoever is found seeks as well, and the round ends with the last one', () => {
    const { match, look, at } = game('hide', [0, 1, 2], 30);
    look(50);
    at(0, 395);
    look(1);
    expect([match.state.found, seeks(match.state, 1), seeks(match.state, 2)]).toEqual([[1], true, false]);
    look(10);
    // Not the first one finds the last one, but the one who was found
    at(1, 796);
    look(1);
    expect([match.state.phase, match.state.result, match.state.found]).toEqual(['over', 'caught', [1, 2]]);
    const [[first, longest], [, shorter]] = match.state.list;
    expect([first, longest > shorter]).toEqual([2, true]);
  });
  it('does not find somebody by racing past', () => {
    const { match, look, at } = game('hide', [0, 1], 30);
    look(40);
    at(0, 398);
    look(0.3);
    at(0, 300);
    look(1);
    expect(match.state.found).toEqual([]);
  });
  it('pays whoever was not found, and then the next one seeks', () => {
    const { match, look } = game('hide', [0, 1], 30);
    look(31 + SEEK);
    expect([match.state.phase, match.state.result]).toEqual(['over', 'away']);
    expect([0, 1].map((id) => prize(match.state, id))).toEqual([0, 30]);
    look(8.5);
    expect([match.state.phase, match.state.round, match.state.robber]).toEqual(['ready', 1, 1]);
    expect(match.state.found).toEqual([]);
    // Everybody has sought once.
    look(READY + 31 + SEEK + 9);
    expect(match.ended).toBe(true);
    expect(match.state.list).toHaveLength(2);
  });
});

it('both begin in a street, with whoever is "it" behind all others', () => {
  for (const kind of ['tag', 'hide'] as const) {
    const { match } = game(kind, [0, 1, 2, 3], 3),
      all = [0, 1, 2, 3].map((id) => startPlace(match.state, id)!),
      [it, ...others] = all;
    expect(NETWORK.edges[match.state.place]).toBeDefined();
    for (const o of others) {
      expect(Math.sin(it.yaw) * (o.x - it.x) + Math.cos(it.yaw) * (o.z - it.z)).toBeGreaterThan(8);
      expect(Math.hypot(o.x - it.x, o.z - it.z)).toBeLessThan(60);
    }
  }
});
it('only takes what the menu offers', () => {
  expect([tagMinutes([5]), tagMinutes([99]), hideSeconds([30]), hideSeconds([])]).toEqual([5, 3, 30, 45]);
});
