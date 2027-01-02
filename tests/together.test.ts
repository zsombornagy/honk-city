import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Explorer } from '../src/game/explorer';
import { Bumps } from '../src/game/together/bumps';
import { type Bumper, bumperOf, playersTouch } from '../src/game/together/contact';
import { startPlace } from '../src/game/together/games';
import { MatchPlay } from '../src/game/together/matchPlay';
import { nameAmong, nameOf } from '../src/game/together/otherCar';
import { OwnCar } from '../src/game/together/ownCar';
import { Players } from '../src/game/together/players';
import { SharedWorld } from '../src/game/together/sharedWorld';
import { pickStreet } from '../src/game/together/startPlaces';
import { type CarState, type MatchState, readMessage } from '../src/link/messages';
import { Freight } from '../src/rules/freight';
import { GAME_KINDS, GAMES, readChoices } from '../src/rules/games';
import {
  AWAY_COINS,
  CAUGHT_COINS,
  type CopsRules,
  GET_AWAY,
  packRules,
  readRules,
  USUAL,
} from '../src/rules/games/cops';
import { BEATEN_COINS, type Contender, READY, SHOWN } from '../src/rules/games/game';
import { placeOf, placeText } from '../src/rules/games/places';
import { FINISHED, LAST_CHANCE, racers, standings } from '../src/rules/games/race';
import { COURSES } from '../src/rules/jobs';
import { Referee } from '../src/rules/referee';
import { ASKED, Match, prize } from '../src/rules/together';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { TrainPhysics } from '../src/vehicles/trainPhysics';
import { makeColliders } from '../src/world/colliders';
import { CountryTraffic } from '../src/world/countryTraffic';
import { addIslandColliders } from '../src/world/island';
import { land, makeLayout, NETWORK, onWay, PLACES, RAILWAY } from '../src/world/plan';
import { Traffic } from '../src/world/traffic';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    body = new Group();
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
  car: 'bean',
  paint: 0xf2553d,
  body: bumperOf({ length, width: 2, mass: 1 }, { x, y, z, vx: 0, vz: 0, yaw: Math.PI / 2 }),
  speed: 15,
  paused: false,
  swims: 0,
  gates: 0,
  ahead: 100,
  points: 0,
  damage: 0,
  grabbed: 0,
  stopped: false,
  hits: 0,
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
  it('goes by the rules that were chosen', () => {
    const heldFor = (rules: Partial<CopsRules>, grabbed = 0, x = 5) => {
      const all = [somebody(0, { x: 0, grabbed }), somebody(1, { x })],
        match = new Match(1, 'cops', [0, 1], () => 7, '', [], { rules: packRules({ ...USUAL, ...rules }) });
      play(match, () => all, running);
      return play(match, () => all, over, 60);
    };
    const usual = heldFor({});
    expect(heldFor({ grip: 1.7 })).toBeGreaterThan(usual * 1.5);
    expect(heldFor({ grip: 0.6 })).toBeLessThan(usual * 0.7);
    // Police cars of the computer count like people, but no more of them than there are.
    expect(heldFor({ helpers: 2 }, 2, 900)).toBeLessThan(usual);
    expect(heldFor({ helpers: 1 }, 3, 900)).toBeCloseTo(usual, 0);
    expect(heldFor({ helpers: 0 }, 3, 900)).toBeGreaterThan(50);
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
  it('counts somebody who finishes and leaves before the referee has looked', () => {
    let here = [0, 1, 2];
    const gates = new Map(here.map((id) => [id, 1])),
      all = () => here.map((id) => somebody(id, { gates: gates.get(id) })),
      leave = (match: Match, id: number, passed: number) => {
        here = here.filter((o) => o !== id);
        match.left(id, passed, 0);
      };
    const match = begin(all),
      { state } = match;
    leave(match, 1, FINISHED);
    // In the same moment
    gates.set(0, FINISHED);
    match.update(0.1, all());
    expect(state.list).toEqual([
      [1, state.clock],
      [0, state.clock],
    ]);
    expect([1, 0].map((id) => placeOf(state, id))).toEqual([1, 1]);
    gates.set(2, FINISHED);
    match.update(5, all());
    expect(state.phase).toBe('over');
    expect([0, 2].map((id) => prize(state, id))).toEqual([2 * BEATEN_COINS, 0]);

    // One gate is missing, or the race has not begun: no finish.
    here = [0, 1, 2];
    gates.set(0, 1).set(2, 1);
    const early = begin(all);
    leave(early, 1, 7);
    early.update(0.1, all());
    expect(racers(early.state)).toEqual([0, 2]);
    here = [0, 1, 2];
    const before = new Match(1, 'race', here, () => 0, 'block');
    leave(before, 1, FINISHED);
    play(before, all, running);
    before.update(0.1, all());
    expect(before.state.list).toEqual([]);
  });
  it('has a result also when only one is left in the same moment', () => {
    // The second one is through and leaves: that was the last one, and the first one gets the coins.
    let all = [somebody(0, { gates: FINISHED }), somebody(1)];
    const last = begin(() => all.map((c) => ({ ...c, gates: 0 })));
    last.update(0.1, all);
    all = [all[0]];
    last.left(1, FINISHED, 0);
    last.update(0.1, all);
    expect(last.state).toMatchObject({ phase: 'over', players: [0] });
    expect(last.state.list.map(([who]) => who)).toEqual([0, 1]);
    expect(prize(last.state, 0)).toBe(BEATEN_COINS);
    // The winner leaves, and the other one is still on the way: nobody drives on alone, but one sees who has won.
    all = [somebody(0), somebody(1)];
    const won = begin(() => all);
    won.left(1, FINISHED, 0);
    won.update(0.1, [all[0]]);
    expect(won.state.phase).toBe('over');
    expect(placeOf(won.state, 1)).toBe(1);
    expect(prize(won.state, 0)).toBe(0);
    // Without any finish there is nothing to show.
    const none = begin(() => all);
    none.left(1, 3, 0);
    none.update(0.1, [all[0]]);
    expect(none.ended).toBe(true);
  });
  it('never takes coins away, whatever a list says', () => {
    const { state } = begin(() => [somebody(0), somebody(2)]);
    const list = [
      [0, 1],
      [0, 2],
      [2, 3],
    ];
    expect(prize({ ...state, phase: 'over', list }, 2)).toBe(0);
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
  const two = [somebody(0), somebody(1)],
    says = (wish: 'yes' | 'no', about = 1) =>
      ({ kind: 'wish', wish, course: '', rules: [], without: [], about }) as const,
    /** A game that everybody wants to play. */
    begun = (referee: Referee, now = 0) => {
      referee.grant({ kind: 'wish', wish: 'cops', course: '', rules: [], without: [], about: 0 }, 0, now);
      referee.update(0.001, now, two);
      referee.grant(says('yes'), 1, now);
    };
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
      wish = (wish: 'cops' | 'race', course = '') =>
        ({ kind: 'wish', wish, course, rules: [], without: [], about: 0 }) as const;
    referee.grant(wish('cops'), 0, 0);
    expect(referee.update(0.1, 0, [somebody(0)])).toBeUndefined();
    referee.grant(wish('race', 'to the moon'), 0, 0);
    expect(watch(referee, 1)).toEqual([]);
    referee.grant(wish('race', COURSES[0].id), 0, 0);
    // One at a time
    referee.grant(wish('cops'), 0, 0);
    expect(watch(referee, 1)[0]).toMatchObject({ id: 1, game: 'race' });
  });
  it('waits for somebody who is just coming in, but not for ever', () => {
    const cops = { kind: 'wish', wish: 'cops', course: '', rules: [], without: [], about: 0 } as const,
      three = [...two, somebody(2)];
    // The wish of number 2 was faster than its car.
    const referee = new Referee(() => 0);
    referee.grant(cops, 0, 0);
    expect(referee.update(0.1, 0.1, two, true)).toBeUndefined();
    expect(referee.update(0.1, 0.2, three)?.players).toEqual([0, 1, 2]);
    // Also with two in the room
    const small = new Referee(() => 0);
    small.grant(cops, 0, 0);
    expect(small.update(0.1, 0.1, [somebody(0)], true)).toBeUndefined();
    expect(small.update(0.1, 0.2, two)?.players).toEqual([0, 1]);
    // A computer that never says where it is
    const patient = new Referee(() => 0);
    patient.grant(cops, 0, 0);
    expect(patient.update(0.1, 2.9, two, true)).toBeUndefined();
    expect(patient.update(0.1, 3.1, two, true)?.players).toEqual([0, 1]);
    // Stop also takes back a wish
    const stopped = new Referee(() => 0);
    stopped.grant(cops, 0, 0);
    stopped.grant({ ...cops, wish: 'stop' }, 0, 0.1);
    expect(stopped.update(0.1, 0.2, two)).toBeUndefined();
  });
  it('takes the next wish when the first one has left', () => {
    const referee = new Referee(() => 0),
      race = { kind: 'wish', wish: 'race', course: COURSES[0].id, rules: [], without: [], about: 0 } as const;
    referee.grant({ ...race, wish: 'cops', course: '' }, 2, 0);
    referee.grant(race, 1, 0.5);
    // Nobody can wish away the wish of somebody else, and changing one's mind does not count.
    referee.grant({ ...race, wish: 'cops', course: '' }, 1, 0.6);
    referee.left(2, 0, 0);
    expect(referee.update(0.1, 0.7, two, true)).toBeUndefined();
    expect(referee.update(0.1, 0.8, two)).toMatchObject({ game: 'race', players: [0, 1] });
  });
  it('forgets the wish of somebody who leaves, and does not start without the one who wished', () => {
    const cops = { kind: 'wish', wish: 'cops', course: '', rules: [], without: [], about: 0 } as const;
    const left = new Referee(() => 0);
    left.grant(cops, 2, 0);
    expect(left.update(0.1, 0.1, two, true)).toBeUndefined();
    left.left(2, 0, 0);
    // At once it is the turn of somebody else, and only their own leaving would take that back.
    left.grant({ ...cops, wish: 'race', course: COURSES[0].id }, 1, 0.2);
    left.left(3, 0, 0);
    expect(left.update(0.1, 0.4, two)).toMatchObject({ game: 'race', players: [0, 1] });
    // Still not here after all the patience
    const never = new Referee(() => 0);
    never.grant(cops, 2, 0);
    expect(never.update(0.1, 9, two, true)).toBeUndefined();
    expect(never.update(0.1, 9.1, [...two, somebody(2)])).toBeUndefined();
  });
  it('gives each wish its own patience', () => {
    const referee = new Referee(() => 0),
      race = { kind: 'wish', wish: 'race', course: COURSES[0].id, rules: [], without: [], about: 0 } as const;
    // Number 3 has wished and is gone, without ever saying where it was. Number 1 comes in only now.
    referee.grant(race, 3, 0);
    referee.left(3, 0, 0);
    referee.grant(race, 1, 2.8);
    expect(referee.update(0.1, 3, [somebody(0)], true)).toBeUndefined();
    expect(referee.update(0.1, 3.1, two)?.players).toEqual([0, 1]);
  });
  it('tells about five times a second how it stands', () => {
    const referee = new Referee(() => 0);
    begun(referee);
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
    begun(referee);
    expect(referee.update(0.1, 0.1, two)?.phase).toBe('ready');
    expect(referee.update(READY + 0.1, 0.15, two)?.phase).toBe('run');
    expect(referee.update(0.05, 0.2, two)).toBeUndefined();
  });
  it('says once that it is over, and the next match has another number', () => {
    const referee = new Referee(() => 0),
      cops = { kind: 'wish', wish: 'cops', course: '', rules: [], without: [], about: 0 } as const;
    referee.grant(cops, 0, 0);
    watch(referee, 1);
    referee.grant({ ...cops, wish: 'stop', about: 1 }, 0, 0);
    expect(watch(referee, 2, 1).map((m) => m.phase)).toEqual(['ended']);
    referee.grant(cops, 0, 0);
    expect(watch(referee, 1, 3)[0]).toMatchObject({ id: 2, phase: 'ask' });
  });
  it('asks everybody, and only those play who have said yes', () => {
    const four = [0, 1, 2, 3].map((id) => somebody(id)),
      referee = new Referee(() => 0);
    referee.grant({ kind: 'wish', wish: 'cops', course: '', rules: [], without: [], about: 0 }, 2, 0);
    expect(referee.update(0.1, 0, four)).toMatchObject({ phase: 'ask', asker: 2, yes: [2], players: [0, 1, 2, 3] });
    referee.grant(says('no'), 1, 1);
    referee.grant(says('yes'), 3, 1);
    // Whoever has said yes stays with it, and the asker is not asked.
    referee.grant(says('no'), 3, 1);
    referee.grant(says('no'), 2, 1);
    expect(referee.update(0.1, 1, four)).toMatchObject({ phase: 'ask', yes: [2, 3], players: [0, 2, 3] });
    referee.grant(says('yes'), 0, 2);
    expect(referee.update(0.1, 2, four)).toMatchObject({ phase: 'ready', robber: 0, players: [0, 2, 3] });
    // Too late
    referee.grant(says('yes'), 1, 3);
    expect(referee.update(0.1, 3, four)?.players).toEqual([0, 2, 3]);
  });
  it('counts an answer only for the game that was asked about', () => {
    const referee = new Referee(() => 0),
      race = { kind: 'wish', wish: 'race', course: COURSES[0].id, rules: [], without: [], about: 0 } as const;
    referee.grant(race, 0, 0);
    referee.update(0.1, 0, two);
    referee.grant({ ...race, wish: 'stop', about: 1 }, 0, 0.1);
    referee.update(0.1, 0.4, two);
    referee.grant({ ...race, wish: 'cops', course: '' }, 0, 0.5);
    expect(referee.update(0.1, 0.8, two)).toMatchObject({ id: 2, phase: 'ask' });
    // This yes was on its way when the race was called off.
    referee.grant(says('yes', 1), 1, 0.9);
    expect(referee.update(0.1, 1.1, two)).toMatchObject({ phase: 'ask', yes: [0] });
    referee.grant(says('yes', 2), 1, 1.2);
    expect(referee.update(0.1, 1.4, two)).toMatchObject({ phase: 'ready' });
  });
  it('does not wait for ever for an answer, and nobody plays alone', () => {
    const three = [0, 1, 2].map((id) => somebody(id)),
      ask = (answers: ['yes' | 'no', number][], who = three) => {
        const referee = new Referee(() => 0);
        referee.grant({ kind: 'wish', wish: 'race', course: COURSES[0].id, rules: [], without: [], about: 0 }, 0, 0);
        referee.update(0.1, 0, three);
        for (const [answer, from] of answers) referee.grant(says(answer), from, 0.1);
        referee.update(ASKED - 1, 1, who);
        return referee.update(1.1, 2, who);
      };
    expect(ask([['yes', 1]])).toMatchObject({ phase: 'ready', players: [0, 1] });
    expect(ask([])).toMatchObject({ phase: 'ended', result: 'nobody' });
    const no = new Referee(() => 0);
    no.grant({ kind: 'wish', wish: 'cops', course: '', rules: [], without: [], about: 0 }, 0, 0);
    no.update(0.1, 0, two);
    no.grant(says('no'), 1, 0.1);
    expect(no.update(0.1, 0.2, two)).toMatchObject({ phase: 'ended', result: 'nobody' });
    // Without the one who wanted it there is no game.
    const gone = new Referee(() => 0);
    gone.grant({ kind: 'wish', wish: 'cops', course: '', rules: [], without: [], about: 0 }, 0, 0);
    gone.update(0.1, 0, three);
    gone.grant(says('yes'), 1, 0.1);
    expect(gone.update(0.1, 0.5, three.slice(1))).toMatchObject({ phase: 'ended' });
  });
  it('plays by the rules of the asker, and by the usual ones when they make no sense', () => {
    const rulesOf = (rules: number[]) => {
      const referee = new Referee(() => 0);
      referee.grant({ kind: 'wish', wish: 'cops', course: '', rules, without: [], about: 0 }, 0, 0);
      referee.update(0.1, 0, two);
      referee.grant(says('yes'), 1, 0);
      return referee.update(0.1, 0.1, two)!;
    };
    expect(rulesOf([300, 20, 0.6, 2])).toMatchObject({ total: 300, rules: [300, 20, 0.6, 2] });
    // What fits: with one player and two cars of the computer as many police as three players
    expect(rulesOf([0, 3, 1, 2]).total).toBe(GET_AWAY[2]);
    for (const nonsense of [[], [7, -4, 0, 99], [Number.NaN, 1e9, 5, 0.5]])
      expect(readRules(rulesOf(nonsense).rules)).toEqual(USUAL);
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
        latest = 0,
        now = 0;
      const played = new Set<number>();
      for (let step = 0; step < 900; step++) {
        const what = chance(),
          ids = [...cars.keys()],
          some = ids[Math.floor(chance() * ids.length)],
          car = cars.get(some)!;
        if (what < 0.02 && cars.size < 4) cars.set(next, somebody(next++));
        else if (what < 0.03 && some) {
          referee.left(some, car.gates, 0);
          cars.delete(some);
        } else if (what < 0.06)
          referee.grant(
            {
              kind: 'wish',
              wish: chance() < 0.7 ? 'race' : 'cops',
              course: COURSES[0].id,
              rules: [60, 3, 0.6, 3],
              without: [],
              about: 0,
            },
            0,
            now,
          );
        else if (what < 0.063)
          referee.grant({ kind: 'wish', wish: 'stop', course: '', rules: [], without: [], about: 0 }, 0, now);
        else if (what < 0.1) car.paused = !car.paused;
        else if (what < 0.15) car.gates = FINISHED;
        else if (what < 0.5)
          referee.grant(
            { kind: 'wish', wish: chance() < 0.85 ? 'yes' : 'no', course: '', rules: [], without: [], about: latest },
            some,
            now,
          );
        else if (what < 0.52) car.grabbed = Math.floor(chance() * 4);
        now += 0.25;
        const state = referee.update(0.25, now, [...cars.values()]);
        latest = state?.id ?? latest;
        if (!state || state.phase === 'ask' || state.phase === 'ended') continue;
        // Nobody plays who has not said yes.
        for (const id of state.players) expect(state.yes).toContain(id);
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
  });
  it('come apart in two steps at most, however long they are and however they stand in each other', () => {
    for (const id of ['bus', 'limo', 'monster', 'bean'])
      for (const share of [0.55, 1])
        for (const yaw of [0, 0.7, Math.PI / 2, 2.5])
          for (const turned of [0, 0.02, 0.3, 1.2, Math.PI])
            for (const along of [0, 0.001, 0.4, 1, 2, 3])
              for (const side of [0, 0.01, 0.2, 0.8]) {
                const spec = CAR_SPECS.find((c) => c.id === id)!,
                  [sin, cos] = [Math.sin(yaw), Math.cos(yaw)],
                  a = { x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw },
                  b = { ...a, x: sin * along + cos * side, z: cos * along - sin * side, yaw: yaw + turned };
                let steps = 0;
                for (; steps < 9; steps++) {
                  const one = playersTouch(bumperOf(spec, a), bumperOf(spec, b), true),
                    two = playersTouch(bumperOf(spec, b), bumperOf(spec, a), false);
                  expect(!one).toBe(!two);
                  if (!one || !two) break;
                  // Both computers have the same picture of it.
                  expect([one.nx + two.nx, one.nz + two.nz, one.depth - two.depth]).toEqual([0, 0, 0]);
                  a.x += one.nx * one.depth * share;
                  a.z += one.nz * one.depth * share;
                  // With a menu open it does not move, and the other one goes all the way.
                  if (share === 1) continue;
                  b.x += two.nx * two.depth * share;
                  b.z += two.nz * two.depth * share;
                }
                expect(steps, `${id} ${share} ${yaw} ${turned} ${along} ${side}`).toBeLessThanOrEqual(2);
              }
  });
  it('go to opposite sides although each computer sees the other car a little elsewhere', () => {
    const spec = CAR_SPECS.find((c) => c.id === 'bus')!;
    for (const wrong of [-0.1, -0.03, 0, 0.03, 0.1])
      for (const yaw of [0, 1, 2]) {
        const put = (off: number) => ({
          x: Math.cos(yaw) * off,
          y: 0,
          z: -Math.sin(yaw) * off,
          vx: 0,
          vz: 0,
          yaw,
        });
        // Each knows where its own car is, and is wrong about the other one.
        const one = playersTouch(bumperOf(spec, put(0)), bumperOf(spec, put(wrong)), true)!,
          two = playersTouch(bumperOf(spec, put(0)), bumperOf(spec, put(wrong)), false)!;
        expect(one.nx * two.nx + one.nz * two.nz, `${wrong} ${yaw}`).toBeCloseTo(-1);
        expect(Math.abs(one.nx * Math.cos(yaw) - one.nz * Math.sin(yaw)), 'to the side').toBeCloseTo(1);
      }
  });
  it('crash at full speed, also when a slow computer sees them only when they are deep in each other', () => {
    const spec = CAR_SPECS.find((c) => c.id === 'rocket')!;
    for (const yaw of [0, 0.8, 2])
      for (const side of [0, 0.4])
        for (let gap = 0.1; gap < 2.5; gap += 0.2) {
          const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)],
            far = spec.length - gap,
            a = bumperOf(spec, { x: 0, y: 0, z: 0, vx: 35 * sin, vz: 35 * cos, yaw }),
            b = bumperOf(spec, {
              x: far * sin + side * cos,
              y: 0,
              z: far * cos - side * sin,
              vx: -35 * sin,
              vz: -35 * cos,
              yaw: yaw + Math.PI,
            }),
            one = playersTouch(a, b, true)!,
            two = playersTouch(b, a, false)!;
          expect(one.speed, `${yaw} ${side} ${gap}`).toBeGreaterThan(55);
          expect(two.speed).toBeCloseTo(one.speed);
          // Back the way it came, and far enough
          expect(one.nx * sin + one.nz * cos).toBeLessThan(-0.8);
          expect(one.depth).toBeLessThan(gap + 0.3);
          const after = { ...a, x: a.x + one.nx * one.depth, z: a.z + one.nz * one.depth, vx: 0, vz: 0 };
          expect(playersTouch(after, { ...b, vx: 0, vz: 0 })?.depth ?? 0).toBeLessThan(0.3);
        }
  });
  it('crash also when their middles have passed each other between two pictures', () => {
    const spec = CAR_SPECS.find((c) => c.id === 'rocket')!,
      put = (z: number, vz: number) => bumperOf(spec, { x: 0, y: 0, z, vx: 0, vz, yaw: vz > 0 ? 0 : Math.PI });
    for (const past of [0.2, 1, 1.8]) {
      const hit = playersTouch(put(past, 35), put(0, -35), true, { x: 0, z: -spec.length - 0.5 })!;
      expect(hit.speed, `${past}`).toBeCloseTo(70);
      expect(hit.nz).toBeCloseTo(-1);
      expect(hit.depth).toBeGreaterThan(spec.length + past - 0.5);
    }
  });
  it('are not pulled through each other when they part to the side, however fast', () => {
    for (const id of ['bean', 'rocket', 'bus'])
      for (const v of [9, 16]) {
        const spec = CAR_SPECS.find((c) => c.id === id)!,
          put = (x: number, vx: number) => bumperOf(spec, { x, y: 0, z: 0, vx, vz: 0, yaw: 0 }),
          // Already in each other at the last look
          hits = [undefined, { x: 0.1, z: 0 }, { x: -0.8 * spec.width, z: 0 }].map(
            (before) => playersTouch(put(0.35, v / 2), put(0, -v / 2), true, before)!,
          );
        for (const hit of hits) {
          expect(hit.nx, `${id} ${v}`).toBeCloseTo(1);
          expect(hit.speed).toBeLessThan(0);
        }
      }
  });
  it('go on parting when they part already, however fast and however deep they are in each other', () => {
    const put = (z: number, vz: number) => bumperOf(CAR_SPECS[0], { x: 0, y: 0, z, vx: 0, vz, yaw: 0 });
    for (const lower of [true, false]) {
      const hit = playersTouch(put(-2, -6), put(0, 3), lower)!;
      expect(hit.speed).toBeLessThanOrEqual(0);
      expect(hit.depth).toBeLessThan(3);
      expect(Math.hypot(hit.mine.vx, hit.mine.vz)).toBe(0);
    }
  });
  it('are thrown back along the road head-on, and to the side from the side', () => {
    const spec = CAR_SPECS.find((c) => c.id === 'bus')!,
      put = (x: number, z: number, yaw: number, vx = 0, vz = 0) => bumperOf(spec, { x, y: 0, z, vx, vz, yaw });
    expect(playersTouch(put(0, 0, 0, 0, 10), put(0, spec.length - 0.3, Math.PI, 0, -10))).toMatchObject({
      nz: -1,
      speed: 20,
    });
    // Into the flank, between its middle and its end
    const flank = playersTouch(put(-(spec.length / 2 + 1), 1.2, Math.PI / 2, 10), put(0, 0, 0))!;
    expect(flank.nx).toBeCloseTo(-1);
    expect(flank.speed).toBeCloseTo(10);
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
  parts: '',
  damage: 0,
  ride: '',
  plane: '',
  axes: [],
  hits: 0,
  washes: 0,
  train: [],
  paused: false,
  honks: 0,
  horn: 'beep',
  swims: 0,
  gates: 0,
  ahead: 0,
  points: 0,
  grabbed: 0,
  stopped: false,
  ...more,
});
const game = { stage: { scene: new Group() }, save: { car: 'bean', setups: {}, horn: 'beep' } } as never;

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
  it('does not hit anybody with the speed that a stuck computer had', () => {
    const players = room([0, { z: -8, vz: 20, turn: 1 }]),
      other = players.get(0)!;
    clock.now = 0.9;
    expect(other.body.vz).toBe(20);
    clock.now = 1.5;
    Object.assign(other, { z: -3 });
    expect([other.body.vz, other.outline.vz, other.speed, other.contender(0, clock.now).body.vz]).toEqual([0, 0, 0, 0]);
    expect(
      playersTouch(bumperOf(CAR_SPECS[0], { x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0 }), other.body, false),
    ).toMatchObject({
      speed: -0,
      mine: { vx: -0, vz: 0 },
    });
    // It is back.
    other.receive(news({ t: 2, vz: 12 }), clock.now);
    expect(other.body.vz).toBe(12);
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
    expect([1, 2].map((id) => players.nameOf(id))).toEqual(['Red Bean', 'Red Bean 2']);
    expect(players.nameOf(0)).toBe('Somebody');
  });
  it('keeps the names during a game: the winner who has left is not the one who is still there', () => {
    const players = room([0, {}], [2, {}]);
    players.roster = [0, 1, 2].map((id) => [id, 'bean', 0xf2553d]);
    players.remove(0);
    const names = ['Red Bean', 'Red Bean 2', 'Red Bean 3'];
    expect([0, 1, 2].map((id) => players.nameOf(id))).toEqual(names);
    // Somebody who comes only now has never seen the first one, and still says the same.
    const late = room([2, {}]);
    late.me = 3;
    late.add(1);
    late.get(1)!.receive(news(), 0);
    late.roster = players.roster;
    expect([0, 1, 2, 3].map((id) => late.nameOf(id))).toEqual([...names, 'Red Bean 4']);
    players.roster = [];
    expect([0, 1, 2].map((id) => players.nameOf(id))).toEqual(['Somebody', 'Red Bean', 'Red Bean 2']);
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
  it('are also noticed when a computer stutters and the cars pass each other between two looks', () => {
    const { player, players, bumps } = setup(),
      other = players.get(2)!,
      put = (at: number, mine: number, theirs: number) => {
        player.physics.z = mine;
        Object.assign(other, { z: theirs });
        return bumps.update(at, 1, players.driving);
      };
    player.physics.vz = 35;
    // The own car only moves a little in one long picture, and the other one all the way.
    expect(put(0, 0, 5.7)).toEqual([]);
    expect(put(0.2, 1.75, 0.5)).toMatchObject([{ kind: 'hit', to: 2, speed: 35, nz: 1 }]);
    // The same from behind, by a faster friend, in a very long picture
    const rammed = setup(),
      faster = rammed.players.get(2)!;
    rammed.player.physics.vz = 26;
    faster.receive(news({ t: 2, z: -4, vz: 35 }), 0);
    expect(faster.speed).toBe(35);
    Object.assign(faster, { z: -4 });
    rammed.bumps.update(0, 1, rammed.players.driving);
    rammed.player.physics.z = 1.3;
    Object.assign(faster, { z: 3 });
    expect(rammed.bumps.update(0.35, 1, rammed.players.driving)).toHaveLength(1);
    // A friend is put back on the road on another computer, a little behind the middle of the own car. From here it only looks like a jump.
    const friend = setup(),
      back2 = friend.players.get(2)!;
    friend.player.physics.vz = 20;
    Object.assign(back2, { z: 12 });
    friend.bumps.update(0, 1, friend.players.driving);
    friend.player.physics.z = 0.3;
    Object.assign(back2, { z: -0.6 });
    expect(friend.bumps.update(0.016, 1, friend.players.driving)).toEqual([]);
    // The own player was put back on the road, right beside a friend who drives past.
    const back = setup();
    back.player.physics.vz = 35;
    back.player.physics.z = -1;
    back.bumps.update(0, 1, back.players.driving);
    back.player.physics.z = 4.2;
    expect(back.bumps.update(0.42, 1, back.players.driving)).toEqual([]);
    // Somebody who was far away has jumped here on the map.
    const later = setup();
    later.player.physics.vz = 35;
    later.player.physics.z = -300;
    later.bumps.update(0, 1, later.players.driving);
    later.player.physics.z = 4.2;
    expect(later.bumps.update(0.1, 1, later.players.driving)).toEqual([]);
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
    progress = { gates: 2, ahead: 50, points: 0, grabbed: 0, stopped: false, hits: 4, washes: 2 },
    say = (ride: string, resting: boolean) => {
      const player = {
          physics: { ...physics, airborne: true },
          ride: ride ? { name: ride } : undefined,
          paint: 1,
          damage: 0,
          setup: {},
        },
        own = new OwnCar(game, player as never);
      own.honks = 3;
      return own.state(9, { resting, braking: false }, [100, 20, 1, 5], progress);
    };
  it('passes at the door of the other computer', () => {
    for (const ride of ['', 'train', 'plane'])
      for (const resting of [true, false]) {
        const state = say(ride, resting);
        expect(readMessage(JSON.parse(JSON.stringify(state)))).toEqual(state);
      }
  });
  it('never calls a car broken that still drives', () => {
    const own = (damage: number) =>
      new OwnCar(game, { physics, paint: 1, damage, setup: {} } as never).state(
        9,
        { resting: false, braking: false },
        [],
        progress,
      ).damage;
    expect(own(0.9998)).toBeLessThan(1);
    expect([own(0), own(1)]).toEqual([0, 1]);
  });
  it('stands still with an open menu, also in the train', () => {
    expect(say('', true)).toMatchObject({ x: 1, vx: 0, vy: 0, vz: 0, turn: 0, paused: true, honks: 3, gates: 2 });
    // The goods stay where they are.
    expect(say('train', true).train).toEqual([100, 0, 0, 5]);
    expect(say('train', false)).toMatchObject({ ride: 'train', train: [100, 20, 1, 5], turn: 0 });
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
          freight: new Freight(),
          train: { pose: { s: 0, speed: 0, throttle: 0, follow: (s: number) => moved.push(s) } },
        },
      } as never);
    return { world, moved };
  };
  const world1 = {
    kind: 'world',
    t: 1,
    passes: true,
    choice: 1,
    city: [],
    country: [],
    train: [500, 10, 1, 9],
  } as const;
  const receive = (world: SharedWorld, more: object) =>
    world.receive(1, { ...world1, hour: 9, day: 4, ...more } as never);

  it('shows the time of day that the referee has chosen, although older news still comes from the leader', () => {
    const { world: referee } = shared(),
      { world: leader } = shared();
    referee.begin(9, true, 4);
    referee.choose(9, true);
    leader.begin(15, true, 7);
    leader.chosen(referee.sky);
    // With the day comes the weather.
    expect([leader.hour, leader.day]).toEqual([9, 4]);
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
  it('counts the days, and tells everybody which one it is', () => {
    const { world: leader } = shared(),
      { world: other } = shared();
    leader.begin(23.9, true, 4);
    for (let i = 0; i < 100; i++) leader.update(0.1);
    expect([leader.day, leader.hour < 1]).toEqual([5, true]);
    other.begin(23.9, true, 4);
    other.leads = false;
    const news = readMessage(JSON.parse(JSON.stringify(leader.news(1, 9))));
    expect(news).toMatchObject({ kind: 'world', day: 5 });
    other.receive(1, news as never);
    expect(other.day).toBe(5);
  });
  it('stops the train where it is when the computer of its driver is stuck, until there is news', () => {
    const freight = new Freight();
    const pose = new TrainPhysics({ length: RAILWAY!.track.length, at: RAILWAY!.at }, 4),
      none = { follow() {}, pack: () => [], grow() {}, cars: [], everyCar: [] },
      world = new SharedWorld({
        traffic: none,
        countryTraffic: none,
        train: { elsewhere: true, aboard: false, setElsewhere() {}, train: { pose }, freight },
      } as never),
      train = [100, 20, 1, 6];
    world.setLead(true, { train, silent: false });
    pose.glide(0.5);
    const there = pose.s;
    expect(there).toBeGreaterThan(105);
    for (let i = 0; i < 10; i++) {
      world.setLead(true, { train, silent: true });
      pose.glide(0.1);
    }
    expect(pose).toMatchObject({ s: there, speed: 0, throttle: 0 });
    expect(freight.aboard).toEqual([1, 2]);
    world.setLead(true, { train: [112, 10, 1, 4], silent: false });
    expect(pose.speed).toBe(10);
    expect(freight.aboard).toEqual([2]);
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
    world.begin(9, true, 0);
    world.setLead(false);
    expect(world.pushes(0)).toEqual([]);
  });
  it('does not mind a number that no car has', () => {
    const { world } = crash();
    expect(() => world.pushed({ kind: 'push', to: 0, what: 'country', number: 900, slide: [], harm: 0 })).not.toThrow();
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
  it('comes through a message as it is, also a car that parks', () => {
    const traffic = new Traffic(16);
    let parked = 0;
    for (let i = 0; i < 200 * 30; i++) {
      traffic.update(1 / 30, i / 30, nobody);
      if (i % 30) continue;
      const city = traffic.pack(),
        m = { kind: 'world', t: 1, hour: 9, day: 3, passes: true, beat: 5, choice: 1, city, country: [], train: [] };
      expect(readMessage(JSON.parse(JSON.stringify(m)))).toMatchObject({ city: JSON.parse(JSON.stringify(city)) });
      parked += city.filter((row) => row[16] > 0).length;
    }
    expect(parked).toBeGreaterThan(20);
  });
  it('shows the others who parks, and whoever got out', () => {
    const [here, there] = [new Traffic(16), new Traffic(16)];
    let out = 0;
    for (let i = 0; i < 260 * 30; i++) {
      here.update(1 / 30, i / 30, nobody);
      there.update(1 / 30, i / 30, nobody, [], { others: [], around: [], leads: false });
      if (i % 3 === 0) there.follow(JSON.parse(JSON.stringify(here.pack())));
      here.errands.forEach((e, n) => {
        const o = there.errands[n];
        if (!e.out || !o.out) return;
        out++;
        const [a, b] = [e.at(e.metres()), o.at(o.metres())];
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.8);
      });
    }
    expect(out).toBeGreaterThan(300);
  });
  it('does not believe a car in the middle of nowhere', () => {
    const t = new Traffic(2),
      before = JSON.stringify(t.pack());
    t.follow([[], [1, 2, 3], Array(17).fill(99), Array(17).fill(0.5)]);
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

describe('a game with fewer than everybody', () => {
  const beat = (referee: Referee, now: number, ids: number[]) =>
      referee.update(
        0.1,
        now,
        ids.map((id) => somebody(id)),
      ),
    wish = (game: 'ball' | 'race' | 'tag', without: number[] = []) =>
      ({ kind: 'wish', wish: game, course: COURSES[0].id, rules: [], without, about: 0 }) as const;
  it('begins at once for one alone against the computer or the clock, and never where somebody else is needed', () => {
    for (const game of ['ball', 'race'] as const) {
      const referee = new Referee(() => 0);
      referee.grant(wish(game), 0, 0);
      expect(beat(referee, 0, [0]), game).toMatchObject({ game, phase: 'ready', players: [0] });
      for (let t = 0.1; t < READY + 1; t += 0.1) beat(referee, t, [0]);
      expect(beat(referee, 20, [0]), game).toMatchObject({ phase: 'run', players: [0] });
    }
    const referee = new Referee(() => 0);
    referee.grant(wish('tag'), 0, 0);
    expect(beat(referee, 0, [0])).toBeUndefined();
  });
  it('asks only those who should play, and the others drive around', () => {
    const referee = new Referee(() => 0);
    referee.grant(wish('ball', [1, 3]), 2, 0);
    expect(beat(referee, 0, [0, 1, 2, 3])).toMatchObject({ phase: 'ask', players: [0, 2], yes: [2] });
  });
  it('asks nobody when all others are left out, and then it is a game alone', () => {
    const referee = new Referee(() => 0);
    referee.grant(wish('tag', [1]), 0, 0);
    expect(beat(referee, 0, [0, 1])).toBeUndefined();
    referee.grant(wish('race', [1]), 0, 1);
    expect(beat(referee, 1, [0, 1])).toMatchObject({ phase: 'ready', players: [0] });
  });
  it('cannot leave out the one who asks', () => {
    const referee = new Referee(() => 0);
    referee.grant(wish('ball', [0]), 0, 0);
    expect(beat(referee, 0, [0, 1])).toMatchObject({ players: [0, 1] });
  });
  it('still ends when everybody else has gone: nobody asked to play alone', () => {
    const match = new Match(1, 'ball', [0, 1], () => 0);
    match.update(0.1, [somebody(0)]);
    expect(match.ended).toBe(true);
  });
});
describe('what can be chosen', () => {
  it('is usual at first, and nothing else than one of the choices', () => {
    for (const kind of GAME_KINDS) {
      const { choices } = GAMES[kind],
        usual = readChoices(choices, []);
      for (const c of choices)
        expect(
          c.values.map(([v]) => v),
          `${kind}: ${c.name}`,
        ).toContain(c.usual);
      expect(readChoices(choices, [Number.NaN, 1e9, -7, 0.123]), kind).toEqual(usual);
      for (const [i, c] of choices.entries())
        for (const [v] of c.values)
          expect(
            readChoices(
              choices,
              usual.map((u, at) => (at === i ? v : u)),
            )[i],
            `${kind}: ${c.name}`,
          ).toBe(v);
    }
  });
});
