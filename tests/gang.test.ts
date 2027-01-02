import { describe, expect, it } from 'vitest';
import { startPlace } from '../src/game/together/games';
import { GangGame } from '../src/game/together/games/gangGame';
import { pickStreet } from '../src/game/together/startPlaces';
import type { Contender } from '../src/rules/games';
import { gangMinutes, RESCUE } from '../src/rules/games/gang';
import { huntReward } from '../src/rules/hunt';
import { Match, prize } from '../src/rules/together';

const DT = 0.1;
const member = (id: number, more: Partial<Contender> = {}): Contender => ({
  ...{
    id,
    car: 'bean',
    paint: 0,
    speed: 20,
    paused: false,
    swims: 0,
    gates: 0,
    ahead: 0,
    points: 0,
    grabbed: 0,
    hits: 0,
  },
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

describe('somebody who was stopped', () => {
  /** Seconds until a friend who stands beside or above them has freed them, or 9 when nobody does. */
  const free = (up: number, gap = 1, from = 60) => {
    const silent = new Proxy({}, { get: () => () => {} }),
      chase = { caught: 1, found: 0, level: 1, arrest: {} as unknown },
      me = member(0),
      friend = member(1, { body: { ...me.body, x: me.body.x + 2 + gap, y: up } }),
      view = new GangGame({
        game: { hud: silent, sound: silent, save: {}, effects: { chase: silent } },
        player: { physics: me.body },
        jobs: {},
        world: { me: 0, contenders: [me, friend], nameOf: () => 'Blue Bean', police: () => [], chase },
      } as never),
      { state } = start([0, 1]);
    const { x } = friend.body;
    friend.body = { ...friend.body, x: x + from };
    view.show(state, DT);
    expect(view.progress.stopped).toBe(true);
    view.show(state, DT);
    friend.body = { ...friend.body, x };
    chase.arrest = undefined;
    chase.caught = 0;
    let t = 0;
    while (t < 9 && view.progress.stopped) {
      view.show(state, DT);
      t += DT;
    }
    return t;
  };
  it('is freed by a friend who comes close', () => {
    expect(free(0)).toBeCloseTo(RESCUE.seconds, 0);
    expect(free(0, 6)).toBeGreaterThan(8);
  });
  it('is not freed by somebody who has only parked beside them: two of them could go on like that for ever', () => {
    expect(free(0, 1, 0)).toBeGreaterThan(8);
  });
  it('is freed by a friend who was near all the time and drives up, as the screen says', () => {
    expect(free(0, 1, 10)).toBeCloseTo(RESCUE.seconds, 0);
  });
  it('is warned before the police find somebody who hides, and a friend who only stands there is told what to do', () => {
    const shown: unknown[][] = [],
      danger: unknown[] = [],
      silent = new Proxy({}, { get: () => () => {} }),
      hud = new Proxy(
        {},
        {
          get:
            (_, name) =>
            (...a: unknown[]) =>
              name === 'showJob' && shown.push(a),
        },
      ),
      chase = { caught: 0, found: 0.7, level: 1 },
      me = member(0),
      friend = member(1, { body: { ...me.body, x: me.body.x + 3 } }),
      view = new GangGame({
        game: {
          hud,
          sound: silent,
          save: {},
          effects: { chase: { show: (_: unknown, near: number) => danger.push(near) } },
        },
        player: { physics: me.body },
        jobs: {},
        world: { me: 0, contenders: [me, friend], nameOf: () => 'Blue Bean', police: () => [], chase },
      } as never),
      { state } = start([0, 1]);
    view.show(state, DT);
    expect(shown.at(-1)?.[1]).toMatch(/They know where you are/);
    expect(danger.at(-1)).toBe(0.7);
    chase.found = 0;
    friend.stopped = true;
    state.found = [1];
    // The police may need 6 s to say what they have to say, and then it takes another 1.5 s: until then nobody has done anything wrong.
    for (let t = 0; t < 7.5; t += DT) view.show(state, DT);
    expect(shown.at(-1)?.[1]).toMatch(/needs you/);
    for (let t = 0; t < 2; t += DT) view.show(state, DT);
    expect(shown.at(-1)?.[1]).toMatch(/Back off/);
    // On a bridge above them it would be no help to come again.
    friend.body = { ...friend.body, y: 7 };
    for (let t = 0; t < 12; t += DT) view.show(state, DT);
    expect(shown.at(-1)?.[1]).toMatch(/needs you/);
  });
  it('is not freed from the bridge above', () => {
    expect(free(7)).toBeGreaterThan(8);
  });
});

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
