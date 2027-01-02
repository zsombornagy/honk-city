import { describe, expect, it } from 'vitest';
import { type MatchState, readMessage } from '../src/link/messages';
import { derbyHarm, derbyMove, pickRival, type Rival, ROOF, weakness } from '../src/rules/derbyDriver';
import { derbyBots, derbyCars, derbyPlace, FIRST_BOT, LONGEST_BREAK, LONGEST_DERBY } from '../src/rules/games/derby';
import { type Contender, READY } from '../src/rules/games/game';
import { Match, prize } from '../src/rules/together';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { derbyStart, FIELD, onField } from '../src/world/plan';

const contender = (id: number, damage: number, paused = false): Contender => ({
  ...{
    id,
    car: 'bean',
    paint: id,
    speed: 10,
    paused,
    swims: 0,
    gates: 0,
    ahead: 0,
    points: 0,
    grabbed: 0,
    stopped: false,
    hits: 0,
    damage,
  },
  body: { x: id * 20, y: 0, z: 0, vx: 0, vz: 0, r: 1 },
});
/** A derby after the start, with the damage of everybody. */
function derby(players: number[], fill = true) {
  const match = new Match(1, 'derby', players, () => 0, '', [], { rules: [8, Number(fill)] }),
    hurt = new Map<number, number>(players.map((id) => [id, 0])),
    /** Who has a menu open, or another window in front. */
    resting = new Set<number>(),
    look = (seconds: number) => {
      for (let t = 0; t < seconds - 1e-6; t += 0.1) {
        for (const id of derbyBots(match.state)) if (!hurt.has(id)) hurt.set(id, 0);
        const all = [...hurt];
        match.update(
          0.1,
          all.filter(([id]) => id < FIRST_BOT).map(([id, d]) => contender(id, d, resting.has(id))),
          { bots: all.filter(([id]) => id >= FIRST_BOT).map(([id, damage]) => ({ id, damage })) },
        );
      }
    };
  look(READY + 0.1);
  return { match, state: match.state, hurt, resting, look };
}

describe('the demolition derby', () => {
  it('fills the stadium up to eight cars, and is there for one alone as well', () => {
    for (const players of [[0], [0, 1], [0, 1, 2, 3]]) {
      const { state } = derby(players);
      expect(state.phase).toBe('run');
      expect(derbyCars(state)).toBe(8);
    }
    expect(derbyBots(derby([0, 1], false).state)).toEqual([]);
  });
  it('is won by the last car that still drives', () => {
    const { state, hurt, look } = derby([0, 1], false);
    look(10);
    expect(state.phase).toBe('run');
    hurt.set(0, 1);
    look(0.2);
    expect(state.phase).toBe('over');
    expect(state.list.map(([id]) => id)).toEqual([1, 0]);
    expect([prize(state, 1), prize(state, 0)]).toEqual([20, 0]);
  });
  it('remembers who was out first, and tells everybody their place at once', () => {
    const { state, hurt, look } = derby([0, 1, 2]);
    hurt.set(FIRST_BOT, 1);
    look(5);
    hurt.set(1, 1);
    look(5);
    expect(state.phase).toBe('run');
    expect([derbyPlace(state, FIRST_BOT), derbyPlace(state, 1), derbyPlace(state, 0)]).toEqual([8, 7, undefined]);
    for (const id of derbyBots(state)) hurt.set(id, 1);
    hurt.set(2, 1.2);
    look(1);
    expect(state.phase).toBe('over');
    expect(state.list).toHaveLength(8);
    expect(derbyPlace(state, 0)).toBe(1);
    expect(derbyPlace(state, 1)).toBe(7);
    expect(prize(state, 0)).toBe(7 * 5 + 15);
  });
  it('is not won by somebody who is away, because nobody can hit them', () => {
    const { state, hurt, resting, look } = derby([0, 1], false);
    hurt.set(0, 0.5);
    resting.add(1);
    look(LONGEST_BREAK - 1);
    // A short look into the menu is no reason to be out …
    resting.clear();
    look(5);
    expect(state.phase).toBe('run');
    // … but many of them count together.
    resting.add(1);
    look(1.2);
    expect(state.phase).toBe('over');
    expect(state.list.map(([id]) => id)).toEqual([0, 1]);
  });
  it('ends when only the computer still drives', () => {
    const { state, hurt, look } = derby([0, 1]);
    hurt.set(0, 1);
    look(1);
    hurt.set(1, 1);
    look(0.2);
    expect(state.phase).toBe('over');
    expect(state.list[0][0]).toBeGreaterThanOrEqual(FIRST_BOT);
    expect(prize(state, 1)).toBe(5);
  });
  it('is won by the best car when nobody hits anybody any more', () => {
    const { state, hurt, look } = derby([0, 1], false);
    hurt.set(0, 0.6);
    hurt.set(1, 0.2);
    look(LONGEST_DERBY + 1);
    expect(state.phase).toBe('over');
    expect(state.list.map(([id]) => id)).toEqual([1, 0]);
  });
  it('fits into a message with all eight cars, and nothing else does', () => {
    const { state, hurt, look } = derby([0, 1, 2, 3]);
    for (const id of derbyBots(state)) hurt.set(id, 1);
    for (const id of [1, 2, 3]) hurt.set(id, 1);
    look(0.3);
    expect(state.list).toHaveLength(8);
    const sent = JSON.parse(JSON.stringify(state)) as MatchState;
    expect(readMessage(sent)).toEqual(sent);
    const nine = { ...sent, list: [...sent.list, [300, 4]] };
    expect(readMessage(nine)).toBeUndefined();
  });
  it('gives everybody a place of their own that looks to the middle', () => {
    const places = Array.from({ length: 8 }, (_, i) => derbyStart(i));
    for (const [i, a] of places.entries()) {
      expect(onField(a.x, a.z)).toBe(true);
      const ahead = Math.sin(a.yaw) * (FIELD.x - a.x) + Math.cos(a.yaw) * (FIELD.z - a.z);
      expect(ahead).toBeGreaterThan(20);
      for (const b of places.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(15);
    }
  });
  it('goes on with the computer when the others leave, and with a result', () => {
    const { state, hurt, look } = derby([0, 1]);
    hurt.set(1, 1);
    look(1);
    // Out, and then gone
    hurt.delete(1);
    look(1);
    expect(state.phase).toBe('run');
    expect(derbyCars(state)).toBe(8);
    hurt.set(0, 1);
    look(1);
    expect(state.phase).toBe('over');
    expect([derbyPlace(state, 0), derbyPlace(state, 1)]).toEqual([7, 8]);
    expect(prize(state, 0)).toBe(5);
  });
  it('ends with a result for whoever is left without the computer, but not when nobody was beaten', () => {
    const three = derby([0, 1, 2], false);
    three.hurt.set(0, 1);
    three.look(1);
    three.hurt.delete(1);
    three.look(1);
    expect(three.state).toMatchObject({
      phase: 'over',
      list: [
        [2, 2],
        [0, 1],
      ].map(([id]) => [id, expect.any(Number)]),
    });
    const two = derby([0, 1], false);
    two.hurt.delete(1);
    two.look(1);
    expect(two.state.phase).toBe('ended');
  });
  it('is not won by somebody who was out, when the last one who drives leaves', () => {
    for (const players of [
      [0, 1],
      [0, 1, 2],
    ]) {
      const { match, state, hurt, look } = derby(players, false),
        last = players.at(-1)!;
      for (const id of players.slice(0, -2)) hurt.set(id, 1);
      look(0.1);
      hurt.set(players.at(-2)!, 1);
      // One breaks down and the other one leaves, between two looks of the referee.
      match.left(last, 0, 0);
      hurt.delete(last);
      look(0.1);
      expect(state.phase).toBe('over');
      expect(state.list[0][0]).toBe(last);
      expect(derbyPlace(state, 0)).toBeGreaterThan(1);
    }
  });
  it('is not over because nobody has told yet how the cars of the computer are', () => {
    const match = new Match(1, 'derby', [0], () => 0, '', [], { rules: [6, 1] });
    for (let t = 0; t < READY + 2; t += 0.1) match.update(0.1, [contender(0, 0)]);
    expect(match.state.phase).toBe('run');
  });
});

describe('a hit in the derby', () => {
  it('costs whoever drives into the side of somebody less than that one', () => {
    // North is ahead. The other one is in front, at the side and behind.
    expect(weakness(0, 0, -1)).toBeLessThan(0.4);
    expect(weakness(0, 1, 0)).toBe(1);
    expect(weakness(0, 0, 1)).toBeGreaterThan(weakness(0, 0, -1));
  });
  it('breaks a car after some good ones, and never with the first', () => {
    for (const { id, crash } of CAR_SPECS) {
      const side = derbyHarm(20, 0, 1, 0, crash.damage),
        roof = derbyHarm(ROOF, 0, 0, 0, crash.damage);
      expect(side, id).toBeLessThan(0.5);
      expect(Math.ceil(1 / side), id).toBeLessThan(8);
      expect(roof, id).toBeGreaterThan(side);
      expect(derbyHarm(3, 0, 1, 0, crash.damage), id).toBe(0);
    }
  });
});

describe('a driver of the computer in the derby', () => {
  const rival = (id: number, x: number, z: number, damage = 0): Rival & { yaw: number } => ({
    ...{ id, x: FIELD.x + x, z: FIELD.z + z, damage },
    ...{ vx: 0, vz: 0, yaw: 0 },
  });
  it('goes for the nearest, and rather for one that is nearly broken', () => {
    const me = rival(100, 0, 0);
    expect(pickRival(me, [me, rival(1, 30, 0), rival(2, 20, 0)])?.id).toBe(2);
    expect(pickRival(me, [me, rival(1, 30, 0, 0.9), rival(2, 20, 0)])?.id).toBe(1);
    expect(pickRival(me, [me, rival(1, 3, 0, 1)])).toBeUndefined();
  });
  it('leaves somebody alone whom two others go for already', () => {
    const me = rival(100, 0, 0),
      all = [me, rival(1, 10, 0), rival(2, 40, 0)];
    expect(pickRival(me, all, [1, 1])?.id).toBe(2);
    // Unless there is nobody else
    expect(pickRival(me, all.slice(0, 2), [1, 1])?.id).toBe(1);
  });
  it('drives to where the other one is about to be, and gets away when it is nearly broken itself', () => {
    const other = { ...rival(1, 30, 0), vz: 15 },
      me = { ...rival(100, 0, 0), yaw: Math.PI / 2 };
    expect(derbyMove(me, other, [me, other]).to.z).toBeGreaterThan(other.z + 8);
    const hurt = { ...me, damage: 0.9 },
      crowd = [hurt, other, rival(2, 40, 5), rival(3, 40, -5)];
    expect(derbyMove(hurt, other, crowd).to.x).toBeLessThan(hurt.x);
    // But when everybody is, nobody hides.
    const weak = crowd.map((c) => ({ ...c, damage: 0.9 }));
    expect(derbyMove(hurt, weak[1], weak).to.x).toBeGreaterThan(hurt.x);
    // And the last two fight, or nobody would ever win.
    expect(derbyMove(hurt, other, [hurt, other]).to.x).toBeGreaterThan(hurt.x);
  });
  it('takes a new run-up from the middle now and then, and never two at the same moment', () => {
    const a = { ...rival(100, 20, -16), yaw: 0 },
      b = { ...rival(101, 20, 16), yaw: 0 },
      turns = (me: typeof a, other: typeof a, clock: number) => {
        const { to } = derbyMove(me, other, [a, b], clock);
        return to.x === FIELD.x && to.z === FIELD.z;
      },
      seconds = Array.from({ length: 200 }, (_, i) => i / 5);
    expect(seconds.filter((t) => turns(a, b, t)).length).toBeGreaterThan(20);
    expect(seconds.filter((t) => turns(a, b, t) && turns(b, a, t))).toEqual([]);
  });
  it('never wants to go into a wall', () => {
    for (let i = 0; i < 400; i++) {
      const at = (k: number) =>
          rival(k, (((i * (k + 7)) % 141) - 70) * 1, (((i * (k + 3)) % 85) - 42) * 1, (i % 10) / 10),
        me = { ...at(100), yaw: i },
        other = { ...at(1), vx: (i % 40) - 20, vz: 20 - (i % 39) },
        { to } = derbyMove(me, other, [me, other]);
      expect(Math.abs(to.x - FIELD.x)).toBeLessThan(FIELD.length);
      expect(Math.abs(to.z - FIELD.z)).toBeLessThan(FIELD.width);
    }
  });
});
