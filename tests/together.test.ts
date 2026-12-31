import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Explorer } from '../src/game/explorer';
import { Bumps } from '../src/game/together/bumps';
import { type Bumper, bumperOf, playersTouch } from '../src/game/together/contact';
import { MatchPlay } from '../src/game/together/matchPlay';
import { nameAmong, nameOf } from '../src/game/together/otherCar';
import { OwnCar } from '../src/game/together/ownCar';
import { Players } from '../src/game/together/players';
import { SharedWorld } from '../src/game/together/sharedWorld';
import { pickStreet, startPlace } from '../src/game/together/startPlaces';
import { type CarState, type MatchState, readMessage } from '../src/link/messages';
import { COURSES } from '../src/rules/jobs';
import { Referee } from '../src/rules/referee';
import {
  AWAY_COINS,
  BEATEN_COINS,
  CAUGHT_COINS,
  type Contender,
  FINISHED,
  GET_AWAY,
  LAST_CHANCE,
  Match,
  placeOf,
  placeText,
  prize,
  READY,
  racers,
  SHOWN,
  standings,
} from '../src/rules/together';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { makeColliders } from '../src/world/colliders';
import { CountryTraffic } from '../src/world/countryTraffic';
import { addIslandColliders } from '../src/world/island';
import { land, makeLayout, NETWORK, onWay, PLACES } from '../src/world/plan';
import { Traffic } from '../src/world/traffic';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    broken = false;
    damage = 0;
    spec: unknown;
    constructor(spec: unknown) {
      this.spec = spec;
    }
    repair() {}
    update() {}
  },
}));

/** All of them look along x, so `x` is the way from bumper to bumper and `z` the way to the side. */
const somebody = (
  id: number,
  {
    x = id * 500,
    y = 0,
    z = 0,
    length = 4.3,
    ...more
  }: Partial<Contender & Record<'x' | 'y' | 'z' | 'length', number>> = {},
): Contender => ({
  id,
  body: bumperOf({ length, width: 2, mass: 1 }, { x, y, z, vx: 0, vz: 0, yaw: Math.PI / 2 }),
  speed: 15,
  paused: false,
  swims: 0,
  gates: 0,
  ahead: 100,
  ...more,
});
/** Lets time pass until `done`, at most so many seconds. Returns how many it were. */
function play(match: Match, who: () => Contender[], done: (s: MatchState) => boolean, longest = 400) {
  let t = 0;
  for (; t < longest && !done(match.state); t += 0.1) match.update(0.1, who());
  return t;
}
const running = (s: MatchState) => s.phase === 'run';
const over = (s: MatchState) => s.phase === 'over';

describe('cops and robbers', () => {
  const begin = (players: number[], who: () => Contender[]) => {
    const match = new Match(1, 'cops', players, () => 7);
    expect(play(match, who, running)).toBeCloseTo(READY, 0);
    return match;
  };
  it('is won by a robber who stays away until the clock runs out', () => {
    const all = [somebody(0), somebody(1)],
      match = begin([0, 1], () => all);
    expect(play(match, () => all, over)).toBeCloseTo(GET_AWAY[0], 0);
    expect(match.state.result).toBe('away');
    expect([prize(match.state, 0), prize(match.state, 1)]).toEqual([AWAY_COINS, 0]);
  });
  it('is shorter against more police', () => {
    expect(
      [
        [0, 1],
        [0, 1, 2],
        [0, 1, 2, 3],
      ].map((p) => new Match(1, 'cops', p, () => 0).state.total),
    ).toEqual(GET_AWAY);
  });
  it('needs some seconds at the bumper, fewer with two cars, and fewest when the robber stands', () => {
    const caughtIn = (cops: number, speed: number) => {
      const all = [somebody(0, { x: 0, speed }), ...[1, 2].map((id) => somebody(id, { x: id <= cops ? 5 : 900 }))],
        match = begin([0, 1, 2], () => all);
      const t = play(match, () => all, over);
      expect(match.state.result).toBe('caught');
      expect([0, 1, 2].map((id) => prize(match.state, id))).toEqual([0, CAUGHT_COINS, CAUGHT_COINS]);
      return t;
    };
    const [one, two, standing] = [caughtIn(1, 15), caughtIn(2, 15), caughtIn(1, 0)];
    expect(one).toBeGreaterThan(4);
    expect(two).toBeLessThan(one);
    expect(standing).toBeLessThan(two);
  });
  it('forgets a grip that was shaken off', () => {
    let near = true;
    const who = () => [somebody(0, { x: 0 }), somebody(1, { x: near ? 5 : 90 })],
      match = begin([0, 1], who);
    play(match, who, (s) => s.held > 0.6);
    near = false;
    play(match, who, (s) => s.held === 0, 5);
    expect(match.state).toMatchObject({ held: 0, phase: 'run' });
  });
  it('does not catch from the bridge above', () => {
    const all = [somebody(0, { x: 0 }), somebody(1, { x: 1, y: 8 })],
      match = begin([0, 1], () => all);
    play(match, () => all, over, 20);
    expect(match.state.held).toBe(0);
  });
  it('waits while the robber has a break, so a menu is neither a way out nor a trap', () => {
    const all = [somebody(0, { x: 0, speed: 0, paused: true }), somebody(1, { x: 2 })],
      match = begin([0, 1], () => all),
      { clock } = match.state;
    play(match, () => all, over, 30);
    expect(match.state).toMatchObject({ phase: 'run', held: 0, clock });
  });
  it('is lost in the water, but not because of a bath before the start', () => {
    let swims = 3;
    const who = () => [somebody(0, { swims }), somebody(1)],
      match = begin([0, 1], who);
    play(match, who, over, 2);
    expect(match.state.phase).toBe('run');
    swims++;
    play(match, who, over, 1);
    expect(match.state.result).toBe('caught');
  });
  it('makes everybody the robber once, and then it is over', () => {
    const all = [0, 2, 3].map((id) => somebody(id)),
      match = begin([0, 2, 3], () => all),
      robbers = new Set<number>();
    play(
      match,
      () => all,
      (s) => !robbers.add(s.robber) || s.phase === 'ended',
      1000,
    );
    expect([...robbers]).toEqual([0, 2, 3]);
    expect(match.state.list).toHaveLength(3);
  });
  it('makes everybody the robber also when they came in another order', () => {
    const all = [0, 2, 1].map((id) => somebody(id)),
      match = begin([0, 2, 1], () => all);
    play(
      match,
      () => all,
      (s) => s.phase === 'ended',
      1000,
    );
    expect(match.state.list.map(([who]) => who).sort()).toEqual([0, 1, 2]);
  });
  it('catches from bumper to bumper, however long the cars are', () => {
    // A limo right behind a bus: their middles are nearly seven metres apart.
    const all = [somebody(0, { x: 0, length: 6.6 }), somebody(1, { x: 7.2, length: 6.8 })],
      match = begin([0, 1], () => all);
    play(match, () => all, over, 10);
    expect(match.state.result).toBe('caught');
  });
  it('does not catch from the other side of the street, however long the cars are', () => {
    const all = [somebody(0, { x: 0, length: 6.8, speed: 0 }), somebody(1, { x: 0, z: 8.5, length: 6.6 })],
      match = begin([0, 1], () => all);
    play(match, () => all, over, 10);
    expect(match.state.held).toBe(0);
  });
  it('goes on with the next robber when this one has left, and ends when nobody else is there', () => {
    let all = [0, 1, 2].map((id) => somebody(id));
    const match = begin([0, 1, 2], () => all);
    all = all.slice(1);
    match.update(0.1, all);
    expect(match.state).toMatchObject({ robber: 1, phase: 'ready', players: [1, 2] });
    match.update(0.1, all.slice(0, 1));
    expect(match.ended).toBe(true);
  });
});

describe('a race', () => {
  const begin = (all: () => Contender[]) => {
    const match = new Match(
      1,
      'race',
      all().map((c) => c.id),
      () => 0,
      'block',
    );
    play(match, all, running);
    return match;
  };
  it('is over when everybody is through, and pays for everybody who was beaten', () => {
    const gates = new Map([
      [0, 1],
      [1, 2],
      [2, 0],
    ]);
    const all = () => [0, 1, 2].map((id) => somebody(id, { gates: gates.get(id) })),
      match = begin(all);
    expect(standings(match.state, all())).toEqual([1, 0, 2]);
    for (const id of [2, 0, 1]) {
      gates.set(id, FINISHED);
      match.update(1, all());
    }
    expect(match.state.phase).toBe('over');
    expect(match.state.list.map(([who]) => who)).toEqual([2, 0, 1]);
    expect([0, 1, 2].map((id) => prize(match.state, id))).toEqual([BEATEN_COINS, 0, BEATEN_COINS * 2]);
    play(match, all, (s) => s.phase === 'ended', SHOWN + 1);
    expect(match.ended).toBe(true);
  });
  it('counts somebody who has won and left, and forgets somebody who left on the way', () => {
    let here = [0, 1, 2, 3];
    const done = new Set<number>(),
      all = () => here.map((id) => somebody(id, { gates: done.has(id) ? FINISHED : 1 })),
      match = begin(all);
    // 1 wins and leaves, 3 leaves in the middle of it, then 0 and 2 finish.
    done.add(1);
    match.update(1, all());
    here = [0, 2];
    match.update(1, all());
    for (const id of [0, 2]) {
      done.add(id);
      match.update(1, all());
    }
    const { state } = match;
    expect(state).toMatchObject({ phase: 'over', players: [0, 2] });
    expect(racers(state)).toEqual([1, 0, 2]);
    expect([1, 0, 2].map((id) => placeOf(state, id))).toEqual([1, 2, 3]);
    expect([0, 2].map((id) => prize(state, id))).toEqual([BEATEN_COINS, 0]);
  });
  it('gives the same place and the same coins to two who are through together', () => {
    const gates = [1, 1, 1],
      all = () => gates.map((g, id) => somebody(id, { gates: g })),
      match = begin(all);
    gates[0] = gates[1] = FINISHED;
    match.update(0.1, all());
    gates[2] = FINISHED;
    match.update(0.1, all());
    expect([0, 1, 2].map((id) => placeOf(match.state, id))).toEqual([1, 1, 3]);
    expect([0, 1, 2].map((id) => prize(match.state, id))).toEqual([BEATEN_COINS * 2, BEATEN_COINS * 2, 0]);
  });
  it('does not wait forever for the last one', () => {
    const all = [somebody(0, { gates: FINISHED }), somebody(1)],
      match = begin(() => all);
    expect(play(match, () => all, over)).toBeCloseTo(LAST_CHANCE, 0);
    expect(prize(match.state, 1)).toBe(0);
  });
  it('is led by whoever has more gates, and then by whoever is nearer to the next one', () => {
    const all = [somebody(0, { gates: 2, ahead: 90 }), somebody(1, { gates: 2, ahead: 20 }), somebody(2, { gates: 3 })];
    expect(standings(begin(() => all).state, all)).toEqual([2, 1, 0]);
    expect([1, 2, 3, 4].map(placeText)).toEqual(['1st', '2nd', '3rd', '4th']);
  });
});

describe('the referee', () => {
  const two = [somebody(0), somebody(1)];
  /** Ten beats a second, and everything that was told. */
  const watch = (referee: Referee, seconds: number, from = 0) => {
    const told: MatchState[] = [];
    for (let i = 0; i < seconds * 10; i++) {
      const news = referee.update(0.1, from + i / 10, two);
      if (news) told.push(news);
    }
    return told;
  };
  it('starts only what is possible', () => {
    const referee = new Referee(() => 0),
      wish = (wish: 'cops' | 'race', course = '') => ({ kind: 'wish', wish, course }) as const;
    referee.grant(wish('cops'), 0);
    expect(referee.update(0.1, 0, [somebody(0)])).toBeUndefined();
    referee.grant(wish('race', 'to the moon'), 0);
    expect(watch(referee, 1)).toEqual([]);
    referee.grant(wish('race', COURSES[0].id), 0);
    // One at a time
    referee.grant(wish('cops'), 0);
    expect(watch(referee, 1)[0]).toMatchObject({ id: 1, game: 'race' });
  });
  it('waits for somebody who is just coming in, but not for ever', () => {
    const cops = { kind: 'wish', wish: 'cops', course: '' } as const,
      three = [...two, somebody(2)];
    // The wish of number 2 was faster than its car.
    const referee = new Referee(() => 0);
    referee.grant(cops, 0);
    expect(referee.update(0.1, 0.1, two, true)).toBeUndefined();
    expect(referee.update(0.1, 0.2, three)?.players).toEqual([0, 1, 2]);
    // Also with two in the room
    const small = new Referee(() => 0);
    small.grant(cops, 0);
    expect(small.update(0.1, 0.1, [somebody(0)], true)).toBeUndefined();
    expect(small.update(0.1, 0.2, two)?.players).toEqual([0, 1]);
    // A computer that never says where it is
    const patient = new Referee(() => 0);
    patient.grant(cops, 0);
    expect(patient.update(0.1, 2.9, two, true)).toBeUndefined();
    expect(patient.update(0.1, 3.1, two, true)?.players).toEqual([0, 1]);
    // Stop also takes back a wish
    const stopped = new Referee(() => 0);
    stopped.grant(cops, 0);
    stopped.grant({ ...cops, wish: 'stop' }, 0.1);
    expect(stopped.update(0.1, 0.2, two)).toBeUndefined();
  });
  it('tells about five times a second how it stands', () => {
    const referee = new Referee(() => 0);
    referee.grant({ kind: 'wish', wish: 'cops', course: '' }, 0);
    const told = watch(referee, READY + 2),
      phases = told.map((m) => m.phase);
    expect(told.length).toBeGreaterThan((READY + 2) * 4);
    expect(told.length).toBeLessThan((READY + 2) * 6);
    expect(new Set(phases)).toEqual(new Set(['ready', 'run']));
    // What was told once does not change afterwards.
    expect(told[0].clock).toBeGreaterThan(told[3].clock);
  });
  it('does not wait with the start until it is time for the next message', () => {
    const referee = new Referee(() => 0);
    referee.grant({ kind: 'wish', wish: 'cops', course: '' }, 0);
    expect(referee.update(READY - 0.05, 0, two)?.phase).toBe('ready');
    expect(referee.update(0.1, 0.1, two)?.phase).toBe('run');
    expect(referee.update(0.05, 0.15, two)).toBeUndefined();
  });
  it('says once that it is over, and the next match has another number', () => {
    const referee = new Referee(() => 0),
      cops = { kind: 'wish', wish: 'cops', course: '' } as const;
    referee.grant(cops, 0);
    watch(referee, 1);
    referee.grant({ ...cops, wish: 'stop' }, 0);
    expect(watch(referee, 2, 1).map((m) => m.phase)).toEqual(['ended']);
    referee.grant(cops, 0);
    expect(watch(referee, 1, 3)[0]).toMatchObject({ id: 2, phase: 'ready' });
  });
  it('does not break the game of somebody else with a course that does not exist', () => {
    const gather = vi.fn(),
      play = new MatchPlay({} as never, {} as never, {} as never, { me: 1, gather } as never);
    play.receive({ ...new Match(1, 'race', [0, 1], () => 0, COURSES[0].id).state, course: 'nowhere' });
    expect(play.playing).toBeFalsy();
    expect(gather).not.toHaveBeenCalled();
  });
});

describe('whatever happens in a room', () => {
  /** Chance that can be repeated. */
  const dice = (seed: number) => () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  it('pays each round once and never takes coins away, and nobody inherits a match', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const chance = dice(seed * 7919),
        referee = new Referee(() => 0),
        cars = new Map([[0, somebody(0)]]),
        purses = new Map<number, Map<string, number>>();
      let next = 1,
        now = 0;
      const played = new Set<number>();
      for (let step = 0; step < 900; step++) {
        const what = chance(),
          ids = [...cars.keys()],
          some = ids[Math.floor(chance() * ids.length)],
          car = cars.get(some)!;
        if (what < 0.02 && cars.size < 4) cars.set(next, somebody(next++));
        else if (what < 0.03 && some) cars.delete(some);
        else if (what < 0.06)
          referee.grant({ kind: 'wish', wish: chance() < 0.7 ? 'race' : 'cops', course: COURSES[0].id }, now);
        else if (what < 0.063) referee.grant({ kind: 'wish', wish: 'stop', course: '' }, now);
        else if (what < 0.1) car.paused = !car.paused;
        else if (what < 0.15) car.gates = FINISHED;
        now += 0.25;
        const state = referee.update(0.25, now, [...cars.values()]);
        if (!state) continue;
        // A new match: everybody begins at the first gate, and whoever comes later is not in it.
        if (state.phase === 'ready') {
          for (const c of cars.values()) c.gates = 0;
          for (const id of state.players) played.add(id * 1000 + state.id);
        }
        for (const id of state.players) expect(played.has(id * 1000 + state.id)).toBe(true);
        if (state.phase !== 'over') continue;
        for (const id of state.players) {
          const purse = purses.get(id) ?? new Map<string, number>(),
            round = `${state.id}:${state.round}`,
            coins = prize(state, id);
          purses.set(id, purse);
          expect(coins).toBeGreaterThanOrEqual(0);
          // Told again and again, and always the same, also when somebody leaves while the result is shown.
          if (state.game === 'race' && purse.has(round)) expect(coins).toBeLessThanOrEqual(purse.get(round)!);
          else purse.set(round, coins);
        }
      }
    }
  });
  it('puts coins into the purse once, however often the result is told', () => {
    const save = { money: 100 },
      nothing = () => {},
      play = new MatchPlay(
        {
          save,
          store: nothing,
          hud: { toast: nothing },
          sound: { fanfare: nothing, cheer: nothing, pop: nothing },
        } as never,
        {} as never,
        { end: nothing } as never,
        { me: 2, nameOf: () => 'Bean', gather: nothing, contenders: [] } as never,
      ),
      over = { ...new Match(1, 'race', [0, 2], () => 0, COURSES[0].id).state, phase: 'over' as const };
    // The winner has left, and number 2 is the last one.
    const last = {
      ...over,
      list: [
        [1, 50],
        [0, 60],
        [2, 70],
      ],
    };
    for (let i = 0; i < 3; i++) play.receive(last);
    expect(save.money).toBe(100);
    for (let i = 0; i < 3; i++) play.receive({ ...last, id: 2, list: [2, 0, 1].map((id, i) => [id, 50 + i]) });
    expect(save.money).toBe(100 + 2 * BEATEN_COINS);
  });
});

describe('the start of a game', () => {
  const layout = makeLayout(),
    walls = makeColliders(layout);
  addIslandColliders(walls);
  const free = (match: MatchState, name: string) => {
    const places = match.players.map((id) => startPlace(match, id)!);
    for (const [i, p] of places.entries()) {
      // Two narrow lanes beside each other: a car is about two metres wide.
      for (const q of places.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.z - q.z), name).toBeGreaterThan(4);
      const hit = walls.hit(p.x, p.z, 1.2, p.y + 0.5);
      expect(hit?.depth ?? 0, `${name}: place ${i} in a wall`).toBe(0);
    }
    return places;
  };
  it('has a free place for four on every street of cops and robbers, the robber in front', () => {
    const streets = new Set(Array.from({ length: 400 }, (_, i) => pickStreet(() => i / 400)));
    expect(streets.size).toBeGreaterThan(20);
    for (const place of streets) {
      const { state } = new Match(1, 'cops', [0, 1, 2, 3], () => place),
        [robber, ...cops] = free(state, NETWORK.edges[place].name);
      for (const c of cops) {
        const ahead = (robber.x - c.x) * Math.sin(c.yaw) + (robber.z - c.z) * Math.cos(c.yaw);
        expect(ahead).toBeGreaterThan(12);
      }
    }
  });
  it('has a free place for four on every race course', () => {
    for (const { id } of COURSES) free(new Match(1, 'race', [0, 1, 2, 3], () => 0, id).state, id);
  });
});

it('does not give away a place because a game has brought the car there', () => {
  const [place] = PLACES,
    physics = { x: place.x, y: place.y ?? 0, z: place.z },
    found: string[] = [],
    nothing = () => {},
    explorer = new Explorer(
      {
        save: { money: 0 },
        progress: { found },
        sound: { fanfare: nothing },
        hud: { toast: nothing },
        store: nothing,
      } as never,
      { physics, aloft: false } as never,
      {} as never,
    );
  explorer.brought();
  explorer.update();
  expect(found).toEqual([]);
  physics.x += place.reach * 1.5;
  explorer.update();
  physics.x = place.x;
  explorer.update();
  expect(found).toContain(place.id);
});

describe('two players who bump into each other', () => {
  const at = (x: number, vx: number, mass = 1): Bumper => ({ x, y: 0, z: 0, vx, vz: 0, r: 1.1, mass });
  it('come to the same end on both computers', () => {
    const [a, b] = [at(0, 12, 1), at(2, -3, 2.5)],
      one = playersTouch(a, b)!,
      two = playersTouch(b, a)!;
    expect(one.speed).toBeCloseTo(two.speed);
    expect(one.mine.vx).toBeCloseTo(two.theirs.vx);
    expect(one.theirs.vx).toBeCloseTo(two.mine.vx);
    // The light one is thrown back further, and together they are as fast as before.
    expect(Math.abs(one.mine.vx)).toBeGreaterThan(Math.abs(two.mine.vx));
    expect(one.mine.vx * 1 + one.theirs.vx * 2.5).toBeCloseTo(0);
  });
  it('part again: afterwards they do not drive into each other any more', () => {
    const [a, b] = [at(0, 12), at(2, 0)],
      { mine, theirs } = playersTouch(a, b)!;
    expect(a.vx + mine.vx).toBeLessThan(b.vx + theirs.vx);
  });
  it('touch where one sees them touch: nose to tail, and side by side', () => {
    const spec = CAR_SPECS.find((c) => c.id === 'rocket')!,
      put = (x: number, z: number) => bumperOf(spec, { x, y: 0, z, vx: 0, vz: 0, yaw: 0 });
    expect(playersTouch(put(0, spec.length - 0.1), put(0, 0))).toBeDefined();
    expect(playersTouch(put(0, spec.length + 0.1), put(0, 0))).toBeUndefined();
    expect(playersTouch(put(spec.width, 0), put(0, 0))).toBeDefined();
    expect(playersTouch(put(spec.width * 1.3, 0), put(0, 0))).toBeUndefined();
  });
  it('come apart also from exactly the same place, to opposite sides and without a crash', () => {
    const spec = CAR_SPECS[0],
      a = { x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0.7 },
      b = { ...a };
    const gap = () => Math.hypot(a.x - b.x, a.z - b.z);
    for (let i = 0; i < 40; i++) {
      const [one, two] = [
        playersTouch(bumperOf(spec, a), bumperOf(spec, b), true),
        playersTouch(bumperOf(spec, b), bumperOf(spec, a), false),
      ];
      if (!one || !two) break;
      expect(Math.abs(one.speed) + Math.abs(two.speed)).toBe(0);
      const before = gap();
      for (const [car, hit] of [
        [a, one],
        [b, two],
      ] as const) {
        car.x += hit.nx * hit.depth * 0.55;
        car.z += hit.nz * hit.depth * 0.55;
      }
      expect(gap()).toBeGreaterThan(before);
    }
    expect(playersTouch(bumperOf(spec, a), bumperOf(spec, b))).toBeUndefined();
    // Whoever has driven into it goes back to where they came from.
    const hit = playersTouch(at(0, 10), at(0, 0), true)!;
    expect(hit).toMatchObject({ nx: -1, speed: 10 });
    expect(playersTouch(at(0, 0), at(0, 10), false)).toMatchObject({ nx: 1, speed: 10 });
  });
  it('do not touch from a bridge, from far away, or when they part already', () => {
    expect(playersTouch(at(0, 0), { ...at(1, 0), y: 6 })).toBeUndefined();
    expect(playersTouch(at(0, 0), at(3, 0))).toBeUndefined();
    expect(playersTouch(at(0, -5), at(2, 5))!.mine).toEqual({ vx: -0, vz: 0 });
  });
});

/** What another computer says about a car. */
const news = (more: Partial<CarState> = {}): CarState => ({
  kind: 'car',
  t: 1,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  turn: 0,
  steer: 0,
  braking: false,
  car: 'bean',
  paint: 0xf2553d,
  damage: 0,
  ride: '',
  train: [],
  paused: false,
  honks: 0,
  horn: 'beep',
  swims: 0,
  gates: 0,
  ahead: 0,
  ...more,
});
const game = { stage: { scene: new Group() }, save: { car: 'bean', horn: 'beep' } } as never;

describe('everybody in the room', () => {
  /** This computer has number 1. */
  const clock = { now: 0, resting: false };
  const room = (...states: [number, Partial<CarState>][]) => {
    Object.assign(clock, { now: 0, resting: false });
    const players = new Players(game, { paint: 0xf2553d } as never, clock);
    players.me = 1;
    for (const [id, state] of states) {
      players.add(id);
      players.get(id)!.receive(news(state), 0);
    }
    return players;
  };
  it('is led by the lowest number that has no menu open', () => {
    const players = room([0, {}], [2, {}]);
    expect(players.leader).toBe(0);
    players.get(0)!.receive(news({ t: 2, paused: true }), 1);
    expect(players.leader).toBe(1);
    clock.resting = true;
    expect(players.leader).toBe(2);
    players.get(2)!.receive(news({ t: 2, paused: true }), 1);
    expect(players.leader).toBeUndefined();
  });
  it('does not wait for somebody who has not said yet where they are', () => {
    const players = room();
    players.add(0);
    expect(players.leader).toBe(1);
    expect(players.here).toEqual([]);
    expect(players.count).toBe(1);
    expect(players.coming).toBe(true);
    players.get(0)!.receive(news(), 0);
    expect(players.coming).toBe(false);
  });
  it('takes the lead from a computer that is stuck and says nothing any more', () => {
    const players = room([0, { ride: 'train' }], [2, {}]);
    clock.now = 0.9;
    expect(players.leader).toBe(0);
    // Its last word was "I drive", and it cannot take that back.
    clock.now = 1.1;
    expect(players.get(0)!.paused).toBe(true);
    expect(players.get(0)!.contender(0, clock.now).paused).toBe(true);
    expect(players.leader).toBe(1);
    players.get(0)!.receive(news({ t: 9 }), clock.now);
    expect(players.leader).toBe(0);
  });
  it('has one driver for the train: whoever has no menu open, then the lowest number', () => {
    expect(room([0, {}]).trainDriver).toBeUndefined();
    expect(room([2, { ride: 'train' }], [0, { ride: 'train' }]).trainDriver?.id).toBe(0);
    expect(room([2, { ride: 'train' }], [0, { ride: 'train', paused: true }]).trainDriver?.id).toBe(2);
  });
  it('has different names for the same car, the same on every computer', () => {
    const players = room([0, {}], [2, {}]);
    expect([0, 1, 2].map((id) => players.nameOf(id))).toEqual(['Red Bean', 'Red Bean 2', 'Red Bean 3']);
    players.remove(0);
    expect(players.nameOf(1)).toBe('Red Bean');
    // The one who has left can still have won.
    expect(players.nameOf(0)).toBe('Red Bean');
    players.clear();
    expect(players.nameOf(0)).toBe('Somebody');
  });
});

describe('bumps between players', () => {
  const setup = (paused = false) => {
    const hits: { depth: number; speed: number; vx: number }[] = [],
      player = {
        ride: undefined as unknown,
        spec: CAR_SPECS[0],
        physics: { x: 0, y: 0, z: 0, vx: 0, vz: 10, yaw: 0 },
        hitPlayer: (hit: { depth: number; speed: number; vx: number }) => hits.push(hit),
      },
      players = new Players(game, player as never, { now: 0, resting: false });
    players.me = 1;
    players.add(2);
    const other = players.get(2)!;
    other.receive(news({ z: 3, paused }), 0);
    Object.assign(other, { z: 3 });
    return { hits, player, players, bumps: new Bumps(player as never) };
  };
  it('are told once, although two cars touch for many pictures', () => {
    const { hits, players, bumps } = setup(),
      told = [0, 0.02, 0.04].flatMap((t) => bumps.update(t, 1, players.driving));
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ kind: 'hit', to: 2, speed: 10 });
    expect(readMessage(told[0])).toEqual(told[0]);
    // They are still pushed apart in each of them.
    expect(hits.map((h) => h.speed)).toEqual([10, 0, 0]);
    expect(hits.every((h) => h.depth > 0)).toBe(true);
  });
  it('do not count twice when both computers have noticed the same one', () => {
    const { hits, players, bumps } = setup(),
      [hit] = bumps.update(1, 1, players.driving);
    bumps.receive(2, { ...hit, to: 1 }, 1.1);
    expect(hits).toHaveLength(1);
    bumps.receive(2, { ...hit, to: 1 }, 2);
    expect(hits).toHaveLength(2);
    // The other way round
    const later = setup();
    later.bumps.receive(2, { ...hit, to: 1 }, 1);
    expect(later.bumps.update(1.1, 1, later.players.driving)).toEqual([]);
  });
  it('push out of a car whose driver has a break all the way, because it does not move', () => {
    const [moving, resting] = [setup(), setup(true)];
    for (const s of [moving, resting]) s.bumps.update(0, 1, s.players.driving);
    expect(moving.hits[0].depth / resting.hits[0].depth).toBeCloseTo(0.55);
  });
  it('are looked at one after the other: the first one can push the car out of the way of the second', () => {
    const physics = { x: 0, y: 0, z: 0, vx: 0, vz: 10, yaw: 0 },
      player = {
        spec: CAR_SPECS[0],
        physics,
        hitPlayer({ nx, nz, depth, vx, vz }: Record<'nx' | 'nz' | 'depth' | 'vx' | 'vz', number>) {
          physics.x += nx * depth;
          physics.z += nz * depth;
          physics.vx += vx;
          physics.vz += vz;
        },
      },
      players = new Players(game, player as never, { now: 0, resting: false });
    for (const [id, x, z] of [
      [2, -0.3, 2.7],
      [3, 1.88, 2.39],
    ]) {
      players.add(id);
      players.get(id)!.receive(news({ x, z }), 0);
      Object.assign(players.get(id)!, { x, z });
    }
    expect(new Bumps(player as never).update(0, 1, players.driving)).toHaveLength(1);
    expect(physics.vx).toBeGreaterThan(0);
  });
  it('do not reach somebody in the train or the plane', () => {
    const { hits, player, players, bumps } = setup();
    player.ride = { name: 'train' };
    expect(bumps.update(0, 1, players.driving)).toEqual([]);
    bumps.receive(2, { kind: 'hit', to: 1, vx: 1, vz: 0, nx: 1, nz: 0, speed: 5 }, 0);
    expect(hits).toEqual([]);
  });
});

describe('what others hear of the own car', () => {
  const physics = { x: 1, y: 2, z: 3, vx: 4, vy: 5, vz: 6, yaw: 1, pitch: 0, roll: 0, yawRate: 1, steer: 0 },
    progress = { gates: 2, ahead: 50 },
    say = (ride: string, resting: boolean) => {
      const player = {
          physics: { ...physics, airborne: true },
          ride: ride ? { name: ride } : undefined,
          paint: 1,
          damage: 0,
        },
        own = new OwnCar(game, player as never);
      own.honks = 3;
      return own.state(9, { resting, braking: false }, [100, 20, 1], progress);
    };
  it('passes at the door of the other computer', () => {
    for (const ride of ['', 'train', 'plane'])
      for (const resting of [true, false]) {
        const state = say(ride, resting);
        expect(readMessage(JSON.parse(JSON.stringify(state)))).toEqual(state);
      }
  });
  it('stands still with an open menu, also in the train', () => {
    expect(say('', true)).toMatchObject({ x: 1, vx: 0, vy: 0, vz: 0, turn: 0, paused: true, honks: 3, gates: 2 });
    expect(say('train', true).train).toEqual([100, 0, 0]);
    expect(say('train', false)).toMatchObject({ ride: 'train', train: [100, 20, 1], turn: 0 });
    expect(say('', false)).toMatchObject({ vx: 4, vy: 5, vz: 6, turn: 1, ride: '', train: [] });
  });
});

it('gives every car a name that nobody has to type', () => {
  expect(nameOf('bean', 0xf2553d)).toBe('Red Bean');
  expect(nameOf('rocket', 0xf2553d)).toBe('Red Rocket');
  expect(nameOf('rocket', 0x2f8fd0)).toBe('Blue Rocket');
  expect(nameOf('no such car', 0x123456)).toBe('Bean');
  expect(['Bean', 'Bus', 'Bean', 'Bean'].map((_, i, all) => nameAmong(all, i))).toEqual([
    'Bean',
    'Bus',
    'Bean 2',
    'Bean 3',
  ]);
  for (const { id, defaultPaint } of CAR_SPECS) expect(nameOf(id, defaultPaint).length).toBeLessThan(28);
});

describe('what all of them share', () => {
  /** A world without cars: only the clock and the train. */
  const shared = (train = { elsewhere: true, aboard: false }) => {
    const moved: number[] = [],
      none = { follow() {}, pack: () => [], grow() {}, cars: [], everyCar: [] },
      world = new SharedWorld({
        traffic: none,
        countryTraffic: none,
        train: {
          ...train,
          setElsewhere() {},
          train: { pose: { s: 0, speed: 0, throttle: 0, follow: (s: number) => moved.push(s) } },
        },
      } as never);
    return { world, moved };
  };
  const world1 = { kind: 'world', t: 1, passes: true, choice: 1, city: [], country: [], train: [500, 10, 1] } as const;
  const receive = (world: SharedWorld, more: object) => world.receive(1, { ...world1, hour: 9, ...more } as never);

  it('shows the time of day that the referee has chosen, although older news still comes from the leader', () => {
    const { world: referee } = shared(),
      { world: leader } = shared();
    referee.begin(9, true);
    referee.choose(9, true);
    leader.begin(15, true);
    leader.chosen(referee.sky);
    expect(leader.hour).toBe(9);
    referee.leads = false;
    referee.choose(23, false);
    receive(referee, { hour: 9.01 });
    expect(referee.sky).toMatchObject({ hour: 23, passes: false });
    leader.chosen(referee.sky);
    expect(leader.news(1, 5)).toMatchObject({ hour: 23, passes: false });
    // From then on the clock of the leader counts again.
    receive(referee, { t: 2, hour: 22.5, choice: referee.sky.choice });
    expect(referee.hour).toBe(22.5);
  });
  it('moves the train that nobody drives, but not under the hands of its driver', () => {
    for (const aboard of [false, true]) {
      const { world, moved } = shared({ elsewhere: true, aboard });
      world.leads = false;
      receive(world, {});
      expect(moved).toEqual(aboard ? [] : [500]);
    }
  });
});

describe('traffic that somebody else hits', () => {
  const crash = () => {
    const traffic = new Traffic(3),
      world = new SharedWorld({ traffic, countryTraffic: new CountryTraffic(2) } as never),
      [, car] = traffic.cars;
    return {
      world,
      car,
      hit: () => car.touch({ x: car.x, y: car.y, z: car.z - 1, vx: 0, vz: 15, r: 1.2 })!.push(0, 8),
    };
  };
  it('is told to the computer that drives it, and slides there as well', () => {
    const { world, hit } = crash();
    world.setLead(false);
    hit();
    const [push, ...more] = world.pushes(0);
    expect(more).toEqual([]);
    expect(push).toMatchObject({ kind: 'push', to: 0, what: 'city', number: 1 });
    expect(world.pushes(0)).toEqual([]);
    const leader = crash();
    leader.world.pushed(push);
    expect(leader.car.dizzy).toBeGreaterThan(0);
  });
  it("is nobody else's business when this computer drives it, or when it was before the room", () => {
    const { world, hit } = crash();
    hit();
    expect(world.pushes(0)).toEqual([]);
    hit();
    world.begin(9, true);
    world.setLead(false);
    expect(world.pushes(0)).toEqual([]);
  });
  it('does not mind a number that no car has', () => {
    const { world } = crash();
    expect(() => world.pushed({ kind: 'push', to: 0, what: 'country', number: 900, slide: [] })).not.toThrow();
  });
});

describe('traffic that another computer drives', () => {
  const nobody = { x: 0, y: 0, z: 5000, vx: 0, vz: 0, r: 1 };
  it('is the same in the city, although chance is not', () => {
    const [here, there] = [new Traffic(16), new Traffic(16)];
    // They have gone different ways for a while.
    for (let i = 0; i < 900; i++) there.update(1 / 60, i / 60, nobody);
    let worst = 0;
    for (let i = 0; i < 1800; i++) {
      here.update(1 / 60, i / 60, nobody);
      there.update(1 / 60, i / 60, nobody, [], { others: [], around: [], leads: false });
      if (i % 6 === 0) there.follow(JSON.parse(JSON.stringify(here.pack())));
      if (i > 60)
        here.cars.forEach((c, n) => {
          worst = Math.max(worst, Math.hypot(c.x - there.cars[n].x, c.z - there.cars[n].z));
        });
    }
    expect(worst).toBeLessThan(1.5);
  });
  it('does not believe a car in the middle of nowhere', () => {
    const t = new Traffic(2),
      before = JSON.stringify(t.pack());
    t.follow([[], [1, 2, 3], Array(15).fill(99), Array(15).fill(0.5)]);
    expect(JSON.stringify(t.pack())).toBe(before);
    const c = new CountryTraffic(2);
    c.follow([Array(12).fill(1e6), [1]]);
    expect(c.cars).toHaveLength(0);
  });
  it('appears around everybody on the island, and stays as long as one of them is near', () => {
    const [road] = land.roads.roads.filter((r) => r.name === 'Cabbage Road'),
      far = land.roads.roads
        .filter((r) => r.kind === 'road')
        .map((r) => ({ r, d: Math.hypot(r.points[0].x - road.points[0].x, r.points[0].z - road.points[0].z) }))
        .sort((a, b) => b.d - a.d)[0].r,
      on = (name: string) => ({ ...onWay(name, 0.5), vx: 0, vz: 0, r: 1 }),
      [me, friend] = [on(road.name), on(far.name)],
      t = new CountryTraffic(24);
    const near = (p: { x: number; z: number }) => t.cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 420),
      moments = { me: 0, friend: 0 };
    for (let i = 0; i < 100 * 20; i++) {
      t.update(1 / 20, i / 20, me, [], 0, [], { others: [], around: [friend], leads: true });
      if (i < 40 * 20) continue;
      if (near(me)) moments.me++;
      if (near(friend)) moments.friend++;
    }
    // Where a car appears is chance, so not every moment counts, but most of a minute does.
    expect(moments.me).toBeGreaterThan(60 * 20 * 0.6);
    expect(moments.friend).toBeGreaterThan(60 * 20 * 0.6);
    // One computer that follows has them all, and brings none of its own.
    const other = new CountryTraffic(1);
    other.follow(JSON.parse(JSON.stringify(t.pack())));
    expect(other.cars).toHaveLength(t.cars.length);
    for (let i = 0; i < 40; i++)
      other.update(1 / 20, i / 20, nobody, [], 0, [], { others: [], around: [], leads: false });
    expect(other.cars.length).toBeLessThanOrEqual(t.cars.length);
    expect(other.cars.length).toBeGreaterThan(0);
  });
});
