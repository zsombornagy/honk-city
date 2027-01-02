import { describe, expect, it, vi } from 'vitest';
import { Signal } from '../src/core/signal';
import { DriftSystem } from '../src/game/driftSystem';
import type { Contender } from '../src/rules/games';
import { LONGEST_DRIFT } from '../src/rules/games/drift';
import { FINISHED, LAST_CHANCE } from '../src/rules/games/race';
import { RACES, SLIDES } from '../src/rules/jobs';
import { Referee } from '../src/rules/referee';
import { newSave } from '../src/rules/save';
import { Match, prize } from '../src/rules/together';

const DT = 0.1;
type Score = { points: number; gates?: number };
const driver = (id: number, { points, gates = 0 }: Score): Contender => ({
  ...{ id, car: 'bean', paint: 0, speed: 20, paused: false, swims: 0, gates, ahead: 0, points, grabbed: 0, hits: 0 },
  ...{ damage: 0, stopped: false, body: { x: id * 50, y: 0, z: 0, vx: 0, vz: 20, r: 1 } },
});
function duel(...scores: Score[]) {
  const match = new Match(
      1,
      'drift',
      scores.map((_, id) => id),
      () => 0,
      SLIDES[0].id,
    ),
    look = (seconds: number) => {
      for (let t = 0; t < seconds; t += DT)
        match.update(
          DT,
          scores.map((s, id) => driver(id, s)),
        );
    };
  while (match.state.phase === 'ready') look(DT);
  return { match, look, scores };
}

describe('a drift duel', () => {
  it('is won by the most points, and not by whoever is through first', () => {
    const { match, look, scores } = duel({ points: 0 }, { points: 0 }, { points: 0 });
    Object.assign(scores[0], { points: 800, gates: FINISHED });
    scores[1].points = 2500;
    look(1);
    expect(match.state.phase).toBe('run');
    expect(match.state.list.map(([id]) => id)).toEqual([1, 0, 2]);
    scores[1].gates = scores[2].gates = FINISHED;
    look(DT);
    expect(match.state.phase).toBe('over');
    expect([0, 1, 2].map((id) => prize(match.state, id))).toEqual([0, 30, 0]);
  });
  it('has a winner also when somebody is through and then leaves', () => {
    const { match, look, scores } = duel({ points: 800 }, { points: 2500 });
    look(1);
    scores[0].gates = FINISHED;
    look(DT);
    match.left(0, FINISHED, 800);
    match.update(DT, [driver(1, scores[1])]);
    expect(match.state.phase).toBe('over');
    expect(match.state.list.map(([id]) => id)).toEqual([1, 0]);
    expect(prize(match.state, 1)).toBe(15);
    // Both at once, before anybody looked
    const fast = duel({ points: 800 }, { points: 300 });
    fast.look(1);
    fast.match.left(0, FINISHED, 800);
    fast.match.update(DT, [driver(1, fast.scores[1])]);
    expect([fast.match.state.phase, prize(fast.match.state, 1)]).toEqual(['over', 0]);
    // The last slide and the last gate came together: the points that were shown before are too few.
    const late = duel({ points: 900 }, { points: 800 });
    late.look(1);
    late.match.left(1, FINISHED, 1100);
    late.match.update(DT, [driver(0, late.scores[0])]);
    expect(late.match.state.list).toEqual([
      [1, 1100],
      [0, 900],
    ]);
    expect(prize(late.match.state, 0)).toBe(0);
    // Of three, the other two have their last chance and no more.
    const three = duel({ points: 800 }, { points: 300 }, { points: 100 }),
      rest = [1, 2].map((id) => driver(id, three.scores[id]));
    three.look(1);
    three.match.left(0, FINISHED, 800);
    for (let t = 0; t < LAST_CHANCE - 2; t += DT) three.match.update(DT, rest);
    expect(three.match.state.phase).toBe('run');
    for (let t = 0; t < 4; t += DT) three.match.update(DT, rest);
    expect(three.match.state.phase).toBe('over');
    // Whoever gives up on the way has not played.
    const quits = duel({ points: 800 }, { points: 300 });
    quits.look(1);
    quits.match.left(0, 3, 800);
    quits.match.update(DT, [driver(1, quits.scores[1])]);
    expect(quits.match.ended).toBe(true);
  });
  it('does not wait for ever', () => {
    const one = duel({ points: 500, gates: FINISHED }, { points: 900 });
    one.look(LAST_CHANCE - 2);
    expect(one.match.state.phase).toBe('run');
    one.look(4);
    expect(one.match.state.phase).toBe('over');
    const none = duel({ points: 0 }, { points: 0 });
    none.look(LONGEST_DRIFT + 2);
    expect(none.match.state.phase).not.toBe('run');
    // Without any points nobody has won
    expect([0, 1].map((id) => prize(none.match.state, id))).toEqual([0, 0]);
  });
  it('only begins on a course for drifting, and a race only on one for racing', () => {
    const begins = (game: 'drift' | 'race', course: string) => {
      const referee = new Referee(() => 0),
        two = [driver(0, { points: 0 }), driver(1, { points: 0 })];
      referee.grant({ kind: 'wish', wish: game, course, rules: [], without: [], about: 0 }, 0, 0);
      return !!referee.update(DT, 0.2, two);
    };
    expect([begins('drift', SLIDES[0].id), begins('race', RACES[0].id)]).toEqual([true, true]);
    expect([begins('drift', RACES[0].id), begins('race', SLIDES[0].id), begins('drift', 'moon')]).toEqual([
      false,
      false,
      false,
    ]);
  });
});

describe('drift points of the player', () => {
  /** A car that slides, and a course on which the next gate is `left` metres away. */
  function setup(course = false) {
    const save = newSave(),
      silent = new Proxy({}, { get: () => () => {} }),
      said: string[] = [],
      bumped = new Signal<[number, boolean]>(),
      physics = { vx: 10, vz: 10, yaw: 0, airborne: false },
      job = { definition: { course: SLIDES[0] }, stop: {}, points: 0, sliding: 0 },
      way: { left?: number } = { left: 500 },
      system = new DriftSystem(
        {
          save,
          store() {},
          sound: silent,
          hud: { chain: vi.fn(), streak: (text: string) => said.push(text) },
        } as never,
        { bumped, dented: new Signal(), physics } as never,
        { current: course ? job : undefined, wayTo: () => way.left } as never,
      ),
      slide = (seconds: number, each = () => {}) => {
        for (let t = 0; t < seconds; t += 1 / 60) {
          each();
          system.update(1 / 60);
        }
      },
      straight = (seconds: number) => {
        const { vx } = physics;
        physics.vx = 0;
        slide(seconds);
        physics.vx = vx;
      };
    return { save, said, bumped, job, way, system, slide, straight };
  }
  it('bring coins and a record when a chain has ended well, and nothing after a crash', () => {
    const { save, said, bumped, slide, straight } = setup(),
      { money } = save;
    slide(4);
    straight(3);
    const won = save.money - money;
    expect(won).toBeGreaterThan(0);
    expect(save.stats.bestDrift).toBeGreaterThan(300);
    slide(8);
    bumped.emit(5, false);
    straight(3);
    expect(save.money - money).toBe(won);
    expect(said.at(-1)).toMatch(/Oh no/);
  });
  it('count on a course for its medal and not in coins', () => {
    const { save, job, way, slide, straight } = setup(true),
      { money } = save;
    slide(4, () => {
      way.left! -= 0.2;
    });
    expect(job.sliding).toBeGreaterThan(300);
    straight(3);
    expect(job.points).toBeGreaterThan(300);
    expect([job.sliding, save.money]).toEqual([0, money]);
  });
  it('count from the first moment, also before the way to the gate is known', () => {
    const { job, way, slide } = setup(true);
    way.left = undefined;
    slide(0.1);
    way.left = 300;
    slide(3, () => {
      way.left! -= 0.3;
    });
    expect(job.sliding).toBeGreaterThan(250);
  });
  it('are gone when somebody is put onto the road in the middle of a slide', () => {
    const { save, system, slide, straight } = setup(),
      { money } = save;
    slide(4);
    system.drop();
    straight(3);
    expect([save.money, save.stats.bestDrift]).toEqual([money, 0]);
  });
  it('stay what they are when something is touched behind the last gate', () => {
    const { job, said, bumped, slide } = setup(true);
    slide(1);
    Object.assign(job, { done: true, points: 2000, sliding: 0 });
    bumped.emit(5, false);
    expect([job.points, job.sliding, said]).toEqual([2000, 0, []]);
  });
  it('do not grow for somebody who turns around in one place on a course', () => {
    let t = 0;
    const worth = (seconds: number) => {
      const { job, way, slide } = setup(true);
      // A circle of 20 m every second
      slide(seconds, () => {
        t += 1 / 60;
        way.left = 500 + Math.sin(t * 6) * 10;
      });
      return job.sliding;
    };
    expect(worth(2)).toBeGreaterThan(100);
    expect(worth(30)).toBeLessThan(worth(2) * 2);
  });
});
