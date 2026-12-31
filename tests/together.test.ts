import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Explorer } from '../src/game/explorer';
import { type Bumper, bumperOf, playersTouch } from '../src/game/together/contact';
import { pickStreet, startPlace } from '../src/game/together/matchPlay';
import { nameAmong, nameOf } from '../src/game/together/otherCar';
import { SharedWorld } from '../src/game/together/sharedWorld';
import type { MatchState } from '../src/link/messages';
import { COURSES } from '../src/rules/jobs';
import {
  AWAY_COINS,
  BEATEN_COINS,
  CAUGHT_COINS,
  type Contender,
  FINISHED,
  GET_AWAY,
  LAST_CHANCE,
  Match,
  placeText,
  prize,
  READY,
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
  it('do not touch from a bridge, from far away, or when they part already', () => {
    expect(playersTouch(at(0, 0), { ...at(1, 0), y: 6 })).toBeUndefined();
    expect(playersTouch(at(0, 0), at(3, 0))).toBeUndefined();
    expect(playersTouch(at(0, -5), at(2, 5))!.mine).toEqual({ vx: -0, vz: 0 });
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
      none = { follow() {}, pack: () => [], grow() {} },
      world = new SharedWorld({
        traffic: none,
        countryTraffic: none,
        train: { ...train, train: { pose: { s: 0, speed: 0, throttle: 0, follow: (s: number) => moved.push(s) } } },
      } as never);
    return { world, moved };
  };
  const news = { kind: 'world', t: 1, passes: true, choice: 1, city: [], country: [], train: [500, 10, 1] } as const;
  const receive = (world: SharedWorld, more: object) => world.receive(1, { ...news, hour: 9, ...more } as never);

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
