import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BotCars } from '../src/game/together/botCars';
import { Bumps } from '../src/game/together/bumps';
import { bumperOf } from '../src/game/together/contact';
import { DerbyGame } from '../src/game/together/games/derbyGame';
import { LONGEST_DERBY } from '../src/rules/games/derby';
import { type Contender, READY } from '../src/rules/games/game';
import { Match } from '../src/rules/together';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { makeColliders } from '../src/world/colliders';
import { addIslandColliders } from '../src/world/island';
import { FIELD, makeGround, makeLayout, onField } from '../src/world/plan';

/** Cars of the computer in a real arena, with their physics and the walls, only without pictures. */
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    body = new Group();
    constructor(readonly spec: unknown) {}
    repair() {}
    update() {}
    crash() {}
    breakDown() {}
    dispose() {}
  },
}));

const DT = 1 / 30,
  layout = makeLayout(),
  ground = makeGround(layout),
  walls = makeColliders(layout),
  nothing = () => {};
addIslandColliders(walls);
/** One derby that the computer fights alone: the people in it are seen by nobody. Returns when each car was out, until one is left. */
function fight(cars: number, players = [0]) {
  const game = {
      ...{ ground, obstacles: walls, time: 0, stage: { scene: new Group() } },
      effects: { puffs: { add: nothing } },
      sound: { crash: nothing },
    },
    physics = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, airborne: false },
    player = { physics, around: {}, ride: undefined },
    match = new Match(1, 'derby', players, () => 0, '', [], { rules: [cars, 1] }),
    view = new DerbyGame({ world: { me: 0 } } as never),
    bots = new BotCars(game as never, player as never),
    { state } = match,
    start = view.place(state)!,
    people = players.map((id) => ({ id, damage: 0 }) as Contender),
    outside: number[] = [],
    ends: number[] = [];
  let seconds = 0,
    still = 0;
  Object.assign(physics, start);
  for (; seconds < READY + LONGEST_DERBY + 5 && state.phase !== 'over'; seconds += DT) {
    game.time = seconds;
    bots.fill(view.bots(state));
    bots.update(DT, seconds, {
      leads: true,
      waits: state.phase === 'ready',
      fights: state.phase === 'run',
      others: [],
      think: (bot, all) => view.drive(state, bot, { ball: {} as never, people: [], bots: all }),
    });
    match.update(DT, people, { bots: bots.fighters });
    if (state.phase !== 'run') continue;
    const broken = bots.fighters.filter(({ damage }) => damage >= 1).length;
    while (ends.length < broken) ends.push(Math.round(seconds - READY));
    if (broken >= bots.fighters.length - 1) break;
    const there = bots.cars;
    for (const c of there) if (!onField(c.x, c.z)) outside.push(Math.hypot(c.x - FIELD.x, c.z - FIELD.z));
    still += (DT * there.filter((c) => Math.hypot(c.vx, c.vz) < 1).length) / there.length;
  }
  return { seconds: seconds - READY, ends, outside, still };
}

describe('cars of the computer in the arena', () => {
  // With one, two or three people at the start, so that they begin at other places each time.
  it.each([
    [4, 1],
    [4, 2],
    [6, 1],
    [6, 2],
    [6, 3],
    [8, 1],
    [8, 2],
    [8, 3],
  ])('fight until one is left: %i cars, %i of them people', (cars, people) => {
    const { seconds, ends, outside, still } = fight(
      cars,
      Array.from({ length: people }, (_, i) => i),
    );
    expect(outside).toEqual([]);
    // Nobody is out at once, and nobody drives in a circle for ever.
    expect(ends[0]).toBeGreaterThan(12);
    expect(seconds).toBeGreaterThan(30);
    expect(seconds).toBeLessThan(130);
    // And nobody only stands at a wall.
    expect(still / seconds).toBeLessThan(0.35);
  });
});

const FAR = { x: 0, y: 0, z: 0, vx: 0, vz: 0, r: 1 };
describe('hits on a car of the computer', () => {
  /** One that stands in the middle of the arena, and a player who comes down on its roof. */
  function above() {
    const game = {
        ...{ ground, obstacles: walls, time: 0, stage: { scene: new Group() } },
        effects: { puffs: { add: nothing } },
        sound: { crash: nothing },
      },
      physics = { x: FIELD.x, y: FIELD.y + 1.5, z: FIELD.z, vx: 0, vz: 0, vy: -5, yaw: 0, airborne: true },
      bounceOff = vi.fn(),
      bots = new BotCars(game as never, { physics, around: {}, ride: undefined, bounceOff, chaseBody: FAR } as never),
      seat = {
        id: 100,
        model: 'bean',
        paint: 1,
        icon: '',
        start: { x: FIELD.x, y: FIELD.y, z: FIELD.z, yaw: 0 },
      } as const,
      news = { leads: false, waits: false, fights: true, others: [], think: () => ({ to: seat.start, speed: 0 }) };
    bots.fill([seat], 1);
    bots.update(DT, 1, news);
    return { bots, seat, bounceOff };
  }
  it('tells the one who drives it that somebody is on the roof, and that is no push', () => {
    const { bots } = above(),
      [push] = bots.bump(DT, 1, false, true);
    expect(push).toMatchObject({ what: 'roof', number: 0, to: 1 });
    expect(push.harm).toBeGreaterThan(0.1);
    const there = above().bots,
      [{ car }] = (there as unknown as { bots: { car: { speed: number } }[] }).bots;
    car.speed = 15;
    there.pushed(push, true);
    expect(car.speed).toBe(15);
    expect(there.fighters[0].damage).toBeCloseTo(push.harm);
  });
  it('do not count from somebody who is out or only looks on', () => {
    const { bots, bounceOff } = above();
    expect(bots.bump(DT, undefined, true, false)).toEqual([]);
    expect(bounceOff).not.toHaveBeenCalled();
    bots.pushed({ kind: 'push', to: 0, what: 'bot', number: 0, slide: [0, 0, 0], harm: 0.5 }, false);
    expect(bots.fighters[0].damage).toBe(0);
  });
  it('are forgotten in the next game', () => {
    const { bots, seat } = above();
    bots.pushed({ kind: 'push', to: 0, what: 'bot', number: 0, slide: [0, 0, 0], harm: 1 }, true);
    bots.fill([seat], 1);
    expect(bots.fighters[0].damage).toBe(1);
    bots.fill([seat], 2);
    expect(bots.fighters[0].damage).toBe(0);
  });
});

describe('whom the cars of the computer go for', () => {
  it('is nobody any more when they are broken themselves', () => {
    const view = new DerbyGame({ world: { me: 0 } } as never),
      { state } = new Match(1, 'derby', [0], () => 0, '', [], { rules: [6, 1] }),
      at = (id: number, x: number, damage = 0) => ({
        id,
        damage,
        x: FIELD.x + x,
        y: FIELD.y,
        z: FIELD.z,
        yaw: 0,
        vx: 0,
        vz: 0,
      }),
      me = { ...at(0, 0), speed: 0 },
      far = at(103, 60);
    state.phase = 'run';
    const look = (bots: ReturnType<typeof at>[], who: number) =>
      view.drive(state, bots[who], { ball: {} as never, people: [me], bots });
    // Two go for the player, and the third one for somebody else.
    const fit = [at(100, 12), at(101, -12), at(102, 30), far];
    expect(look(fit, 0).to.x).toBeLessThan(FIELD.x + 12);
    look(fit, 1);
    const broken = [at(100, 12, 1), at(101, -12, 1), at(102, 30), far];
    look(broken, 0);
    look(broken, 1);
    expect(look(broken, 2).to.x).toBeCloseTo(FIELD.x, 0);
  });
});

describe('two players who touch in a derby', () => {
  it('are not hurt by somebody who is out', () => {
    const hitPlayer = vi.fn(),
      bumps = new Bumps({ ride: undefined, hitPlayer } as never),
      hit = { kind: 'hit', to: 0, vx: 1, vz: 0, nx: 1, nz: 0, speed: 20 } as const;
    bumps.receive(1, hit, 1, true);
    expect(hitPlayer).toHaveBeenLastCalledWith(expect.objectContaining({ harmless: true, vx: 1 }));
    bumps.receive(1, hit, 5);
    expect(hitPlayer).toHaveBeenLastCalledWith(expect.objectContaining({ harmless: false }));
  });
  it('dent each other as always when neither of them is in it', () => {
    const body = (x: number) => ({ ...FAR, x, vx: x ? -12 : 12, long: { x: 2, z: 0 }, yaw: 0 }),
      /** Whether a hit counts, when these are in the derby. */
      harmless = (fighters: number[]) => {
        const hitPlayer = vi.fn(),
          spec = CAR_SPECS[0],
          physics = { ...body(0), yaw: Math.PI / 2, airborne: false, vy: 0 },
          other = { body: bumperOf(spec, { ...body(2.5), yaw: -Math.PI / 2 }), paused: false },
          bumps = new Bumps({ ride: undefined, hitPlayer, spec, physics } as never);
        bumps.update(1, 0, [[1, other as never]], (id) => fighters.includes(id));
        return hitPlayer.mock.calls[0]?.[0].harmless;
      };
    expect(harmless([2, 3])).toBe(false);
    expect(harmless([0, 1])).toBe(false);
    expect(harmless([0, 2])).toBe(true);
    expect(harmless([1, 2])).toBe(true);
  });
});

describe('news of computer drivers', () => {
  const seats = [{ id: 100, model: 'bean', paint: 1, start: { x: 50, y: 0, z: 100, yaw: 0 }, icon: '' }],
    news = (t: number, damage: number, speed: number) => ({
      kind: 'bots' as const,
      ...{ t, cars: [[30, 0, 20, 0, speed, 0]], damage: [damage] },
    });
  const crew = () => {
    const bots = new BotCars(
      { stage: { scene: new Group() }, effects: { puffs: { add: nothing } } } as never,
      {} as never,
    );
    bots.fill(seats as never, 1);
    return bots;
  };
  it('that come late change nothing', () => {
    const bots = crew();
    bots.receive(1, news(2, 0.8, 14), 10);
    bots.receive(1, news(1, 0, 4), 11);
    bots.receive(1, news(2, 0, 4), 12);
    expect(bots.fighters[0].damage).toBe(0.8);
  });
  it('count from a new leader, whose clock may be behind', () => {
    const bots = crew();
    bots.receive(1, news(200, 0.5, 14), 10);
    bots.receive(2, news(3, 0.6, 14), 11);
    expect(bots.fighters[0].damage).toBe(0.6);
  });
});
