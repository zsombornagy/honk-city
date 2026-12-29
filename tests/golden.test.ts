import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CarInput } from '../src/core/controls';
import { makeRng } from '../src/core/math';
import { claim, GOALS, suggestion } from '../src/rules/goals';
import { JOBS, Job, medalTime } from '../src/rules/jobs';
import { load, newSave, store } from '../src/rules/save';
import { CarPhysics } from '../src/vehicles/carPhysics';
import { CAR_SPECS } from '../src/vehicles/catalog';
import type { GearMode } from '../src/vehicles/gearbox';
import { makeColliders } from '../src/world/colliders';
import { cityRoute, makeCityGround, makeLayout, pathLength, shore } from '../src/world/plan';
import oldSave from './fixtures/save-2026-12.json';

/**
 * Numbers the game gave before it was taken apart and put together again. A change here means the game plays
 * differently: fine when that is the plan (`npx vitest -u`), a bug when it is not.
 */
const layout = makeLayout(),
  ground = makeCityGround(layout),
  solid = makeColliders(layout);
const round = (v: number) => Math.round(v * 1000) / 1000 + 0;
const hash = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
};

describe('the city stays where it is', () => {
  it('has the same buildings, things, trees and stars', () => {
    expect({
      buildings: [
        layout.buildings.length,
        hash(
          JSON.stringify(
            layout.buildings.map((b) => [
              b.kind,
              round(b.x),
              round(b.z),
              round(b.w),
              round(b.d),
              round(b.h),
              b.facing,
              b.color,
              b.accent,
              b.sign,
              b.stop.label,
              round(b.stop.x),
              round(b.stop.z),
            ]),
          ),
        ),
      ],
      props: [
        layout.props.length,
        hash(JSON.stringify(layout.props.map((p) => [p.kind, round(p.x), round(p.z), round(p.yaw)]))),
      ],
      trees: [
        layout.trees.length,
        hash(JSON.stringify(layout.trees.map((t) => [round(t.x), round(t.z), round(t.size), t.pine]))),
      ],
      ramps: layout.ramps.map((r) => [round(r.x), round(r.z), r.facing]),
      stars: layout.stars.map((s) => [round(s.x), round(s.y), round(s.z)]),
    }).toMatchSnapshot();
  });
  it('has the same ground, walls and ways', () => {
    const rng = makeRng(5),
      at = () => ({ x: (rng() - 0.5) * 580, z: (rng() - 0.5) * 580 });
    const seen = Array.from({ length: 4000 }, () => {
      const p = at(),
        q = at(),
        hit = solid.hit(p.x, p.z, 1);
      return [
        round(ground.height(p.x, p.z)),
        ground.surface(p.x, p.z),
        round(shore(p.x, p.z)),
        hit && [round(hit.nx), round(hit.nz), round(hit.depth)],
        round(pathLength(cityRoute(p, q))),
        round(pathLength(cityRoute(p, q, { x: 1, z: 0 }))),
      ];
    });
    expect([hash(JSON.stringify(seen)), seen.slice(0, 5)]).toMatchSnapshot();
  });
});

describe('cars drive the same', () => {
  const modes: GearMode[] = ['auto', 'stick', 'clutch'];
  it.each(CAR_SPECS.flatMap((c) => modes.map((m) => [c.id, m] as const)))('%s, %s', (id, mode) => {
    const car = new CarPhysics(CAR_SPECS.find((c) => c.id === id)!, ground),
      trace: unknown[] = [];
    car.gearbox.mode = mode;
    car.place(-219.4, -200, 0);
    for (let i = 0; i < 40 * 120; i++) {
      const t = i / 120,
        gear = Math.min(6, 1 + Math.floor(t / 3)),
        change = t % 3 < 0.3;
      const input: CarInput = {
        steer: t > 12 ? Math.sin(t * 0.7) * 0.7 : 0,
        gas: t > 30 ? 0 : change ? 0.2 : 1,
        brake: t > 33 ? 1 : 0,
        clutch: change ? 1 : 0,
        handbrake: t > 24 && t < 25,
        stick: mode === 'auto' ? undefined : gear,
        shiftUp: false,
        shiftDown: false,
      };
      car.step(input, 1 / 120);
      if (i % 240 === 0)
        trace.push(
          [car.x, car.y, car.z, car.yaw, car.speed, car.pitch, car.roll, car.gearbox.gear, car.gearbox.rev, car.slip]
            .map(round)
            .join(' '),
        );
    }
    expect(trace).toMatchSnapshot();
  });
});

describe('jobs ask and pay the same', () => {
  it.each(JOBS.map((j) => [j.id, j] as const))('%s', (_, definition) => {
    const all: unknown[] = [],
      { course } = definition;
    for (let seed = 0; seed < 9; seed++) {
      const job = new Job(definition, { layout, from: definition.startsAt(layout), level: seed, rng: makeRng(seed) }),
        stops: unknown[] = [];
      while (!job.done) {
        const line = [definition.title(job), job.stop.task, job.stop.spot.label, job.limit, job.riders];
        job.update(job.limit * (0.2 + ((seed * 7 + job.index) % 10) / 8));
        job.bump(seed * 1.5);
        const r = job.arrive();
        stops.push([...line, r.pay, r.tip, r.stars, r.perfect, r.say].join(' | '));
      }
      all.push({
        stops,
        earned: job.earned,
        medal: job.medal,
        medals: course ? ([1, 2, 3] as const).map((m) => medalTime(course, job.length, m)) : [],
      });
    }
    expect(all).toMatchSnapshot();
  });
});

describe('goals', () => {
  it('are the same and pay the same', () => {
    expect(GOALS.map((g) => [g.id, g.icon, g.title, g.reward, g.progress(newSave())[1]].join(' '))).toMatchSnapshot();
    const save = { ...newSave(), stars: [1, 2, 3, 4, 5, 6] };
    for (const key of Object.keys(save.stats) as (keyof typeof save.stats)[]) save.stats[key] = 6;
    expect([claim(save).map((g) => g.id), save.money, suggestion(save)?.id]).toMatchSnapshot();
  });
});

describe('saves of players', () => {
  const box = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => box.set(k, v),
  });
  afterEach(() => box.clear());

  it('from December 2026 keep everything: coins, cars, goals and the wheel', () => {
    box.set('honk-city', JSON.stringify(oldSave));
    const save = load();
    expect(save).toMatchObject(oldSave);
    // What did not exist yet starts at zero.
    expect(save.stats).toMatchObject({ races: 0, thieves: 0, escapes: 0, caught: 0, repairs: 0, pins: 0, strikes: 0 });
    store(save);
    expect(load()).toEqual(save);
  });
  it('that are empty or broken start a new game', () => {
    expect(load()).toEqual(newSave());
    box.set('honk-city', '{"money": 12');
    expect(load()).toEqual(newSave());
  });
});
