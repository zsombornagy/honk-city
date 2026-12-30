import { Group } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { type ChaseEvent, Police } from '../src/game/pursuit/police';
import type { PlayerBody } from '../src/game/pursuit/roadCar';
import { comfort, HUNT_MINUTES, huntReward, winHunt } from '../src/rules/hunt';
import { newSave } from '../src/rules/save';
import { Colliders } from '../src/world/colliders';
import { makeGround, makeLayout } from '../src/world/plan';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    constructor(readonly spec: unknown) {}
    decorate() {}
    repair() {}
    update() {}
  },
}));

const DT = 1 / 30;
const around = { obstacles: new Colliders(), ground: makeGround(makeLayout()) };
const parked: PlayerBody = { x: 3.4, y: 0, z: 40, vx: 0, vz: 0, r: 1.2, yaw: 0, mass: 1 };
/** Plays until the time is up or `stop` says so; returns what happened and when. */
function play(police: Police, seconds: number, player: (t: number) => PlayerBody, stop?: ChaseEvent) {
  const events: [ChaseEvent, number][] = [];
  for (let t = 0; t < seconds; t += DT) {
    const event = police.update(DT, t, player(t), around, true);
    if (event) events.push([event, Math.round(t)]);
    if (event && event === stop) break;
  }
  return events;
}
/** Always somewhere else before anybody is near: nobody can lose like that. */
const ghost = (t: number): PlayerBody => ({ ...parked, x: Math.floor(t / 4) % 2 ? 219 : -219, z: 0, vx: 20 });

describe('a chase against the clock', () => {
  beforeAll(() => {
    let n = 1;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      n = (n * 16807) % 2147483647;
      return n / 2147483647;
    });
  });

  it('is won when the time is up, and not before', () => {
    const police = new Police();
    police.startHunt(120);
    const events = play(police, 200, ghost);
    expect(events.at(-1)).toEqual(['won', 120]);
    expect(events.map(([e]) => e)).not.toContain('bored');
    expect(police.active || police.hunt).toBeFalsy();
  });
  it('catches somebody who stops', () => {
    const police = new Police();
    police.startHunt(300);
    const events = play(police, 300, () => parked, 'caught');
    expect(events.at(-1)?.[0]).toBe('caught');
    expect(events.at(-1)?.[1]).toBeLessThan(60);
    expect(police.hunt).toBeUndefined();
  });
  it('also catches somebody who only creeps in circles', () => {
    const police = new Police();
    police.startHunt(300);
    const creep = (t: number): PlayerBody => {
      const a = t * 0.7;
      return {
        ...parked,
        x: 3.4 + Math.sin(a) * 5,
        z: 40 + Math.cos(a) * 5,
        vx: Math.cos(a) * 3.5,
        vz: -Math.sin(a) * 3.5,
      };
    };
    expect(play(police, 300, creep, 'caught').at(-1)?.[0]).toBe('caught');
  });
  it('goes on after the police have lost the player: they come back from somewhere else', () => {
    const police = new Police();
    police.startHunt(300);
    play(police, 5, () => parked);
    // Suddenly on the other side of the city, and again when all of them are back
    let side = 1,
      moves = Infinity;
    const events: ChaseEvent[] = [];
    for (let t = 0; t < 100; t += DT) {
      const event = police.update(DT, t, { ...parked, x: 219 * side, z: 219 * side, vx: 5 }, around, true);
      if (event) events.push(event);
      if (t > moves) {
        side = -side;
        moves = Infinity;
      }
      if (event === 'back') {
        expect(police.nearest).toBeGreaterThan(60);
        moves = t + 7;
      }
      if (event === 'lost') expect(police.cars.some((c) => c.visible)).toBe(false);
    }
    expect(events.slice(0, 4)).toEqual(['lost', 'back', 'lost', 'back']);
  });
  it('lets a car that is stuck stay away for a while, and does not put it next to the player again', () => {
    const police = new Police();
    police.startHunt(300);
    const circle = (t: number): PlayerBody => {
      const a = t * 0.4;
      return { ...parked, x: Math.sin(a) * 30, z: Math.cos(a) * 30, vx: 12 };
    };
    // Until there are two of them, so that the hunt goes on without the first one
    play(police, 30, circle);
    const [first, second] = police.cars;
    expect(first.visible && second.visible).toBe(true);
    // As if it stood behind a wall
    first.place(130, 130, 0);
    first.stuck = 2.99;
    let gone = 0;
    for (let t = 30; t < 50 && (!gone || !first.visible); t += DT) {
      if (first.visible) first.speed = 0;
      police.update(DT, t, circle(t), around, true);
      if (!first.visible) gone += DT;
    }
    expect(gone).toBeGreaterThan(10);
  });
  it('never comes out of nowhere right beside the player', () => {
    for (let k = 0; k < 10; k++) {
      const police = new Police();
      police.startHunt(60);
      play(police, 10, () => parked, 'back');
      // There are crossings 32 and 40 m away.
      expect(Math.hypot(police.cars[0].x - parked.x, police.cars[0].z - parked.z)).toBeGreaterThan(69);
    }
  });
  it('brings more cars with time, but only one of them in the usual chase', () => {
    const count = (police: Police, seconds: number) => {
      let most = 0;
      for (let t = 0; t < seconds; t += DT) {
        // Fast enough not to be caught, and never far away
        const a = t * 0.4;
        police.update(DT, t, { ...parked, x: Math.sin(a) * 30, z: Math.cos(a) * 30, vx: 12 }, around, true);
        most = Math.max(most, police.cars.filter((c) => c.visible).length);
      }
      return most;
    };
    const hunt = new Police();
    hunt.startHunt(300);
    expect([count(hunt, 15), count(hunt, 30), count(hunt, 40)]).toEqual([1, 2, 3]);
    const usual = new Police();
    usual.call(parked);
    expect(count(usual, 70)).toBe(2);
  });
  it('leaves the player in peace for a while afterwards', () => {
    const police = new Police();
    police.startHunt(10);
    play(police, 11, ghost);
    const fast = (): PlayerBody => ({ ...parked, vz: 40 });
    expect(play(police, 18, fast)).toEqual([]);
    expect(play(police, 10, fast, 'start').at(-1)?.[0]).toBe('start');
  });
});

describe('what a chase pays', () => {
  it('is more for more minutes, and counts for the goals', () => {
    const pay = HUNT_MINUTES.map(huntReward);
    expect(pay).toEqual([...pay].sort((a, b) => a - b));
    expect(new Set(pay).size).toBe(pay.length);
    const { stats } = newSave();
    expect(winHunt(stats, 5)).toBe(huntReward(5));
    winHunt(stats, 2);
    expect([stats.hunts, stats.longestHunt, stats.escapes]).toEqual([2, 5, 2]);
  });
  it('is a little for somebody who was caught, and never as much as winning', () => {
    expect(comfort(59)).toBe(0);
    for (const m of HUNT_MINUTES) expect(comfort(m * 60 - 1)).toBeLessThan(huntReward(m));
  });
});
