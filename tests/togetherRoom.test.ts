import { Group } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Friend } from '../src/dev/friends';
import type { Question } from '../src/game/together/matchPlay';
import { Together } from '../src/game/together/together';
import type { CarState } from '../src/link/messages';
import { BEATEN_COINS, READY } from '../src/rules/games/game';
import { FINISHED } from '../src/rules/games/race';
import { COURSES } from '../src/rules/jobs';
import { ASKED } from '../src/rules/together';
import { CAR_SPECS } from '../src/vehicles/catalog';

/**
 * The computer of the referee as it is in the game, only without pictures. Friends send real messages. What matters here is the order: the referee
 * looks ten times a second, and between two looks anything can happen, several things at once.
 */

// Painting a car needs a browser.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    body = new Group();
    broken = false;
    constructor(readonly spec: unknown) {}
    decorate() {}
    repair() {}
    update() {}
    sitInside() {}
    dispose() {}
    setColor() {}
  },
}));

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
  let question: Question | undefined;
  const nothing = () => {},
    /** Every sound, and everything else that nobody asks about here. */
    silent = new Proxy({}, { get: () => nothing }),
    told: string[] = [],
    shown: string[] = [],
    save = { car: 'bean', setups: {}, horn: 'beep', hour: 9, dayMode: 'passes', money: 100 },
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
    mended = vi.fn(),
    met = vi.fn(),
    police = {
      cars: [],
      active: false,
      help: (cars: number) => helped.push(cars),
      sendHome: () => helped.push(0),
    },
    /** Police cars that were called, one entry for each change. */
    helped: number[] = [],
    together = new Together(
      {
        save,
        sound: silent,
        hud: {
          toast: (title: string, text = '') => told.push(`${title} ${text}`),
          curtain: () => {},
          showJob: (title: string) => shown.push(title),
        },
        stage: { scene: new Group(), camera: new Group() },
        store: nothing,
      } as never,
      {
        player: {
          physics,
          spec: CAR_SPECS[0],
          groundSpeed: 0,
          damage: 0,
          paint: 0xf2553d,
          setup: {},
          repairAtOnce: mended,
        },
        jobs,
        police: { police },
        traffic: none,
        countryTraffic: none,
        running: true,
        paint: { hits: 0, washes: 0, seeShots: nothing, seeSplat: nothing },
        ball: { goals: [0, 0], receive: nothing, meet: met, state: {} },
        gather: gathered,
        ask: (q?: Question) => {
          question = q;
        },
        leaveRide: nothing,
        cheer: nothing,
      } as never,
    );
  return {
    together,
    save,
    told,
    shown,
    gathered,
    mended,
    met,
    chase(on: boolean) {
      police.active = on;
    },
    helped,
    get question() {
      return question;
    },
    get match() {
      return together.match.state;
    },
    finish() {
      if (jobs.current) (jobs.current as { done: boolean }).done = true;
    },
  };
}
const YES = { kind: 'wish', wish: 'yes', course: '', rules: [], without: [], about: 0 } as const;
const RACE = { kind: 'wish', wish: 'race', course: COURSES[0].id, rules: [], without: [], about: 0 } as const;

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
    alive();
    host.question!.answer(true);
    two.say({ ...YES, about: host.match!.id });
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
  it('ends the one that was on the screen, and never the next one', () => {
    const { host, two } = racing(),
      old = host.match!.id;
    two.say({ ...RACE, wish: 'stop', about: old });
    pass(1);
    expect(host.match).toBeUndefined();
    two.say(RACE);
    pass(0.3);
    expect(host.match!.id).not.toBe(old);
    // Somebody still had the break screen of the last game open.
    two.say({ ...RACE, wish: 'stop', about: old });
    pass(0.3);
    expect(host.match).toBeDefined();
    two.say({ ...RACE, wish: 'stop', about: host.match!.id });
    pass(0.3);
    expect(host.match).toBeUndefined();
  });
  it('a name is free again when the game is over', () => {
    const { host, one, two } = racing();
    one.leave();
    const third = new Friend(host.together);
    third.show({});
    const names = () => host.together.view().players.map((p) => p.name);
    expect(names()).toEqual(['Red Bean', 'Yellow Bean 2', 'Yellow Bean 3']);
    two.say({ ...RACE, wish: 'stop', about: host.match!.id });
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
  it('a question comes, and goes away with the answer or when it is too late', () => {
    const host = computer(),
      [one, two] = [new Friend(host.together), new Friend(host.together)];
    const alive = (seconds: number) => {
      for (let t = 0; t < seconds; t += LOOK) {
        for (const f of [one, two]) f.show({});
        pass(LOOK);
      }
    };
    alive(LOOK);
    one.say({ kind: 'wish', wish: 'cops', course: '', rules: [180, 10, 1, 2], without: [], about: 0 });
    alive(LOOK);
    expect(host.question?.title).toMatch(/Yellow Bean asks.*cops and robbers/);
    expect(host.question?.text).toBe('3 minutes · 10 seconds head start · 2 extra police cars');
    // Nobody is brought anywhere before everybody has answered.
    alive(2);
    expect(host.gathered).not.toHaveBeenCalled();
    host.question!.answer(false);
    alive(0.5);
    expect(host.question).toBeUndefined();
    two.say({ ...YES, about: host.match!.id });
    alive(READY + 1);
    // The others play without this one.
    expect(host.match).toMatchObject({ phase: 'run', players: [1, 2] });
    expect(host.gathered).not.toHaveBeenCalled();
    expect(host.together.match.playing).toBe(false);
    one.say({ ...YES, wish: 'stop', about: host.match!.id });
    alive(1);
    // The next one, and this time nobody answers.
    two.say(RACE);
    alive(LOOK);
    expect(host.question?.text).toMatch(/A race/);
    alive(ASKED + 1);
    expect(host.question).toBeUndefined();
    expect(host.match).toBeUndefined();
  });
  it('the police of the computer come to the robber, and go home when the round is over', () => {
    const host = computer(),
      one = new Friend(host.together);
    const alive = (seconds: number, state: Partial<CarState> = {}) => {
      for (let t = 0; t < seconds; t += LOOK) {
        // Its pictures go on, so it is no break.
        host.together.before(LOOK);
        one.show({ x: 900, ...state });
        pass(LOOK);
      }
    };
    alive(LOOK);
    one.say({ kind: 'wish', wish: 'cops', course: '', rules: [60, 3, 1, 3], without: [], about: 0 });
    alive(LOOK);
    host.question!.answer(true);
    alive(READY - 1);
    expect(host.helped).toEqual([]);
    alive(2);
    // This computer has the lowest number, so it is the first robber.
    expect(host.helped).toEqual([3]);
    alive(61);
    expect(host.match).toMatchObject({ phase: 'over', result: 'away' });
    expect(host.helped).toEqual([3, 0]);
    // In the next round it is one of the police, and the cars come to the other computer.
    alive(30);
    expect(host.match).toMatchObject({ phase: 'run', robber: 1 });
    expect(host.helped).toEqual([3, 0]);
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
  for (let seed = 1; seed <= 80; seed++) {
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
        else if (what < 0.15) {
          // Its first word: somebody who stays silent for too long is thrown out.
          g.stuck = false;
          show(g);
        } else if (what < 0.18) g.state.paused = !g.state.paused;
        else if (what < 0.3 && !g.stuck)
          g.friend.say({ ...YES, wish: chance() < 0.85 ? 'yes' : 'no', about: host.match?.id ?? 0 });
        else if (what < 0.34) host.question?.answer(chance() < 0.85);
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
          `${where} step ${step} ${JSON.stringify(state)} ${wishers} before ${JSON.stringify(before)}`,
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

describe('a game without a room', () => {
  /** The world moves on for so many seconds. */
  const drive = ({ together }: ReturnType<typeof computer>, seconds: number) => {
    for (let t = 0; t < seconds; t += LOOK) {
      pass(LOOK);
      together.before(LOOK);
      together.after(LOOK, false);
    }
  };
  it('goes from the start to the end, and a break stops its clock', () => {
    const host = computer();
    host.together.start('race', COURSES[0].id);
    drive(host, 1);
    expect(host.match).toMatchObject({ phase: 'ready', players: [0] });
    expect(host.gathered).toHaveBeenCalledTimes(1);
    expect(host.together.control({ gas: 1 } as never)).toMatchObject({ gas: 0, handbrake: true });
    const { clock } = host.match!;
    pass(60);
    expect(host.match!.clock).toBe(clock);
    drive(host, READY + 1);
    expect(host.match!.phase).toBe('run');
    host.finish();
    drive(host, 1);
    // No coins for having beaten nobody, and the medal comes from the job.
    expect(host.match!.phase).toBe('over');
    expect(host.save.money).toBe(100);
    drive(host, 10);
    expect(host.match).toBeUndefined();
    // And once more
    host.together.start('race', COURSES[0].id);
    drive(host, 1);
    expect(host.match).toMatchObject({ phase: 'ready' });
  });
  it('ends when somebody stops it, and when a room is opened', () => {
    const host = computer();
    host.together.start('race', COURSES[0].id);
    drive(host, 1);
    host.together.stop();
    drive(host, 0.5);
    expect(host.match).toBeUndefined();
    host.together.start('race', COURSES[0].id);
    drive(host, 1);
    const friend = new Friend(host.together);
    friend.show({});
    pass(1);
    expect(host.match).toBeUndefined();
    expect(host.together.view().players).toHaveLength(2);
  });
  it('stops at once behind a menu, also in a room where nobody else is', () => {
    const host = computer();
    host.together.host();
    host.together.start('race', COURSES[0].id);
    for (let t = 0; t < 1; t += LOOK) {
      host.together.before(LOOK);
      pass(LOOK);
    }
    expect(host.match).toMatchObject({ phase: 'ready' });
    // The menu is open: no picture any more
    pass(3);
    const { clock } = host.match!;
    pass(3);
    expect(host.match!.clock).toBe(clock);
    host.together.stop();
    pass(1);
    expect(host.match).toBeUndefined();
    expect(host.together.busy).toBeUndefined();
  });
  it('is no way out of a chase', () => {
    const host = computer();
    host.chase(true);
    expect(host.together.busy).toMatch(/chase/);
    host.together.start('race', COURSES[0].id);
    drive(host, 1);
    expect(host.match).toBeUndefined();
    host.chase(false);
    expect(host.together.busy).toBeUndefined();
  });
  it('begins with a new score, also when its number was there before', () => {
    const host = computer();
    for (const game of [1, 2]) {
      host.together.start('race', COURSES[0].id);
      drive(host, 1);
      expect(host.met).toHaveBeenCalledTimes(game);
      host.together.stop();
      drive(host, 1);
    }
  });
  it('a derby of somebody else goes on while this computer paints no pictures', () => {
    const host = computer(),
      friend = new Friend(host.together),
      alive = (seconds: number) => {
        for (let t = 0; t < seconds; t += LOOK) {
          friend.show({});
          pass(LOOK);
        }
      };
    alive(0.3);
    friend.say({ kind: 'wish', wish: 'derby', course: '', rules: [6, 1, 0, 0], without: [0], about: 0 });
    alive(READY + 3);
    expect(host.match).toMatchObject({ phase: 'run', players: [1], list: [] });
    expect(host.together.bots.fighters).toHaveLength(5);
    // And it mends nobody who has only looked on.
    friend.say({ kind: 'wish', wish: 'stop', course: '', rules: [], without: [], about: host.match!.id });
    alive(0.5);
    expect(host.match).toBeUndefined();
    expect(host.mended).not.toHaveBeenCalled();
  });
});
