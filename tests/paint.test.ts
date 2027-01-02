import { describe, expect, it } from 'vitest';
import { startPlace } from '../src/game/together/games';
import { MatchPlay } from '../src/game/together/matchPlay';
import { readMessage } from '../src/link/messages';
import { BALLOON_RADIUS, balloons } from '../src/rules/balloons';
import { type Contender, READY } from '../src/rules/games/game';
import { goalOf, LONGEST_PAINT, paintWinner } from '../src/rules/games/paint';
import { placeByMost } from '../src/rules/games/places';
import { aimAt, Blobs, meets, Protection, type Target } from '../src/rules/paint';
import { Match, prize } from '../src/rules/together';
import { land } from '../src/world/plan';

const AHEAD = { x: 0, y: 0, z: 1 },
  NOTHING = { x: 0, y: 0, z: 0 },
  DT = 1 / 60;
/** Shoots from the middle of the world to the south. Returns the number of whoever is hit. */
function shoot(
  targets: Target[],
  {
    own = NOTHING,
    solid = () => false,
    move = () => {},
  }: { own?: typeof NOTHING; solid?: () => boolean; move?: () => void } = {},
) {
  const blobs = new Blobs();
  blobs.shoot(NOTHING, aimAt(NOTHING, AHEAD, own, targets), own, 0xff0000);
  let hit: number | undefined,
    ground = false;
  for (let t = 0; t < 3 && blobs.all.length; t += DT) {
    move();
    blobs.update(DT, targets, solid, (_, __, which) => {
      hit = which;
      ground = which === undefined;
    });
  }
  return { hit, ground, left: blobs.all.length };
}

describe('a blob of paint', () => {
  it('hits what is in front of it, the nearest one first', () => {
    const far = { x: 0, y: 0, z: 200, r: 4 },
      near = { x: 0, y: 0, z: 90, r: 4 };
    expect(shoot([far, near]).hit).toBe(1);
  });
  it('does not jump over anybody between two pictures', () => {
    // It flies three metres in one picture, and this one is half a metre thick.
    expect(shoot([{ x: 0, y: 0, z: 61.5, r: 0.25 }]).hit).toBe(0);
    expect(meets(NOTHING, { x: 0, y: 0, z: 10 }, { x: 0, y: 0, z: 5, r: 1 })).toBeCloseTo(0.4);
    expect(meets(NOTHING, { x: 0, y: 0, z: 10 }, { x: 3, y: 0, z: 5, r: 1 })).toBeUndefined();
  });
  it('stops at the ground, and comes apart in the air after a while', () => {
    expect(shoot([], { solid: () => true })).toMatchObject({ ground: true, left: 0 });
    expect(shoot([])).toEqual({ hit: undefined, ground: false, left: 0 });
  });
  it('goes to somebody who flies past, if one aims nearly right', () => {
    const other = { x: -20, y: 6, z: 200, r: 4, vx: 45, vy: 0, vz: 10 },
      move = () => {
        other.x += other.vx * DT;
        other.z += other.vz * DT;
      };
    expect(shoot([other], { own: { x: 0, y: 0, z: 60 }, move }).hit).toBe(0);
  });
  it('does not help whoever looks somewhere else, and not with the cars on the road', () => {
    expect(shoot([{ x: 90, y: 0, z: 150, r: 4 }]).hit).toBeUndefined();
    expect(shoot([{ x: 14, y: 0, z: 150, r: 3, plain: true }]).hit).toBeUndefined();
    expect(shoot([{ x: 14, y: 0, z: 150, r: 3 }]).hit).toBe(0);
  });
  it('never fills the sky', () => {
    const blobs = new Blobs(20);
    for (let i = 0; i < 100; i++) blobs.shoot(NOTHING, AHEAD, NOTHING, 1);
    expect(blobs.all.length).toBe(20);
  });
});

describe('a hit', () => {
  it('counts once in two seconds for everybody', () => {
    const p = new Protection();
    expect([p.hit(1, 10), p.hit(1, 11), p.hit(2, 11), p.hit(1, 11.9), p.hit(1, 12.1)]).toEqual([
      true,
      false,
      true,
      false,
      true,
    ]);
  });
});

const contender = (id: number, hits: number): Contender => ({
  id,
  hits,
  car: 'bean',
  paint: id,
  body: { x: id * 100, y: 100, z: 0, vx: 0, vz: 0, r: 2 } as Contender['body'],
  speed: 40,
  paused: false,
  swims: 0,
  gates: 0,
  ahead: 0,
  points: 0,
  damage: 0,
  grabbed: 0,
  stopped: false,
});
/** A game in which everybody has hit somebody before it began. */
function game(players: number[], goal = 10) {
  const match = new Match(1, 'paint', players, () => 0, '', [], { rules: [goal] }),
    hits = new Map(players.map((id) => [id, 7 + id])),
    look = (dt = 0.1) =>
      match.update(
        dt,
        [...hits].map(([id, n]) => contender(id, n)),
      );
  look();
  look(READY);
  return { match, hits, look, hit: (id: number, n = 1) => hits.set(id, hits.get(id)! + n) };
}
describe('the game with paint', () => {
  it.each([[[0, 1]], [[0, 1, 2]], [[0, 1, 2, 3]]])('is won by the first one with ten hits: players %j', (players) => {
    const { match, look, hit } = game(players);
    expect(match.state.phase).toBe('run');
    for (const id of players) hit(id, 3);
    look();
    expect(match.state.list.map(([, n]) => n)).toEqual(players.map(() => 3));
    hit(1, 6);
    look();
    expect(match.state.phase).toBe('run');
    hit(1);
    look();
    expect([match.state.phase, match.state.list[0]]).toEqual(['over', [1, 10]]);
    // Nobody was out before, whoever was hit how often.
    expect(match.state.players).toEqual(players);
    expect(prize(match.state, 1)).toBe((players.length - 1) * 15);
    expect(prize(match.state, 0)).toBe(0);
    look(20);
    expect(match.ended).toBe(true);
  });
  it('can be shorter or longer, but only as the menu offers it', () => {
    const { match, look, hit } = game([0, 1], 5);
    hit(0, 5);
    look();
    expect(match.state.phase).toBe('over');
    expect([goalOf([20, 0, 0, 0]), goalOf([1, 0, 0, 0]), goalOf([])]).toEqual([20, 10, 10]);
  });
  it('has no winner when nobody has hit anybody', () => {
    const { match, hit, look } = game([0, 1]);
    look();
    expect(paintWinner(match.state)).toBeUndefined();
    hit(1);
    look();
    expect(paintWinner(match.state)).toBe(1);
  });
  it('goes on when one of three leaves, and ends when only one is left', () => {
    const { match, hits, look } = game([0, 1, 2]);
    hits.delete(2);
    look();
    expect([match.state.phase, match.state.players]).toEqual(['run', [0, 1]]);
    hits.delete(1);
    look();
    expect(match.ended).toBe(true);
  });
  it('does not go on for ever, and without a hit nobody has won', () => {
    const { match, look } = game([0, 1]);
    for (let t = 0; t < LONGEST_PAINT + 1 && match.state.phase === 'run'; t++) look(1);
    expect(match.state.phase).toBe('over');
    expect([0, 1].map((id) => [placeByMost(match.state, id), prize(match.state, id)])).toEqual([
      [2, 0],
      [2, 0],
    ]);
  });
  it('begins in the sky, far from each other and above everything', () => {
    for (const players of [
      [0, 1],
      [0, 1, 2],
      [0, 1, 2, 3],
    ]) {
      const { match } = game(players),
        at = players.map((id) => startPlace(match.state, id)!);
      for (const [i, a] of at.entries()) {
        expect(a.y - Math.max(0, land.open(a.x, a.z))).toBeGreaterThan(90);
        // It looks to the middle.
        expect(Math.sin(a.yaw) * a.x + Math.cos(a.yaw) * a.z).toBeLessThan(-200);
        for (const b of at.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(300);
      }
    }
  });
});

describe('a hit during a game', () => {
  const anything: object = new Proxy(() => anything, { get: () => anything }),
    counts = (state: object | undefined, me: number, who: number) => {
      const stands = anything as never,
        play = new MatchPlay({ sound: stands, hud: stands, save: {}, store() {} } as never, stands, stands, {
          me,
          gather() {},
          ask() {},
          nameOf: () => 'Bean',
        } as never);
      if (state) play.receive({ id: 1, round: 0, rules: [], yes: [], list: [], ...state } as never);
      return play.paintCounts(who);
    };
  it('only counts between those who play', () => {
    const state = { game: 'paint', phase: 'run', players: [0, 1] };
    expect([counts(state, 0, 1), counts(state, 0, 2), counts(state, 2, 0)]).toEqual([true, false, false]);
    // Not before the start and not while the result is shown
    for (const phase of ['ready', 'over']) expect(counts({ ...state, phase }, 0, 1)).toBe(false);
  });
  it('always counts when nobody plays for points', () => {
    for (const state of [
      undefined,
      { game: 'race', phase: 'run', players: [0] },
      { game: 'paint', phase: 'ask', players: [0] },
    ])
      expect(counts(state, 0, 1)).toBe(true);
  });
});

describe('messages about paint', () => {
  const shots = { kind: 'shots', color: 0xff0000, blobs: [[1, 2, 3, 190, 0, 0]] },
    splat = { kind: 'splat', who: 1, color: 0xff0000, at: [1, 1, 1, 0, 1, 0], counts: true };
  it('pass when they are sensible, and only then', () => {
    expect(readMessage(shots)).toEqual(shots);
    expect(readMessage(splat)).toEqual(splat);
    expect(readMessage({ ...shots, blobs: [[1, 2, 3]] })).toBeUndefined();
    expect(readMessage({ ...shots, blobs: Array(50).fill(shots.blobs[0]) })).toBeUndefined();
    expect(readMessage({ ...splat, at: [1e9, 0, 0, 0, 1, 0] })).toBeUndefined();
    expect(readMessage({ ...splat, at: [] })).toBeUndefined();
  });
});

describe('the balloons', () => {
  it('hang free in the air, and there are enough of them', () => {
    const all = balloons();
    expect(all.length).toBeGreaterThan(20);
    for (const { x, y, z } of all) expect(y - Math.max(0, land.open(x, z))).toBeGreaterThan(BALLOON_RADIUS * 3);
  });
});
