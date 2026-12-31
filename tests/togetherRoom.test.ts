import { Group } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Friend } from '../src/dev/friends';
import { Together } from '../src/game/together/together';
import type { CarState } from '../src/link/messages';
import { COURSES } from '../src/rules/jobs';
import { BEATEN_COINS, FINISHED, READY } from '../src/rules/together';
import { CAR_SPECS } from '../src/vehicles/catalog';

/**
 * The computer of the referee as it is in the game, only without pictures. Friends send real messages. What matters here is the order: the referee
 * looks ten times a second, and between two looks anything can happen, several things at once.
 */

// Painting a car needs a browser.
vi.mock('../src/vehicles/carMesh', () => ({ CarMesh: class {} }));

/** Seconds until the next look of the referee. */
const LOOK = 0.1;
const pass = (seconds: number) => vi.advanceTimersByTime(seconds * 1000);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'setInterval', 'clearInterval'] });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('addEventListener', () => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function computer() {
  const nothing = () => {},
    /** Every sound, and everything else that nobody asks about here. */
    silent = new Proxy({}, { get: () => nothing }),
    told: string[] = [],
    save = { car: 'bean', horn: 'beep', hour: 9, dayMode: 'passes', money: 100 },
    none = { follow: nothing, pack: () => [], grow: nothing, cars: [], everyCar: [] },
    jobs = {
      current: undefined as unknown,
      destination: undefined,
      distance: () => 50,
      start: () => {
        jobs.current = { done: false, index: 0, stops: [1, 2, 3] };
      },
      end: () => {
        jobs.current = undefined;
      },
    },
    physics = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, roll: 0, yawRate: 0, steer: 0 },
    gathered = vi.fn(),
    together = new Together(
      {
        save,
        sound: silent,
        hud: { toast: (title: string, text = '') => told.push(`${title} ${text}`) },
        stage: { scene: new Group() },
        store: nothing,
      } as never,
      {
        player: { physics, spec: CAR_SPECS[0], velocity: 0, damage: 0, paint: 0xf2553d },
        jobs,
        police: { police: { cars: [] } },
        traffic: none,
        countryTraffic: none,
        playing: false,
        gather: gathered,
        leaveRide: nothing,
        cheer: nothing,
      } as never,
    );
  return {
    together,
    save,
    told,
    gathered,
    get match() {
      return together.match.state;
    },
    finish() {
      if (jobs.current) (jobs.current as { done: boolean }).done = true;
    },
  };
}
const RACE = { kind: 'wish', wish: 'race', course: COURSES[0].id } as const;

describe('between two looks of the referee', () => {
  /** A race of three that has begun. */
  const racing = () => {
    const host = computer(),
      [one, two] = [new Friend(host.together), new Friend(host.together)];
    const alive = () => {
      for (const f of [one, two]) f.show({ gates: 1 });
      pass(LOOK);
    };
    alive();
    one.say(RACE);
    for (let t = 0; t < READY + 1; t += LOOK) alive();
    expect(host.match).toMatchObject({ phase: 'run', players: [0, 1, 2] });
    return { host, one, two };
  };
  it('a winner can finish and leave, and still has won', () => {
    const { host, one, two } = racing();
    one.show({ gates: FINISHED });
    one.leave();
    pass(LOOK * 2);
    expect(host.match!.list.map(([who]) => who)).toEqual([1]);
    host.finish();
    two.show({ gates: 1 });
    pass(1);
    two.show({ gates: FINISHED });
    pass(1);
    expect(host.match!.phase).toBe('over');
    expect(host.save.money).toBe(100 + BEATEN_COINS);
    // Three red and yellow beans, and each has a name of its own in the result.
    const result = host.told.find((t) => t.includes('You are 2nd'))!;
    expect(result).toMatch(/1\. The Yellow Bean 0:0\d · 2\. You .* · 3\. The Yellow Bean 2 /);
  });
  it('a name is free again when the game is over', () => {
    const { host, one, two } = racing();
    one.leave();
    const third = new Friend(host.together);
    third.show({});
    const names = () => host.together.view().players.map((p) => p.name);
    expect(names()).toEqual(['Red Bean', 'Yellow Bean 2', 'Yellow Bean 3']);
    two.say({ ...RACE, wish: 'stop' });
    pass(1);
    expect(host.match).toBeUndefined();
    expect(names()).toEqual(['Red Bean', 'Yellow Bean', 'Yellow Bean 2']);
  });
  it('somebody who leaves one gate too early has not finished', () => {
    const { host, one, two } = racing();
    one.show({ gates: 3 });
    one.leave();
    two.show({ gates: FINISHED });
    pass(LOOK * 2);
    expect(host.match).toMatchObject({ players: [0, 2] });
    expect(host.match!.list.map(([who]) => who)).toEqual([2]);
  });
  it('a wish leaves together with whoever had it', () => {
    const host = computer(),
      [one, two] = [new Friend(host.together), new Friend(host.together)];
    one.show({});
    pass(LOOK);
    // Two has not said yet where it is.
    two.say(RACE);
    pass(LOOK * 2);
    expect(host.match).toBeUndefined();
    two.leave();
    for (let i = 0; i < 40; i++) {
      one.show({});
      pass(LOOK);
    }
    expect(host.match).toBeUndefined();
    expect(host.gathered).not.toHaveBeenCalled();
  });
});

it('whatever happens in whatever order, results are right, nobody loses coins, and no game begins without the one who wished', () => {
  /** Chance that can be repeated. */
  const dice = (seed: number) => () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const seen = { races: 0, wins: 0, gone: 0, waits: 0 };
  for (let seed = 1; seed <= 40; seed++) {
    const chance = dice(seed * 7919),
      host = computer(),
      where = `seed ${seed}`;
    interface Guest {
      friend: Friend;
      state: Partial<CarState>;
      here: boolean;
      /** Its computer says nothing any more. */
      stuck: boolean;
    }
    const guests = new Map<number, Guest>(),
      /** Those who must stand in the result of this race. */
      through = new Set<number>();
    let next = 1,
      /** Those who have wished and are still there, the first one first. */
      wishers: number[] = [],
      match = 0,
      ran = false,
      paid = '';
    const show = (g: Guest) => {
      // Two messages in the same millisecond would count as one.
      pass(0.001);
      g.friend.show(g.state);
      g.here = true;
    };
    const finish = (id: number, g: Guest) => {
      g.state.gates = FINISHED;
      const before = host.match;
      show(g);
      if (before?.phase === 'run' && before.game === 'race' && before.players.includes(id)) through.add(id);
    };
    for (let step = 0; step < 700; step++) {
      // Up to four things before the referee looks again
      for (let n = Math.floor(chance() * 5); n > 0; n--) {
        const what = chance(),
          ids = [...guests.keys()],
          id = ids[Math.floor(chance() * ids.length)],
          g = guests.get(id);
        if (what < 0.02 && guests.size < 3) {
          const id = next++;
          guests.set(id, { friend: new Friend(host.together), state: { gates: 0 }, here: false, stuck: false });
        } else if (!g) continue;
        else if (what < 0.035 && !g.stuck) {
          // Many finish and are gone at once.
          if (chance() < 0.5 && g.here) finish(id, g);
          g.friend.leave();
          guests.delete(id);
          wishers = wishers.filter((o) => o !== id);
          seen.gone++;
        } else if (what < 0.07 && !g.stuck) {
          if (!host.match && !wishers.includes(id)) wishers.push(id);
          g.friend.say(chance() < 0.8 ? RACE : { ...RACE, wish: 'cops', course: '' });
        } else if (what < 0.1 && g.here && !g.stuck) finish(id, g);
        else if (what < 0.13) host.finish();
        else if (what < 0.135) g.stuck = true;
        else if (what < 0.15) g.stuck = false;
        else if (what < 0.18) g.state.paused = !g.state.paused;
        else if (!g.stuck) show(g);
      }
      const purse = host.save.money,
        before = host.match;
      pass(LOOK);
      const { match: state } = host;
      expect(host.save.money, where).toBeGreaterThanOrEqual(purse);
      // Whoever is stuck for too long is thrown out.
      const inside = new Set(host.together.inspect().others.map((o) => o.id));
      for (const [id, g] of guests)
        if (!inside.has(id)) {
          expect(g.stuck || !g.here, where).toBe(true);
          guests.delete(id);
          wishers = wishers.filter((o) => o !== id);
        }
      if (!state) {
        if (before) wishers = [];
        if (wishers.length) seen.waits++;
        continue;
      }
      if (state.id !== match) {
        expect(
          wishers.some((id) => state.players.includes(id)),
          where,
        ).toBe(true);
        wishers = [];
        match = state.id;
        ran = false;
        through.clear();
        for (const g of guests.values()) g.state.gates = 0;
      }
      if (state.game !== 'race') continue;
      if (state.phase === 'run' && !ran) {
        ran = true;
        seen.races++;
      }
      const listed = state.list.map(([who]) => who);
      expect(new Set(listed).size, where).toBe(listed.length);
      if (state.phase === 'over' && paid !== `${state.id}`) {
        paid = `${state.id}`;
        // Told five times a second, so only the end has to say everything.
        for (const id of through) expect(listed, where).toContain(id);
        if (host.save.money > purse) seen.wins++;
        const result = host.told.filter((t) => /1\. /.test(t)).at(-1);
        const names = [...(result?.matchAll(/\d\. (.*?) \d+:\d\d/g) ?? [])].map(([, name]) => name);
        expect(new Set(names).size, `${where} ${result}`).toBe(names.length);
      } else expect(host.save.money, where).toBe(purse);
    }
    host.together.leave();
  }
  // It has really happened, or this test would say nothing.
  for (const [what, times] of Object.entries(seen)) expect(times, what).toBeGreaterThan(20);
});
