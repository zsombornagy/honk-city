import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { carSpec } from '../src/vehicles/catalog';
import type { MovingBody } from '../src/world/motion';
import { Errand, STAYS } from '../src/world/parking';
import { People } from '../src/world/people';
import { BLOCKS, CITY_HALF, makeLayout, PITCH, ROAD_HALF, roadAt } from '../src/world/plan';
import { paintAt } from '../src/world/plan/crossings';
import { Traffic } from '../src/world/traffic';
import { Round, Zebras } from '../src/world/zebras';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    body = new Group();
    constructor(readonly spec: unknown) {}
    repair() {}
    update() {}
  },
}));

const DT = 1 / 30;
const far: MovingBody = { x: 9999, y: 0, z: 9999, vx: 0, vz: 0, r: 1 };
/** Metres from the middle of the nearest street of this direction. */
const offStreet = (v: number) => Math.min(...Array.from({ length: BLOCKS + 1 }, (_, i) => Math.abs(v - roadAt(i))));
const onStreet = (p: { x: number; z: number }) =>
  Math.min(offStreet(p.x), offStreet(p.z)) < ROAD_HALF - 0.01 && Math.abs(p.x) < CITY_HALF && Math.abs(p.z) < CITY_HALF;

describe('somebody who walks around two blocks', () => {
  const rounds = new Zebras(40).rounds;
  it('comes back to where they began, and never jumps', () => {
    for (const r of rounds) {
      let last = r.at(r.metres(0));
      for (let t = 0; t <= r.lasts; t += 0.1) {
        const p = r.at(r.metres(t));
        expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(0.3);
        last = p;
      }
      const again = r.at(r.metres(r.lasts));
      expect(Math.hypot(again.x - r.at(r.metres(0)).x, again.z - r.at(r.metres(0)).z)).toBeLessThan(0.01);
    }
  });
  it('looks the way they go', () => {
    for (const r of rounds)
      for (let t = 0; t < r.lasts; t += 1.3) {
        const [p, q] = [r.at(r.metres(t)), r.at(r.metres(t + 0.2))],
          d = Math.hypot(q.x - p.x, q.z - p.z);
        // Not at a corner, and not at a kerb
        if (d < 0.1 || q.yaw !== p.yaw) continue;
        expect(((q.x - p.x) * Math.sin(p.yaw) + (q.z - p.z) * Math.cos(p.yaw)) / d).toBeCloseTo(1, 3);
      }
  });
  it('is on the street only where a zebra is painted, and has looked before', () => {
    let over = 0;
    for (const r of rounds) {
      let looked = 0;
      for (let t = 0; t < r.lasts * 2; t += 0.1) {
        const p = r.at(r.metres(t)),
          now = r.zebra(t);
        if (now?.looks) looked += 0.1;
        if (!onStreet(p)) continue;
        over++;
        expect(now?.looks).toBe(false);
        if (t > r.lasts) expect(looked).toBeGreaterThan(2.8);
        const { at, to } = now!.zebra,
          ns = at[0] === to[0],
          [road, along] = ns ? [at[0], p.z] : [at[1], p.x],
          [from, end] = ns ? [at[1], to[1]] : [at[0], to[0]],
          towards = (from > end ? 1 : -1) as 1 | -1;
        // Over the paint: nine metres and a half from the middle of the crossing
        expect(Math.abs(Math.abs(along - roadAt(from)) - 9.5)).toBeLessThan(1.3);
        expect(paintAt(ns, road, Math.min(from, end), towards).zebra).toBe(true);
        // `off` is where they are: metres from the middle of the street
        expect(now!.off).toBeCloseTo((ns ? p.x : p.z) - roadAt(road), 1);
      }
    }
    expect(over).toBeGreaterThan(1000);
  });
  it('is at the same place for everybody who counts the same seconds', () => {
    const [a, b] = [new Zebras(24), new Zebras(24)];
    a.update(77);
    a.update(500.25);
    b.update(500.25);
    expect(a.rounds.map((r) => r.at(r.metres(a.time)))).toEqual(b.rounds.map((r) => r.at(r.metres(b.time))));
  });
});

describe('cars at a zebra', () => {
  /** Ten minutes of traffic. */
  const city = (people: number) => {
    const zebras = new Zebras(people),
      traffic = new Traffic(16, zebras),
      waits = new Map<number, number>();
    let close = 99,
      metres = 0,
      longest = 0,
      honks = 0;
    traffic.onHonk = () => honks++;
    for (let t = 0; t < 600; t += DT) {
      zebras.update(t);
      const was = traffic.cars.map(({ x, z }) => ({ x, z }));
      traffic.update(DT, t, far);
      const walkers = zebras.rounds.filter((r) => r.zebra(t)?.looks === false).map((r) => r.at(r.metres(t)));
      traffic.cars.forEach((c, i) => {
        metres += Math.hypot(c.x - was[i].x, c.z - was[i].z);
        const wait = c.speed < 0.5 ? (waits.get(i) ?? 0) + DT : 0;
        waits.set(i, wait);
        longest = Math.max(longest, wait);
        if (c.speed < 1) return;
        for (const p of walkers) {
          // From the nearest place of the car's outline
          const ahead = (p.x - c.x) * Math.sin(c.yaw) + (p.z - c.z) * Math.cos(c.yaw),
            aside = (p.x - c.x) * Math.cos(c.yaw) - (p.z - c.z) * Math.sin(c.yaw),
            half = c.mesh.spec.length / 2;
          close = Math.min(close, Math.hypot(Math.max(0, Math.abs(ahead) - half), Math.max(0, Math.abs(aside) - 0.95)));
        }
      });
    }
    return { close, metres, longest, honks };
  };
  const quiet = city(0),
    busy = city(24);
  it('never drive into anybody', () => {
    expect(busy.close).toBeGreaterThan(0.8);
  });
  it('still get on, and nobody stands there for ever', () => {
    expect(busy.metres).toBeGreaterThan(quiet.metres * 0.6);
    expect(busy.longest).toBeLessThan(40);
  });
});
it('has as much room between two streets as the rounds think', () => {
  const r = new Round(0, 0, true, 1.4, 0);
  expect(r.length).toBeCloseTo(4 * (29 - 1.7) * 2 + PITCH * 2, 5);
});

describe('people whose place the clock tells', () => {
  const layout = makeLayout(),
    at = (x: number, z: number): MovingBody => ({ x, y: 0, z, vx: 0, vz: 0, r: 1 }),
    make = (zebras: Zebras, errands: readonly Errand[] = []) =>
      new People(layout, 44, { height: () => 0 }, () => undefined, zebras, errands),
    listOf = (people: People) =>
      (
        people as unknown as {
          list: { round?: unknown; x: number; z: number; floor: number; state: string; dog?: unknown }[];
        }
      ).list;
  it('hurry back on foot while somebody looks, and are in their place at once when nobody does', () => {
    const zebras = new Zebras(4),
      people = make(zebras),
      who = listOf(people).find((p) => p.round === zebras.rounds[0])!;
    zebras.update(0);
    people.update(DT, 0, at(who.x + 5, who.z + 5));
    // After a long flight
    who.x += 40;
    let last = { x: who.x, z: who.z };
    for (let t = DT; t < 2; t += DT) {
      zebras.update(t);
      people.update(DT, t, at(last.x + 5, last.z + 5));
      expect(Math.hypot(who.x - last.x, who.z - last.z)).toBeLessThan(0.3);
      last = { x: who.x, z: who.z };
    }
    people.update(DT, 2, at(who.x + 300, who.z));
    const [round] = zebras.rounds,
      place = round.at(round.metres(zebras.time));
    expect(Math.hypot(who.x - place.x, who.z - place.z)).toBeLessThan(1);
  });
  it('come back to their car also when the player is at the other end of the world', () => {
    const car = {
        x: 0,
        y: 0,
        z: 5.85,
        yaw: Math.PI / 2,
        parks: 10 as number | undefined,
        mesh: { spec: carSpec('bean') },
      },
      errand = new Errand(car),
      people = make(new Zebras(0), [errand]),
      who = listOf(people).find((p) => p.round === errand)!;
    for (let t = 0; t < 2; t += DT) people.update(DT, t, at(5, 12));
    car.parks = STAYS - 1.6;
    for (let t = 0; t < 1; t += DT) people.update(DT, t, at(5000, 12));
    expect(errand.late).toBe(false);
    expect(Math.hypot(who.x - car.x, who.z - car.z)).toBeLessThan(4);
  });
  it('have no dog that would be alone when they sit in their car', () => {
    const cars = Array.from({ length: 30 }, () => ({ x: 0, y: 0, z: 0, yaw: 0, mesh: { spec: carSpec('bean') } })),
      people = make(
        new Zebras(0),
        cars.map((c) => new Errand(c)),
      );
    expect(listOf(people).filter((p) => p.dog && p.round)).toEqual([]);
  });
});
