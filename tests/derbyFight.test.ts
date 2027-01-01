import { appendFileSync } from 'node:fs';
import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BotCars } from '../src/game/together/botCars';
import { DerbyGame } from '../src/game/together/games/derbyGame';
import { LONGEST_DERBY } from '../src/rules/games/derby';
import { type Contender, READY } from '../src/rules/games/game';
import { Match } from '../src/rules/together';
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
  it.each([4, 6, 8])('fight until one of %i is left', (cars) => {
    for (const players of [[0], [0, 1], [0, 1, 2]]) {
      const { seconds, ends, outside, still } = fight(cars, players);
      if (process.env.H) appendFileSync(process.env.OUT!, `H${process.env.H} cars ${cars - players.length}: ${Math.round(seconds)} s, still ${(still / seconds).toFixed(2)}, ends ${ends}\n`);
      expect(outside).toEqual([]);
    }
  });
});
