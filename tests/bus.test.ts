import { describe, expect, it } from 'vitest';
import { BusLine, FARE, SEATS } from '../src/rules/busLine';
import { makeColliders } from '../src/world/colliders';
import type { MovingBody } from '../src/world/motion';
import { People } from '../src/world/people';
import { BLOCK_HALF, makeLayout, roadAt } from '../src/world/plan';

const DT = 1 / 30,
  layout = makeLayout(),
  stops = layout.props.filter((p) => p.kind === 'shelter'),
  obstacles = makeColliders(layout);

describe('bus stops', () => {
  it('are all over the city, at the kerb, and nothing else stands there', () => {
    expect(stops.length).toBeGreaterThan(7);
    for (const s of stops) {
      const block = layout.blocks.find((b) => Math.abs(b.x - s.x) < BLOCK_HALF && Math.abs(b.z - s.z) < BLOCK_HALF)!;
      expect(block).toBeDefined();
      // It looks at the street, and that is near: a few metres in front of it
      const x = s.x + Math.sin(s.yaw) * 7.3,
        z = s.z + Math.cos(s.yaw) * 7.3,
        off = Math.min(
          ...Array.from({ length: 7 }, (_, i) => Math.min(Math.abs(x - roadAt(i)), Math.abs(z - roadAt(i)))),
        );
      expect(off).toBeLessThan(4);
      for (const aside of [-1.7, 0, 1.7])
        expect(obstacles.hit(s.x + Math.cos(s.yaw) * aside, s.z - Math.sin(s.yaw) * aside, 0.5, 1)).toBeUndefined();
    }
  });
});

/** Stands somewhere for some seconds. */
const stand = (line: BusLine, stop: number | undefined, waiting: number, seconds = 20) => {
  const seen = { in: 0, out: 0, coins: 0 };
  for (let t = 0; t < seconds; t += DT) {
    const news = line.update(DT, stop, waiting - seen.in);
    if (news) {
      seen[news.kind] += news.people;
      seen.coins += news.coins;
    }
  }
  return seen;
};
describe('the bus line', () => {
  it('pays for everybody who gets out at another stop, and for nobody who stays', () => {
    const line = new BusLine();
    expect(stand(line, 0, 3)).toEqual({ in: 3, out: 0, coins: 0 });
    // Around the block and back to the same stop: nobody wanted to go there.
    stand(line, undefined, 0);
    expect(stand(line, 0, 0)).toEqual({ in: 0, out: 0, coins: 0 });
    expect(stand(line, 1, 2)).toEqual({ in: 2, out: 3, coins: 3 * FARE });
    expect(line.riders).toEqual([1, 1]);
  });
  it('has so many seats and no more, and they get in one after the other', () => {
    const line = new BusLine();
    expect(stand(line, 0, 99, 1).in).toBeLessThan(4);
    stand(line, 0, 99);
    expect(line.riders).toHaveLength(SEATS);
  });
});

describe('people at a bus stop', () => {
  const nobody: MovingBody = { x: stops[0].x + 9, y: 0, z: stops[0].z + 9, vx: 0, vz: 0, r: 1 },
    make = () => new People(layout, 8, { height: () => 0 }, (x, z, r, y) => obstacles.hit(x, z, r, y)),
    wait = (people: People, seconds: number, at = nobody) => {
      for (let t = 0; t < seconds; t += DT) people.update(DT, t, at);
    },
    visible = (people: People) =>
      (people as unknown as { list: { busStop?: number; bus?: string; x: number; z: number }[] }).list.filter(
        (p) => p.busStop === 0,
      );
  it('go back when the bus drives off without them, and nobody pays', () => {
    const people = make(),
      { passengers } = people,
      door = { x: stops[0].x + Math.sin(stops[0].yaw) * 6, z: stops[0].z + Math.cos(stops[0].yaw) * 6 };
    wait(people, 1);
    const count = passengers.waiting(0),
      homes = visible(people).map(({ x, z }) => ({ x, z }));
    for (let i = 0; i < count; i++) passengers.board(0, door);
    wait(people, 0.4);
    expect(passengers.missed()).toBe(count);
    for (let t = 0; t < 8; t += DT) {
      const before = visible(people).map(({ x, z }) => ({ x, z }));
      people.update(DT, t, nobody);
      visible(people).forEach((p, i) => expect(Math.hypot(p.x - before[i].x, p.z - before[i].z)).toBeLessThan(0.2));
    }
    visible(people).forEach((p, i) => expect(Math.hypot(p.x - homes[i].x, p.z - homes[i].z)).toBeLessThan(0.6));
    expect(passengers.waiting(0)).toBe(count);
    const line = new BusLine();
    stand(line, 0, 3);
    line.missed(2);
    expect(line.riders).toEqual([0]);
  });
  it('sit as high as before when the bus is given up, and nobody goes on helping them', () => {
    const people = make(),
      { passengers } = people,
      list = (people as unknown as { list: Record<string, unknown>[] }).list,
      who = list.find((p) => p.busStop === 0 && p.seat)!,
      other = list.find((p) => p.busStop === undefined && !p.seat)!,
      { floor } = who;
    wait(people, 1);
    for (let i = passengers.waiting(0); i; i--) passengers.board(0, { x: nobody.x - 3, z: nobody.z - 3 });
    wait(people, 8);
    Object.assign(who, { floor: -0.3, state: 'flat', helper: other });
    other.helps = who;
    passengers.goHome();
    expect(who.floor).toBe(floor);
    expect([who.helper, other.helps]).toEqual([undefined, undefined]);
  });
  it('wait there, walk to the door, get out at another stop, and are at home again when nobody looks', () => {
    const people = make(),
      { passengers } = people,
      door = { x: stops[0].x + Math.sin(stops[0].yaw) * 6, z: stops[0].z + Math.cos(stops[0].yaw) * 6 };
    wait(people, 1);
    const count = passengers.waiting(0);
    expect(count).toBeGreaterThan(1);
    const homes = visible(people).map(({ x, z }) => ({ x, z }));
    for (let i = 0; i < count; i++) passengers.board(0, door);
    expect(passengers.waiting(0)).toBe(0);
    wait(people, 8);
    expect(visible(people).map((p) => p.bus)).toEqual(homes.map(() => 'rides'));
    // Out at the next one
    const there = stops[1];
    passengers.alight(count, { x: there.x + 3, y: 0, z: there.z + 3 }, () => there);
    wait(people, 6, { ...nobody, x: there.x + 9, z: there.z });
    for (const p of visible(people)) expect(Math.hypot(p.x - there.x, p.z - there.z)).toBeLessThan(1);
    // Nobody waits twice.
    expect(passengers.waiting(0)).toBe(0);
    wait(people, 1, { ...nobody, x: 900, z: 900 });
    visible(people).forEach((p, i) => expect(Math.hypot(p.x - homes[i].x, p.z - homes[i].z)).toBeLessThan(1.2));
    expect(passengers.waiting(0)).toBe(count);
  });
});
