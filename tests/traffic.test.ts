import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { wrapAngle } from '../src/core/math';
import { PoliceCar } from '../src/game/pursuit/policeCar';
import { Colliders } from '../src/world/colliders';
import { Driver } from '../src/world/driver';
import { LANE, roadAt } from '../src/world/plan';
import { Traffic } from '../src/world/traffic';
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

const DT = 1 / 60;
const seen = ({ x, y, z, yaw, mesh }: Driver) => ({ x, y, z, yaw, spec: mesh.spec });
/** How deep any two cars are in each other, in metres. */
const deepest = (cars: readonly Driver[]) =>
  cars.reduce((worst, a, i) => Math.max(worst, ...cars.slice(i + 1).map((b) => inside(seen(a), seen(b)))), 0);
const nobody = { x: 3000, y: 0, z: 3000, vx: 0, vz: 0, r: 1 };

describe('the traffic of the city', () => {
  it('flows for ten minutes, and nobody drives through anybody', () => {
    const traffic = new Traffic(16);
    let worst = 0,
      metres = 0,
      longest = 0;
    for (let t = 0; t < 600; t += DT) {
      traffic.update(DT, t, nobody);
      worst = Math.max(worst, deepest(traffic.cars));
      for (const c of traffic.cars) {
        metres += (c.speed * DT) / 16;
        longest = Math.max(longest, c.waiting);
      }
    }
    expect(worst).toBeLessThan(0.5);
    expect(metres / 600).toBeGreaterThan(7);
    expect(longest).toBeLessThan(6);
  });
  it('moves as cars do and not as if on rails', () => {
    const traffic = new Traffic(16),
      last = traffic.cars.map(() => ({ v: 0, yaw: 0, x: 0, z: 0 })),
      most = { faster: 0, slower: 0, sideways: 0, dives: 0, leans: 0 };
    for (let t = 0; t < 180; t += DT) {
      traffic.update(DT, t, nobody);
      traffic.cars.forEach((c, i) => {
        const was = last[i],
          v = Math.hypot(c.x - was.x, c.z - was.z) / DT,
          push = (v - was.v) / DT,
          { rotation } = c.mesh.root;
        if (t > 3) {
          most.faster = Math.max(most.faster, push);
          most.slower = Math.max(most.slower, -push);
          most.sideways = Math.max(most.sideways, (Math.abs(wrapAngle(c.yaw - was.yaw)) / DT) * v);
          most.dives = Math.max(most.dives, rotation.x);
          most.leans = Math.max(most.leans, Math.abs(c.mesh.body.rotation.z));
        }
        last[i] = { v, yaw: c.yaw, x: c.x, z: c.z };
      });
    }
    // m/s²: what an engine, brakes and tyres can do. Two cars that are pushed apart are a little quicker.
    expect(most.faster).toBeLessThan(9);
    expect(most.slower).toBeLessThan(16);
    // Calm people: in no bend does the coffee fall over.
    expect(most.sideways).toBeLessThan(7);
    // The nose goes down when they brake, and the body leans in a bend.
    expect(most.dives).toBeGreaterThan(0.01);
    expect(most.leans).toBeGreaterThan(0.02);
  });
  it('stays apart also when somebody bumps cars around all the time', () => {
    const traffic = new Traffic(16);
    let n = 7,
      worst = 0;
    const chance = () => {
      n = (n * 16807) % 2147483647;
      return n / 2147483647;
    };
    for (let t = 0; t < 200; t += DT) {
      if (chance() < 0.02)
        traffic.cars[Math.floor(chance() * 16)].pushAside([chance() * 16 - 8, chance() * 16 - 8, chance() * 4 - 2]);
      traffic.update(DT, t, nobody);
      worst = Math.max(worst, deepest(traffic.cars));
    }
    expect(worst).toBeLessThan(1.4);
  });
  it('leaves a crossing free that nobody can reach because somebody parks in front of it', () => {
    const traffic = new Traffic(2),
      [stuck, comes] = traffic.cars as unknown as Record<string, unknown>[],
      // One comes up behind a parked car in front of the crossing (3, 3), and the other one from the side
      parked = { ...nobody, x: roadAt(3) - 16, z: roadAt(3) + LANE };
    Object.assign(stuck, {
      from: [2, 3],
      to: [3, 3],
      next: [4, 3],
      x: parked.x - 40,
      z: parked.z,
      yaw: Math.PI / 2,
      speed: 11,
    });
    Object.assign(comes, {
      from: [3, 4],
      to: [3, 3],
      next: [3, 2],
      x: roadAt(3) + LANE,
      z: roadAt(3) + 68,
      yaw: Math.PI,
      speed: 8,
    });
    let longest = 0,
      stops = false;
    for (let t = 0; t < 9; t += DT) {
      // The player stops in front of it just when it has been its turn.
      stops ||= !!stuck.turn;
      traffic.update(DT, t, stops ? parked : nobody);
      longest = Math.max(longest, comes.waiting as number);
    }
    expect(stuck.speed).toBeLessThan(0.5);
    expect(stops).toBe(true);
    expect(longest).toBeLessThan(0.5);
    expect(comes.z).toBeLessThan(roadAt(3));
  });
  it('says with its indicator where it turns, before it does', () => {
    const traffic = new Traffic(16),
      said = traffic.cars.map((c) => ({ side: 0, since: 0, yaw: c.yaw }));
    let bends = 0;
    for (let t = 0; t < 120; t += DT) {
      traffic.update(DT, t, nobody);
      traffic.cars.forEach((c, i) => {
        const was = said[i];
        if (c.indicates !== was.side) Object.assign(was, { side: c.indicates, since: t, yaw: c.yaw });
        const turned = wrapAngle(c.yaw - was.yaw);
        // Nobody turns without having said so, and at least a second before.
        if (!was.side) expect(Math.abs(turned)).toBeLessThan(0.45);
        else if (Math.abs(turned) > 0.5 && Math.abs(turned) < 0.52) {
          bends++;
          expect(Math.sign(turned)).toBe(was.side);
          expect(t - was.since).toBeGreaterThan(1);
        }
      });
    }
    expect(bends).toBeGreaterThan(20);
  });
  it('has people in a hurry and careful ones, and one sees it', () => {
    const traffic = new Traffic(16),
      metres = traffic.cars.map(() => 0),
      fastest = traffic.cars.map(() => 0);
    for (let t = 0; t < 300; t += DT) {
      traffic.update(DT, t, nobody);
      traffic.cars.forEach((c, i) => {
        metres[i] += c.speed * DT;
        fastest[i] = Math.max(fastest[i], c.speed);
      });
    }
    const of = (list: number[], name: string) => list.filter((_, i) => traffic.cars[i].mood.name === name),
      mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
    expect(of(metres, 'hurried').length).toBeGreaterThan(1);
    expect(of(metres, 'careful').length).toBeGreaterThan(1);
    expect(of(metres, 'calm').length).toBeGreaterThan(6);
    expect(Math.min(...of(fastest, 'hurried'))).toBeGreaterThan(Math.max(...of(fastest, 'careful')) + 2);
    expect(mean(of(metres, 'hurried'))).toBeGreaterThan(mean(of(metres, 'careful')) * 1.1);
  });
  it('honks soon at somebody in the way, later, or never: that depends on who it is', () => {
    const honks = (mood: string) => {
      const traffic = new Traffic(16),
        cars = traffic.cars as unknown as (Driver & Record<string, unknown>)[],
        d = cars.find((c) => c.mood.name === mood)!;
      let at: number | undefined;
      // Everybody else is somewhere else.
      (traffic as unknown as { list: unknown[] }).list = [d];
      Object.assign(d, {
        from: [2, 3],
        to: [3, 3],
        next: [4, 3],
        x: roadAt(3) - 40,
        z: roadAt(3) + LANE,
        yaw: Math.PI / 2,
        speed: 0,
      });
      const parked = { ...nobody, x: roadAt(3) - 30, z: roadAt(3) + LANE };
      let now = 0;
      traffic.onHonk = () => {
        at ??= now;
      };
      for (; now < 12; now += DT) traffic.update(DT, now, parked);
      return at ?? Infinity;
    };
    const [hurried, calm, careful] = ['hurried', 'calm', 'careful'].map(honks);
    expect(hurried).toBeLessThan(calm - 1);
    expect(calm).toBeLessThan(8);
    expect(careful).toBe(Infinity);
  });
  it('does not drive into somebody who has to stop in the middle of a crossing', () => {
    const traffic = new Traffic(2),
      [stands, comes] = traffic.cars as unknown as (Driver & Record<string, unknown>)[],
      // The player stops just behind the crossing (3, 3), so that only the nose of the first one is in the way of the other.
      parked = { ...nobody, x: roadAt(3) + 7.3, z: roadAt(3) + LANE };
    Object.assign(stands, {
      from: [2, 3],
      to: [3, 3],
      next: [4, 3],
      x: roadAt(3) - 30,
      z: parked.z,
      yaw: Math.PI / 2,
      speed: 10,
    });
    Object.assign(comes, {
      from: [3, 4],
      to: [3, 3],
      next: [3, 2],
      x: roadAt(3) + LANE,
      z: roadAt(3) + 62,
      yaw: Math.PI,
      speed: 9,
    });
    let worst = 0;
    for (let t = 0; t < 9; t += DT) {
      traffic.update(DT, t, stands.x > roadAt(3) - 16 ? parked : nobody);
      worst = Math.max(worst, deepest(traffic.cars));
    }
    // It stands on the crossing, and the other one waits in front of it.
    expect(Math.abs(stands.x - roadAt(3))).toBeLessThan(9);
    expect(comes.z).toBeGreaterThan(roadAt(3) + 9);
    expect(worst).toBe(0);
  });
  it('brakes also when a hit has sent it backwards', () => {
    for (const want of [0, 9]) {
      const d = new Driver(0);
      d.speed = -9;
      for (let t = 0; t < 2.5; t += DT) d.drive({ x: 0, z: 60 }, want, DT);
      expect(d.speed).toBeGreaterThan(-0.3);
      expect(d.z).toBeGreaterThan(-12);
      expect(Math.abs(d.yaw)).toBeLessThan(0.2);
    }
  });
  it('lets one of two go first at a crossing, and the other one waits', () => {
    const [a, b] = [new Driver(0), new Driver(1)];
    // One comes along z, the other along x, and both are there at the same moment.
    Object.assign(a, { x: 0, z: -14, yaw: 0, speed: 8 });
    Object.assign(b, { x: 14, z: 0, yaw: -Math.PI / 2, speed: 8 });
    const [first, second] = [a.givesWay(b), b.givesWay(a)];
    expect([first, second].filter((v) => v === Infinity)).toHaveLength(1);
    expect(Math.min(first, second)).toBeLessThan(10);
    // Somebody who is through, or on the bridge above, is nobody's business.
    Object.assign(b, { x: -9 });
    expect(a.givesWay(b)).toBe(Infinity);
    Object.assign(b, { x: 14, y: 8 });
    expect(a.givesWay(b)).toBe(Infinity);
  });
  it('is not driven through by the police: they drive around, or push', () => {
    const traffic = new Traffic(16),
      police = new PoliceCar(),
      around = {
        obstacles: new Colliders(),
        ground: { height: () => 0, surface: () => 'road', hilly: () => false } as never,
        traffic: traffic.cars,
      };
    police.place(roadAt(0), roadAt(3), Math.PI / 2);
    let worst = 0,
      metres = 0;
    for (let t = 0; t < 120; t += DT) {
      // From one end of the street to the other and back, in the middle of everybody
      const there = Math.floor(t / 20) % 2 ? roadAt(0) : roadAt(6);
      traffic.update(DT, t, nobody, [police]);
      police.drive({ x: there, z: roadAt(3) + (there > 0 ? 3 : -3) }, 24, DT, around, t);
      metres += police.speed * DT;
      for (const d of traffic.cars) worst = Math.max(worst, inside(police, seen(d)));
    }
    // Against each other they come half a metre closer from one picture to the next.
    expect(worst).toBeLessThan(1.1);
    expect(metres).toBeGreaterThan(600);
  });
});
