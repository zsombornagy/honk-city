import { Group } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PoliceSystem } from '../src/game/policeSystem';
import { Helicopter } from '../src/game/pursuit/helicopter';
import { BY_LEVEL, type ChaseEvent, Police } from '../src/game/pursuit/police';
import type { PoliceCar } from '../src/game/pursuit/policeCar';
import { RoadBlock, roadAhead, Spikes } from '../src/game/pursuit/roadBlock';
import type { PlayerBody } from '../src/game/pursuit/roadCar';
import { readMessage } from '../src/link/messages';
import { comfort, HUNT_MINUTES, huntReward, LEVELS, levelAt, runReward, starsOf, winHunt } from '../src/rules/hunt';
import { newSave } from '../src/rules/save';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { Colliders } from '../src/world/colliders';
import { LANE, makeGround, makeLayout, NETWORK, pathLength, roadAt, route } from '../src/world/plan';
import { inside } from './fixtures/shape';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    body = new Group();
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
    const event = police.update(DT, t, player(t), around);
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
    const [end, when] = play(police, 300, creep).at(-1)!;
    expect(['caught', 'found']).toContain(end);
    expect(when).toBeLessThan(60);
  });
  it('three of them close the way ahead and both sides of a car that is slow', () => {
    const police = new Police(),
      slow = (t: number): PlayerBody => ({ ...parked, x: 3.4, z: 40 + t * 4, vz: 4 });
    police.startHunt(300);
    play(police, 4.5, () => slow(0));
    for (const [i, c] of police.chasers.entries()) {
      c.place(3.4 + (i - 1) * 3, 28 - i * 6, 0);
      c.arrive();
      c.visible = true;
    }
    let ahead = 0,
      left = 0,
      right = 0,
      holding = 0;
    for (let t = DT; t < 7; t += DT) {
      const p = slow(t);
      police.update(DT, t, p, around);
      if (t < 4) continue;
      const near = police.chasers.filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < 8);
      if (near.some((c) => c.z > p.z + 3)) ahead++;
      if (near.some((c) => c.x > p.x + 1.5)) left++;
      if (near.some((c) => c.x < p.x - 1.5)) right++;
      holding = Math.max(holding, police.holding);
    }
    for (const n of [ahead, left, right]) expect(n * DT).toBeGreaterThan(1.5);
    expect(holding).toBeGreaterThan(1);
    // Whoever is let go must not feel them any longer.
    police.stop();
    expect(police.holding).toBe(0);
  });
  it('forgives who gets free for a moment', () => {
    const police = new Police();
    police.startHunt(300);
    play(police, 4.5, () => parked);
    police.caught = 0.5;
    for (const c of police.chasers) c.place(200, 200, 0);
    play(police, 0.6, () => parked);
    expect(police.caught).toBe(0);
  });
  it('goes on after somebody fast has shaken them off: they come back from somewhere else', () => {
    const police = new Police();
    police.startHunt(300);
    // Around the city at 180 km/h, which no police car can do
    const racer = (t: number): PlayerBody => {
      const a = t * 0.24;
      return { ...parked, x: Math.sin(a) * 210, z: Math.cos(a) * 210, vx: Math.cos(a) * 50, vz: -Math.sin(a) * 50 };
    };
    const events: ChaseEvent[] = [];
    for (let t = 0; t < 200; t += DT) {
      const event = police.update(DT, t, racer(t), around);
      if (event) events.push(event);
      if (event === 'back') expect(police.nearest).toBeGreaterThan(60);
      if (event === 'lost') expect(police.chasers.some((c) => c.visible)).toBe(false);
    }
    expect(events.slice(0, 4)).toEqual(['back', 'lost', 'back', 'lost']);
  });
  it('is not won by hiding, wherever that is', () => {
    const places = {
      'far from every road': { x: 0, z: 0, y: 500 },
      'beside a country road': { x: -1120, z: -490 },
      'on the hill above the tunnel': { x: -100, z: -1150 },
      'behind a building': { x: -200, z: -100 },
    };
    for (const [name, at] of Object.entries(places)) {
      const police = new Police(),
        me = { ...parked, y: around.ground.height(at.x, at.z), ...at };
      police.startHunt(300);
      const [end, when] = play(police, 300, () => me).at(-1)!;
      expect(['found', 'caught'], name).toContain(end);
      expect(when, name).toBeLessThan(120);
    }
  });
  it('gives each car time to come close, and never drops one that is still coming', () => {
    const police = new Police();
    police.startHunt(300);
    const walk = (t: number): PlayerBody => ({ ...parked, z: -200 + t * 5, vz: 5 });
    const shown = [0, 0, 0];
    for (let t = 0; t < 75; t += DT) {
      if (police.update(DT, t, walk(t), around) === 'caught') break;
      for (const [i, c] of police.chasers.entries()) {
        if (c.visible) shown[i] += DT;
        else if (shown[i]) {
          expect(shown[i], `car ${i} at ${t}`).toBeGreaterThan(8);
          shown[i] = 0;
        }
      }
    }
    expect(shown[0]).toBeGreaterThan(0);
  });
  it('lets a car that is stuck stay away for a while, and does not put it next to the player again', () => {
    const police = new Police();
    police.startHunt(300);
    const circle = (t: number): PlayerBody => {
      const a = t * 0.4;
      return { ...parked, x: Math.sin(a) * 30, z: Math.cos(a) * 30, vx: 12 };
    };
    // Until there are two of them, so that the hunt goes on without the first one
    const [first, second] = police.chasers;
    let now = 0;
    for (; now < 60 && !(now > 12 && first.visible && second.visible); now += DT)
      police.update(DT, now, circle(now), around);
    expect(first.visible && second.visible).toBe(true);
    // As if it stood behind a wall
    first.place(130, 130, 0);
    let gone = 0;
    for (let t = now; t < now + 20 && (!gone || !first.visible); t += DT) {
      if (first.visible) first.speed = 0;
      police.update(DT, t, circle(t), around);
      if (!first.visible) gone += DT;
    }
    expect(gone).toBeGreaterThan(10);
  });
  it('decides who goes to the front when the player is slow, and not a minute earlier', () => {
    const police = new Police(),
      at = (z: number, v: number): PlayerBody => ({ ...parked, x: 0, z, vz: v });
    police.help(2, 0.01);
    const free = { ...around, obstacles: new Colliders() },
      [a, b] = police.chasers;
    police.update(DT, 0, at(0, 25), free);
    const put = (c: PoliceCar, z: number, speed: number) => {
      c.place(2, z, 0);
      c.speed = speed;
      c.visible = true;
    };
    put(a, 9, 25);
    put(b, -9, 25);
    for (const t of [0.1, 0.12, 0.14]) police.update(DT, t, at(0, 25), free);
    // A minute later they have changed places, and the player brakes.
    put(a, -9, 4);
    put(b, 9, 4);
    for (let t = 0.2; t < 1; t += DT) police.update(DT, t, at(t * 4, 4), free);
    const { places } = police as unknown as { places: Map<PoliceCar, string> };
    expect([places.get(a), places.get(b)]).toEqual(['left', 'front']);
  });
  it('is no crowd of ghosts: police cars do not drive through each other', () => {
    const police = new Police(),
      round = (t: number): PlayerBody => {
        const a = t * 0.35;
        return {
          ...parked,
          x: Math.sin(a) * 26,
          z: Math.cos(a) * 26,
          vx: Math.cos(a) * 9,
          vz: -Math.sin(a) * 9,
          yaw: a + Math.PI / 2,
        };
      };
    police.startHunt(300);
    police.help(3, 0.1);
    let worst = 0,
      together = 0;
    for (let t = 0; t < 90; t += DT) {
      police.update(DT, t, round(t), { ...around, obstacles: new Colliders() });
      const cars = police.chasers.filter((c) => c.visible);
      cars.forEach((a, i) => {
        for (const b of cars.slice(i + 1)) {
          if (Math.hypot(a.x - b.x, a.z - b.z) < 7) together += DT;
          worst = Math.max(worst, inside(a, b));
        }
      });
    }
    expect(together).toBeGreaterThan(5);
    expect(worst).toBeLessThan(0.7);
  });
  it('never comes out of nowhere right beside the player', () => {
    for (let k = 0; k < 10; k++) {
      const police = new Police();
      police.startHunt(60);
      play(police, 10, () => parked, 'back');
      // There are crossings 32 and 40 m away.
      expect(Math.hypot(police.chasers[0].x - parked.x, police.chasers[0].z - parked.z)).toBeGreaterThan(69);
    }
  });
  it('brings more cars with time', () => {
    const count = (police: Police, seconds: number) => {
      let most = 0;
      for (let t = 0; t < seconds; t += DT) {
        // Fast enough not to be caught, and never far away
        const a = t * 0.4;
        police.update(DT, t, { ...parked, x: Math.sin(a) * 30, z: Math.cos(a) * 30, vx: 12 }, around);
        most = Math.max(most, police.chasers.filter((c) => c.visible).length);
      }
      return most;
    };
    const hunt = new Police();
    hunt.startHunt(300);
    expect([count(hunt, 15), count(hunt, 30), count(hunt, 40)]).toEqual([1, 2, 3]);
  });
  it('never begins by itself, however fast somebody drives', () => {
    const police = new Police(),
      fast = (t: number): PlayerBody => ({ ...parked, z: -200 + ((t * 45) % 400), vz: 45 });
    expect(play(police, 60, fast)).toEqual([]);
    expect(police.active || police.chasers.some((c) => c.visible)).toBe(false);
    // Nor after one that was won
    police.startHunt(10);
    play(police, 11, ghost);
    expect(play(police, 60, fast)).toEqual([]);
  });
  it('ends with the police beside the car, and then they drive away', () => {
    const police = new Police();
    police.startHunt(300);
    expect(play(police, 100, () => parked, 'caught').at(-1)?.[0]).toBe('caught');
    expect(police.arrest).toBeDefined();
    const shown = () => police.chasers.filter((c) => c.visible).length;
    let stood = 0,
      gone = 0,
      nearest = Infinity;
    for (let t = 0; t < 14; t += DT) {
      expect(police.update(DT, 100 + t, parked, around)).toBeUndefined();
      if (police.arrest) {
        stood += DT;
        expect(police.active).toBe(true);
        expect(shown()).toBeGreaterThan(0);
        nearest = Math.min(nearest, police.nearest);
      } else if (shown()) gone += DT;
    }
    expect(stood).toBeGreaterThan(1.4);
    expect(stood).toBeLessThan(6.5);
    expect(nearest).toBeLessThan(9);
    // They are seen driving away, and then they are not there any more.
    expect(gone).toBeGreaterThan(2);
    expect(police.active).toBe(false);
    expect(shown()).toBe(0);
  });
  it('is over in the water, and at once when something else begins', () => {
    for (const end of ['fishOut', 'stop'] as const) {
      const police = new Police();
      police.startHunt(60);
      play(police, 8, (t) => ({ ...parked, z: t * 12, vz: 12 }));
      expect(police.nearest).toBeLessThan(900);
      const hunt = police[end]();
      expect(police.active || police.hunt).toBeFalsy();
      if (end === 'fishOut') expect((hunt as { total: number }).total).toBe(60);
      else expect(police.chasers.some((c) => c.visible)).toBe(false);
    }
  });
});

describe('five levels', () => {
  /** Along the main street at 90 km/h and back again at its end, never slow enough to be caught. */
  const driver = (t: number): PlayerBody => {
    const long = 420,
      way = (t * 25) % (long * 2),
      there = way < long;
    return {
      ...parked,
      x: there ? roadAt(3) - LANE : roadAt(3) + LANE,
      z: (there ? way : long * 2 - way) - long / 2,
      vz: there ? 25 : -25,
      yaw: there ? 0 : Math.PI,
    };
  };
  const at = (level: number) => LEVELS[level - 1].from + 1;

  it('bring more with every star, and begin as gently as ever', () => {
    expect([0, 17, 18, 60, 150, 270, 5000].map(levelAt)).toEqual([1, 1, 2, 3, 4, 5, 5]);
    expect(starsOf(3)).toBe('★★★☆☆');
    LEVELS.slice(1).forEach((level, i) => {
      const before = LEVELS[i];
      expect(level.cars).toBeGreaterThanOrEqual(before.cars);
      expect(level.eager).toBeGreaterThanOrEqual(before.eager);
      expect(level.pays).toBeGreaterThan(before.pays);
      expect(level.surprise ?? 99).toBeLessThan(before.surprise ?? 100);
    });
  });
  it('tell of each new star once, also when a chase begins in the middle', () => {
    const police = new Police(),
      told: number[] = [];
    police.startHunt(600, 0.1, 50);
    for (let t = 0; t < 230; t += DT) {
      police.update(DT, t, ghost(t), around);
      if (police.news.splice(0).includes('level')) told.push(police.level);
    }
    expect(told).toEqual([3, 4, 5]);
  });
  it('put something on the road ahead from the third star on, and never where nobody could see it in time', () => {
    for (const [level, wants] of [
      [2, []],
      [3, ['cars']],
      [4, ['cars', 'spikes']],
    ] as const) {
      const police = new Police(),
        seen = new Set<string>();
      // It stays at this level: what counts is what belongs to it.
      for (let t = 0; t < 200; t += DT) {
        if (!police.hunt) police.startHunt(Number.POSITIVE_INFINITY, 0.01, at(level));
        police.hunt!.since = at(level);
        const p = driver(t);
        police.update(DT, t, p, around);
        for (const what of police.news.splice(0)) {
          if (what !== 'cars' && what !== 'spikes') continue;
          seen.add(what);
          const spots =
            what === 'cars' ? police.block.cars.filter((c) => c.visible) : [police.block.spikes.mesh.position];
          expect(spots.length).toBeGreaterThan(0);
          for (const { x, z } of spots) {
            expect(Math.hypot(x - p.x, z - p.z)).toBeGreaterThan(90);
            expect((x - p.x) * p.vx + (z - p.z) * p.vz).toBeGreaterThan(0);
          }
        }
      }
      expect([...seen].sort(), `level ${level}`).toEqual([...wants]);
    }
  });
  it('always leave a way past the cars on the road, wherever they stand', () => {
    const block = new RoadBlock(),
      widest = Math.max(...CAR_SPECS.map((c) => c.width)),
      kinds = new Set<string>();
    for (const edge of NETWORK.edges)
      for (const from of [20, edge.length / 2]) {
        const a = NETWORK.along(edge, from),
          p = { ...parked, x: a.x, y: a.y, z: a.z, vx: a.dx * 20, vz: a.dz * 20, yaw: Math.atan2(a.dx, a.dz) },
          spot = roadAhead(p, 'cars');
        if (!spot || !block.set('cars', p)) continue;
        kinds.add(spot.edge.road?.kind ?? 'city');
        // Across the road: how much of it is covered from side to side
        const ends = block.cars
            .filter((c) => c.visible)
            .flatMap((c) =>
              [-1, 1].map((s) => (c.x - spot.x) * spot.dz - (c.z - spot.z) * spot.dx + (s * c.spec.length) / 2),
            ),
          { half } = spot.edge,
          free = Math.max(Math.min(...ends) + half, half - Math.max(...ends));
        expect(free, spot.edge.name).toBeGreaterThan(widest + 0.9);
        block.clear();
      }
    expect(kinds.size).toBeGreaterThan(2);
  });
  it('put spikes also on narrow roads, and a road block only on the road that the player is on', () => {
    const block = new RoadBlock(),
      narrow = NETWORK.edges.filter((e) => e.road && e.half * 2 < 8.7 && e.length > 340);
    expect(narrow.length).toBeGreaterThan(0);
    const laid = new Set<unknown>();
    for (const edge of NETWORK.edges) {
      for (let s = 20; narrow.includes(edge) && s < edge.length - 200 && !laid.has(edge); s += 40) {
        const a = NETWORK.along(edge, s);
        if (block.set('spikes', { ...parked, x: a.x, y: a.y, z: a.z, vx: a.dx * 20, vz: a.dz * 20 })) laid.add(edge);
        block.clear();
      }
      const a = NETWORK.along(edge, 20),
        p = { ...parked, x: a.x, y: a.y, z: a.z, vx: a.dx * 20, vz: a.dz * 20, yaw: Math.atan2(a.dx, a.dz) };
      const spot = roadAhead(p, 'cars');
      if (!spot) continue;
      const way = pathLength(route(p, spot, { x: a.dx, z: a.dz }));
      expect(way / Math.hypot(spot.x - p.x, spot.z - p.z), `${edge.name} to ${spot.edge.name}`).toBeLessThan(1.3);
    }
    expect(laid.size).toBe(narrow.length);
  });
  it('let colleagues through the gap of a road block, also to somebody whom they have, and on the way home', () => {
    for (const then of ['caught', 'home'] as const) {
      const police = new Police(),
        p = { ...parked, x: roadAt(3) - LANE, z: -150, vz: 20 };
      police.startHunt(300, 0.01);
      police.update(DT, 0, p, around);
      police.update(DT, 0, p, around);
      expect(police.block.set('cars', p)).toBe(true);
      const [spot] = police.block.cars,
        from = police.block.cars.map(({ x, z }) => [x, z]),
        [c] = police.chasers,
        // Either they come to somebody behind it, or they leave somebody in front of it.
        stands = { ...parked, vz: 2, x: p.x, z: then === 'caught' ? spot.z + 20 : spot.z - 24 };
      for (const o of police.chasers) o.visible = false;
      c.place(spot.x, spot.z - 16, 0);
      c.visible = true;
      if (then === 'home') police.sendHome();
      else Object.assign(police, { arrest: { since: 0, stood: 0 }, hunt: undefined });
      let past = false;
      for (let t = 0; t < 5; t += DT) {
        police.update(DT, t, stands, around);
        past ||= c.z > spot.z + 4;
      }
      expect(past, then).toBe(true);
      police.block.cars.forEach(({ x, z }, i) => {
        expect(Math.hypot(x - from[i][0], z - from[i][1]), then).toBeLessThan(0.5);
      });
    }
  });
  it('switch off the light of the helicopter on its way home, also on the computers of friends', () => {
    const crew = new Helicopter(),
      seen = new Helicopter(),
      shines = (h: Helicopter) => [h.visible, h.shines];
    crew.arrive(driver(0));
    crew.update(DT, 0, driver(0), 0, false);
    seen.follow(crew.news, 0, DT, 0);
    expect([shines(crew), shines(seen)]).toEqual([
      [true, true],
      [true, true],
    ]);
    crew.flyHome();
    crew.update(DT, 0, driver(0), 0, false);
    const message = { kind: 'police', t: 1, howls: false, cars: [], spikes: [], flyer: crew.news };
    expect(readMessage(JSON.parse(JSON.stringify(message)))).toMatchObject({ flyer: crew.news });
    seen.follow(crew.news, 0, DT, 0);
    expect([shines(crew), shines(seen)]).toEqual([
      [true, false],
      [true, false],
    ]);
    crew.arrive(driver(0));
    seen.follow(crew.news, 0, DT, 0);
    expect(seen.shines).toBe(true);
  });
  it('make the tyres flat only for who drives over the spikes', () => {
    const spikes = new Spikes(),
      over = (x: number, y = 0, reverse = false) => {
        spikes.lay([]);
        spikes.lay([0, 0, 0, 0]);
        let n = 0;
        for (let i = -10; i <= 10; i++) if (spikes.crossed({ ...parked, x, y, z: reverse ? -i : i })) n++;
        return n;
      };
    expect([over(0), over(2.5), over(0, 0, true)]).toEqual([1, 1, 1]);
    // Beside it, in the air, and when there are none
    expect([over(5), over(0, 1.5)]).toEqual([0, 0]);
    spikes.lay([]);
    expect(spikes.crossed(parked)).toBe(false);
  });
  it('see somebody from the air, and not under a roof', () => {
    const fly = (roofed: boolean) => {
      const crew = new Helicopter();
      crew.arrive(driver(0));
      let known = 0;
      for (let t = 0; t < 60; t += DT) if (crew.update(DT, t, driver(t), 0, roofed && t > 20) && t > 30) known += DT;
      return known;
    };
    expect(fly(false)).toBeGreaterThan(25);
    expect(fly(true)).toBe(0);
  });
  it('are all gone when it is over', () => {
    const police = new Police();
    police.startHunt(Number.POSITIVE_INFINITY, 0.01, at(5));
    for (let t = 0; t < 20; t += DT) police.update(DT, t, driver(t), around);
    expect(police.helicopter.visible).toBe(true);
    police.stop();
    expect(police.anything).toBe(false);
    expect(police.news).toEqual([]);
  });
  it('belong to a game with others only when the players have chosen them', () => {
    const police = new Police();
    police.help(2, 0.01);
    police.hunt!.since = 400;
    expect(police.level).toBe(2);
    for (let t = 0; t < 30; t += DT) police.update(DT, t, driver(t), around);
    expect(police.helicopter.visible || police.block.there).toBe(false);
    police.help(BY_LEVEL, 0.01, { since: 400 });
    expect(police.level).toBe(5);
    for (let t = 0; t < 30; t += DT) police.update(DT, t, driver(t), around);
    expect(police.helicopter.visible).toBe(true);
  });
  it('catch somebody of a gang, also in the water, and the chase can go on afterwards', () => {
    const police = new Police();
    police.help(BY_LEVEL, 0.01, { stops: true });
    play(police, 100, () => parked, 'caught');
    expect(police.arrest).toBeDefined();
    police.help(BY_LEVEL, 0.01, { stops: true, since: 100 });
    expect([police.arrest, police.level]).toEqual([undefined, 3]);
    expect(police.fishOut()).toBeUndefined();
    expect(police.arrest).toBeDefined();
  });
  it('also stop somebody of a gang who hides in one place, and then a friend is needed', () => {
    const police = new Police(),
      hidden = { ...parked, x: 0, z: 0, y: 500 };
    police.help(BY_LEVEL, 0.01, { stops: true });
    let stopped = false;
    for (let t = 0; t < 60 && !stopped; t += DT) {
      police.update(DT, t, hidden, around);
      stopped = !!police.arrest;
    }
    expect(stopped).toBe(true);
  });
  it('keep their helicopter flying while they have lost somebody, or have caught them, and then it flies home', () => {
    const police = new Police(),
      { helicopter } = police;
    let t = 0;
    /** The longest time for which it hung in the air without moving at all. */
    const still = (seconds: number, player: (t: number) => PlayerBody, each = () => {}) => {
      let longest = 0,
        now = 0;
      for (const end = t + seconds; t < end; t += DT) {
        if (!helicopter.visible) continue;
        const { x, y, z } = helicopter;
        each();
        police.update(DT, t, player(t), around);
        now = Math.hypot(helicopter.x - x, helicopter.y - y, helicopter.z - z) < 1e-6 ? now + DT : 0;
        longest = Math.max(longest, now);
      }
      return longest;
    };
    police.startHunt(Number.POSITIVE_INFINITY, 0.01, at(5));
    for (; t < 10; t += DT) police.update(DT, t, driver(t), around);
    const nobody = () => {
      for (const c of police.chasers) c.visible = false;
    };
    expect(still(3, driver, nobody)).toBeLessThan(0.1);
    const here = { ...driver(t), vx: 0, vz: 0 };
    while (!police.arrest && t < 200) still(1, () => here);
    expect(police.arrest).toBeDefined();
    expect(still(4, () => here)).toBeLessThan(0.1);
    expect(still(40, () => here)).toBeLessThan(0.1);
    expect(helicopter.visible).toBe(false);
  });
  it('go through the gap of their own road block, and not through the cars', () => {
    let close = 0,
      passed = 0;
    for (let n = 0; n < 6; n++) {
      const police = new Police();
      police.startHunt(Number.POSITIVE_INFINITY, 0.01, at(2));
      const start = { ...parked, x: roadAt(3) - LANE, z: -200 };
      for (let t = 0; t < 5; t += DT) police.update(DT, t, { ...start, vz: 16, z: -200 + t * 16 }, around);
      const p = { ...start, z: -120, vz: 16 };
      expect(police.callBlock(p)).toBe(true);
      const [a, b] = police.block.cars,
        gap = a.x + b.x > roadAt(3) * 2 ? roadAt(3) - 5.1 : roadAt(3) + 5.1,
        [chaser] = police.chasers;
      chaser.place(p.x, p.z - 14, 0, 0);
      chaser.visible = true;
      for (let t = 5; t < 25; t += DT) {
        p.z += p.vz * DT;
        p.x += Math.max(-3, Math.min(3, gap - p.x)) * DT;
        if (!police.block.there) break;
        const before = chaser.z;
        police.update(DT, t, p, around);
        for (const c of police.block.cars) {
          if (!c.visible) continue;
          // Nearer than half a car to the long axis of the one that stands there: inside of it
          const along = Math.max(-1.6, Math.min(1.6, chaser.x - c.x));
          if (Math.hypot(chaser.x - c.x - along, chaser.z - c.z) < 1.1) close++;
          if (before < c.z && chaser.z >= c.z) passed++;
        }
      }
    }
    expect(passed, 'somebody drove past it').toBeGreaterThan(3);
    expect(close, 'moments in which one was inside of another').toBe(0);
  });
  it('wait before they send another road block to whoever asks', () => {
    const police = new Police(),
      p = driver(1);
    expect(police.callBlock(p)).toBe(true);
    police.block.clear();
    expect(police.callBlock(p)).toBe(false);
    for (let t = 0; t < 21; t += DT) police.update(DT, t, p, around);
    expect(police.callBlock(p)).toBe(true);
  });
});

describe('whoever gives up', () => {
  const system = (seconds: number, minutes?: number, end: 'giveUp' | 'leave' = 'giveUp') => {
    const save = newSave(),
      silent = new Proxy({}, { get: () => () => {} }),
      chase = new PoliceSystem(
        { save, sound: silent, hud: silent, stage: { scene: new Group() }, store: () => {} } as never,
        { repairAtOnce: () => {} } as never,
        () => [],
        undefined,
      ),
      { money } = save;
    chase.startHunt(minutes);
    chase.police.hunt!.since = seconds;
    chase[end]();
    return [save.money - money, save.stats.longestRun, save.stats.caught];
  };
  it('keeps what a chase without an end has brought so far, and nobody was caught', () => {
    expect(system(700.4)).toEqual([runReward(700.4), 700, 0]);
  });
  it('keeps it as well when something else begins, such as the game of a friend', () => {
    expect(system(700.4, undefined, 'leave')).toEqual([runReward(700.4), 700, 0]);
    expect(system(100, 5, 'leave')).toEqual([0, 0, 0]);
  });
  it('gets nothing for one against the clock', () => {
    expect(system(100, 5)).toEqual([0, 0, 0]);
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
  it('pays for a chase without an end, but less than for one that can be lost', () => {
    expect(runReward(20)).toBe(0);
    for (const m of HUNT_MINUTES) {
      expect(runReward(m * 60)).toBeLessThan(huntReward(m));
      expect(runReward(m * 60)).toBeGreaterThan(comfort(m * 60));
    }
  });
});
