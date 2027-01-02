import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { wrapAngle } from '../src/core/math';
import { PoliceCar } from '../src/game/pursuit/policeCar';
import { Colliders } from '../src/world/colliders';
import { Driver } from '../src/world/driver';
import { gapBetween, wholeOf } from '../src/world/motion';
import { ASIDE, type Errand, STAYS } from '../src/world/parking';
import { KERB, LANE, type Point, ROAD_HALF, roadAt } from '../src/world/plan';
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
      seconds = 0,
      longest = 0;
    for (let t = 0; t < 600; t += DT) {
      traffic.update(DT, t, nobody);
      worst = Math.max(worst, deepest(traffic.cars));
      for (const c of traffic.cars) {
        longest = Math.max(longest, c.waiting);
        // Whoever stands at the kerb does so on purpose.
        if ((c as unknown as { spot?: number }).spot !== undefined) continue;
        metres += c.speed * DT;
        seconds += DT;
      }
    }
    expect(worst).toBeLessThan(0.5);
    expect(metres / seconds).toBeGreaterThan(7);
    // Most of them drive.
    expect(seconds / 600).toBeGreaterThan(11);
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
  describe('behind somebody who stands in the lane', () => {
    /** One car comes up behind a parked one in the middle of a street, perhaps another one from the front. */
    const meet = (oncoming: boolean, size = { length: 4.2, width: 1.9 }) => {
      const traffic = new Traffic(oncoming ? 2 : 1),
        [comes, other] = traffic.cars as unknown as Record<string, unknown>[],
        z = roadAt(3) + LANE,
        parked = wholeOf(size, { x: roadAt(2) + 38, y: 0, z, vx: 0, vz: 0, yaw: Math.PI / 2 }),
        line = { from: [2, 3], to: [3, 3], next: [4, 3], x: roadAt(2) + 8, z, yaw: Math.PI / 2, speed: 9 };
      Object.assign(comes, line);
      let least = 99,
        passed = 0,
        meets = 99;
      for (let t = 0; t < 30 && !passed; t += DT) {
        // Somebody who never gets any further, at the other side
        if (other)
          Object.assign(other, {
            from: [4, 3],
            to: [3, 3],
            next: [2, 3],
            x: roadAt(3) - 12,
            z: roadAt(3) - LANE,
            yaw: -Math.PI / 2,
            speed: 3,
          });
        traffic.update(DT, t, parked);
        const [c] = traffic.cars,
          whole = wholeOf(c.mesh.spec, { ...seen(c), vx: 0, vz: 0 });
        least = Math.min(least, gapBetween(whole, parked));
        if (other)
          meets = Math.min(
            meets,
            gapBetween(whole, wholeOf(traffic.cars[1].mesh.spec, { ...seen(traffic.cars[1]), vx: 0, vz: 0 })),
          );
        if (c.x > parked.x + size.length / 2 + 14) passed = t;
      }
      return { passed, least, meets, z: traffic.cars[0].z - z };
    };
    it('goes around them after a moment, and back into its lane', () => {
      for (const size of [
        { length: 3.5, width: 1.7 },
        { length: 9.6, width: 2.4 },
      ]) {
        const { passed, least, z } = meet(false, size);
        expect(passed, `${size.length}`).toBeGreaterThan(4);
        expect(least, `${size.length}`).toBeGreaterThan(0.25);
        expect(Math.abs(z), `${size.length}`).toBeLessThan(1);
      }
    });
    it('waits as long as somebody comes the other way', () => {
      expect(meet(true).passed).toBe(0);
    });
  });
  describe('at the kerb', () => {
    type Parking = Driver & { parks?: number; spot?: number; wish: number; aside: number; errand: Errand };
    const run = (count: number, seconds: number, each: (cars: Parking[], t: number) => void, keep: Point[] = []) => {
      const traffic = new Traffic(count, undefined, keep),
        cars = traffic.cars as unknown as Parking[];
      for (let t = 0; t < seconds; t += DT) {
        traffic.update(DT, t, nobody);
        each(cars, t);
      }
      return traffic;
    };
    it('parks beside its lane, stays for a while, and drives on', () => {
      let begins = 0,
        ends = 0;
      const was = new Map<Parking, number | undefined>(),
        off = (v: number) => Math.min(...Array.from({ length: 7 }, (_, i) => Math.abs(v - roadAt(i))));
      run(16, 400, (cars) => {
        for (const d of cars) {
          const before = was.get(d);
          if (before === undefined && d.parks !== undefined) begins++;
          if (before !== undefined && d.parks === undefined) ends++;
          was.set(d, d.parks);
          // It stands straight and close to the kerb, and not on the pavement.
          if (d.parks !== undefined && d.parks > 1 && d.parks < STAYS) {
            const side = Math.abs(Math.sin(d.yaw)) > 0.5 ? off(d.z) : off(d.x);
            expect(side + d.mesh.spec.width / 2).toBeLessThan(ROAD_HALF + 0.05);
            expect(side).toBeGreaterThan(LANE + 1.6);
          }
        }
      });
      expect(begins).toBeGreaterThan(8);
      expect(ends).toBeGreaterThan(begins - 8);
    });
    it('lets nobody wait behind it: they come past without a touch', () => {
      const traffic = new Traffic(2),
        [stands, comes] = traffic.cars as unknown as (Parking & Record<string, unknown>)[],
        line = { from: [2, 3], to: [3, 3], next: [4, 3], z: roadAt(3) + LANE, yaw: Math.PI / 2 };
      Object.assign(stands, {
        ...line,
        x: roadAt(3) - 36,
        z: roadAt(3) + LANE + ASIDE,
        speed: 0,
        spot: 36,
        parks: 2,
        aside: -ASIDE,
      });
      Object.assign(comes, { ...line, x: roadAt(2) + 4, speed: 8, wish: 999 });
      let least = 99,
        passed = 0;
      for (let t = 0; t < 12 && !passed; t += DT) {
        traffic.update(DT, t, nobody);
        const [a, b] = [stands, comes].map((d) => wholeOf(d.mesh.spec, { ...seen(d), vx: 0, vz: 0 }));
        least = Math.min(least, gapBetween(a, b));
        if (comes.x > stands.x + 10) passed = t;
      }
      expect(passed).toBeGreaterThan(0);
      expect(passed).toBeLessThan(8);
      expect(least).toBeGreaterThan(0.3);
    });
    it('has nobody in it while somebody walks along the pavement, and waits for them', () => {
      const traffic = new Traffic(1),
        [d] = traffic.cars as unknown as (Parking & Record<string, unknown>)[],
        { errand } = d;
      Object.assign(d, {
        from: [2, 3],
        to: [3, 3],
        next: [4, 3],
        x: roadAt(3) - 36,
        z: roadAt(3) + LANE + ASIDE,
        yaw: Math.PI / 2,
        speed: 0,
        spot: 36,
        parks: 0,
        aside: -ASIDE,
      });
      let last: { x: number; z: number } | undefined,
        far = 0,
        outside = 0;
      for (let t = 0; t < STAYS + 20; t += DT) {
        traffic.update(DT, t, nobody);
        if (errand.out) {
          const at = errand.at(errand.metres());
          // On the street as one sees it, and then on top of the pavement
          expect(at.y).toBeGreaterThanOrEqual(at.z > roadAt(3) + ROAD_HALF + 0.3 ? KERB : 0.1);
          expect(at.y).toBeLessThanOrEqual(KERB);
          if (last) expect(Math.hypot(at.x - last.x, at.z - last.z)).toBeLessThan(0.3);
          last = at;
          far = Math.max(far, at.x - d.x);
          outside += DT;
          // Somebody has frightened them away: they are somewhere else.
          errand.seen(t < STAYS + 12 ? { x: d.x + 9, z: d.z + 9 } : at);
        }
        if (t < STAYS + 11) expect(d.parks).toBeDefined();
      }
      expect(far).toBeGreaterThan(7);
      expect(outside).toBeGreaterThan(STAYS);
      expect(d.parks).toBeUndefined();
    });
    /** Puts a car onto the street from the crossing (2, 3) to (3, 3). */
    const onStreet = (d: Parking, x: number, more: object = {}) =>
      Object.assign(d, {
        from: [2, 3],
        to: [3, 3],
        next: [4, 3],
        x,
        z: roadAt(3) + LANE,
        yaw: Math.PI / 2,
        speed: 8,
        wish: 999,
        corner: undefined,
        ...more,
      });
    const kerb = { z: roadAt(3) + LANE + ASIDE, speed: 0, spot: 36, aside: -ASIDE };
    const list = (t: Traffic) => t.cars as unknown as Parking[];
    it('does not pull in where the player stands, and never rolls into them', () => {
      for (const side of [0, ASIDE]) {
        const traffic = new Traffic(1),
          [d] = list(traffic),
          player = wholeOf(
            { length: 4, width: 1.8 },
            { x: roadAt(3) - 36, y: 0, z: roadAt(3) + LANE + side, vx: 0, vz: 0, yaw: 1.57 },
          );
        onStreet(d, roadAt(2) + 14, { spot: 36 });
        for (let t = 0; t < 8; t += DT) {
          traffic.update(DT, t, player);
          expect(gapBetween(wholeOf(d.mesh.spec, { ...seen(d), vx: 0, vz: 0 }), player)).toBeGreaterThan(0.25);
        }
        expect(d.parks).toBeUndefined();
      }
    });
    it('comes past a player who stands half at the kerb, also from close behind', () => {
      for (const aside of [2.1, 2.2, 2.3]) {
        const traffic = new Traffic(1),
          [d] = list(traffic),
          player = wholeOf(
            { length: 4, width: 1.9 },
            { x: roadAt(2) + 40, y: 0, z: roadAt(3) + LANE + aside, vx: 0, vz: 0, yaw: 1.57 },
          );
        onStreet(d, roadAt(2) + 31.5, { speed: 0 });
        for (let t = 0; t < 8; t += DT) {
          traffic.update(DT, t, player);
          expect(gapBetween(wholeOf(d.mesh.spec, { ...seen(d), vx: 0, vz: 0 }), player)).toBeGreaterThan(0.1);
        }
        expect(d.x, `${aside} m`).toBeGreaterThan(player.x + 8);
      }
    });
    it('looks before it swings out, also when it has just come past a parked car', () => {
      const traffic = new Traffic(3),
        [d, stands, comes] = list(traffic);
      onStreet(stands, roadAt(2) + 24, { ...kerb, spot: 48, parks: 1 });
      onStreet(d, roadAt(2) + 20, { aside: 0.7 });
      const player = { ...nobody, x: roadAt(2) + 42, z: roadAt(3) + LANE };
      let most = 0;
      for (let t = 0; t < 6; t += DT) {
        // Somebody comes the other way all the time.
        Object.assign(comes, {
          from: [4, 3],
          to: [3, 3],
          next: [2, 3],
          x: roadAt(2) + 62,
          z: roadAt(3) - LANE,
          yaw: -Math.PI / 2,
          speed: 3,
          wish: 999,
          corner: undefined,
        });
        traffic.update(DT, t, player);
        most = Math.max(most, d.aside);
      }
      expect(most).toBeLessThan(1.1);
    });
    it('lets players and the police come past before it swings out or drives off', () => {
      for (const who of ['car', 'others', 'reckless']) {
        const traffic = new Traffic(1),
          [d] = list(traffic),
          go = (body: typeof nobody, still: typeof nobody, t: number) =>
            traffic.update(DT, t, who === 'car' ? body : still, who === 'reckless' ? [{ ...body, pushes: true }] : [], {
              others: who === 'car' ? [still] : who === 'others' ? [body] : [],
              around: [],
              leads: true,
            });
        // Somebody stands in front of it, and the other lane has one who comes fast, again and again.
        onStreet(d, roadAt(2) + 26, { speed: 0 });
        const stands = { ...nobody, x: roadAt(2) + 36, z: roadAt(3) + LANE };
        let most = 0;
        for (let t = 0; t < 8; t += DT) {
          go({ ...nobody, x: roadAt(2) + 70 - ((t * 15) % 30), z: roadAt(3) - LANE, vx: -15 }, stands, t);
          most = Math.max(most, d.aside);
        }
        expect(most, `${who} comes`).toBeLessThan(0.5);
        // At the kerb, and somebody drives up from behind
        onStreet(d, roadAt(3) - 36, { ...kerb, parks: STAYS });
        for (let t = 0; t < 3; t += DT)
          go({ ...nobody, x: roadAt(3) - 50 + ((t * 12) % 8), z: roadAt(3) + LANE, vx: 12 }, nobody, t);
        expect(d.parks, `${who} is behind`).toBe(STAYS);
        for (let t = 0; t < 1; t += DT) go(nobody, nobody, t);
        expect(d.parks).toBeUndefined();
      }
    });
    it('does not save its wishes while another computer drives', () => {
      const traffic = new Traffic(16);
      for (let t = 0; t < 400; t += 1 / 10)
        traffic.update(1 / 10, t, nobody, [], { others: [], around: [], leads: false });
      for (let t = 0; t < 15; t += DT) traffic.update(DT, t, nobody);
      expect(list(traffic).filter((d) => d.spot !== undefined).length).toBeLessThan(5);
    });
    it('drives on soon when somebody has pushed it away from the kerb', () => {
      const traffic = new Traffic(1),
        [d] = list(traffic);
      onStreet(d, roadAt(3) - 36, { ...kerb, parks: 3 });
      traffic.update(DT, 0, nobody);
      onStreet(d, roadAt(3) - 30, { ...kerb, z: roadAt(3) + LANE - 0.5, parks: 3 });
      let gone = 0;
      for (let t = 0; t < 12 && !gone; t += DT) {
        traffic.update(DT, t, nobody);
        if (d.parks === undefined) gone = t;
      }
      expect(gone).toBeGreaterThan(0);
      expect(gone).toBeLessThan(5);
    });
    it('keeps away from bus stops, and from where the player has to go', () => {
      const stop = { x: roadAt(3) - 36, z: roadAt(3) + 11 };
      let parked = 0;
      // Everybody goes the same way all the time.
      const traffic = new Traffic(1, undefined, [stop]),
        [d] = traffic.cars as unknown as (Parking & Record<string, unknown>)[];
      for (const goal of [undefined, { x: roadAt(4) - 36, z: roadAt(3) + LANE }, null]) {
        const to = goal ? 4 : 3;
        traffic.goal = goal ?? undefined;
        if (goal === null) (traffic as unknown as { keepClear: unknown[] }).keepClear = [];
        Object.assign(d, {
          from: [to - 1, 3],
          to: [to, 3],
          next: [to + 1, 3],
          x: roadAt(to - 1) + 8,
          z: roadAt(3) + LANE,
          yaw: Math.PI / 2,
          speed: 8,
          wish: 0,
          spot: undefined,
          parks: undefined,
          aside: 0,
          corner: undefined,
        });
        for (let t = 0; t < 6; t += DT) traffic.update(DT, t, nobody);
        if (d.spot !== undefined) parked++;
        if (goal !== null) expect(d.spot).toBeUndefined();
      }
      expect(parked).toBe(1);
    });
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
        x: roadAt(3) - 30,
        z: roadAt(3) + LANE,
        yaw: Math.PI / 2,
        speed: 0,
      });
      // So near to the crossing that there is no way around
      const parked = { ...nobody, x: roadAt(3) - 20, z: roadAt(3) + LANE };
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
