import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CountryTraffic } from '../src/world/countryTraffic';
import { Driver } from '../src/world/driver';
import { NETWORK, onWay, RAILWAY } from '../src/world/plan';

// Painting a car needs a browser, driving it does not.
vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new Group();
    body = new Group();
    broken = false;
    damage = 0;
    spec: unknown;
    constructor(spec: unknown) {
      this.spec = spec;
    }
    repair() {}
    update() {}
  },
}));

describe('drivers on the island', () => {
  it('know where they are on their road, also after a junction', () => {
    const traffic = new CountryTraffic(10),
      junctions = new Set<string>();
    for (const place of [onWay('Glass Street', 0.5), onWay('Cabbage Road', 0.7), onWay('Mesa Road', 0.5)]) {
      const player = { ...place, vx: 0, vz: 0, r: 1 },
        before = new Map<unknown, string>();
      for (let t = 0; t < 60; t += 0.05) {
        traffic.update(0.05, t, player);
        for (const car of traffic.cars) {
          const { edge, s } = car as unknown as { edge: { length: number; road: { name: string } }; s: number };
          // They turn off a few metres before the junction, and bends are cut a little.
          expect(s, edge.road.name).toBeGreaterThan(-16);
          expect(s, edge.road.name).toBeLessThan(edge.length + 16);
          if (before.has(car) && before.get(car) !== edge.road.name) junctions.add(edge.road.name);
          before.set(car, edge.road.name);
        }
      }
    }
    expect(junctions.size).toBeGreaterThan(3);
  });
});

describe('a line in front of a barrier', () => {
  type Inside = { edge: unknown; s: number; way: number; parked: boolean; waiting: number; mesh: unknown };
  /** Three cars on the way to a crossing. */
  const line = () => {
    const traffic = new CountryTraffic(3),
      { road, x, z, y } = RAILWAY!.crossings[4],
      edge = NETWORK.edges.find((e) => e.road === road)!,
      start = edge.points.map((_, i) => (i / (edge.points.length - 1)) * edge.length),
      s = start.reduce((a, b) => {
        const far = (k: number) => Math.hypot(NETWORK.along(edge, k).x - x, NETWORK.along(edge, k).z - z);
        return far(b) < far(a) ? b : a;
      }),
      list = (traffic as unknown as { list: (Inside & { x: number; y: number; z: number; yaw: number })[] }).list;
    (traffic as unknown as { pause: number }).pause = Infinity;
    const right = (k: number) => {
      const { x, z, dx, dz } = NETWORK.along(edge, k);
      return { x: x - dz * edge.lane, z: z + dx * edge.lane, y, yaw: Math.atan2(dx, dz) };
    };
    list.forEach((d, i) => {
      Object.assign(d, { edge, way: 1, s: s - 20 - i * 14, parked: false }, right(s - 20 - i * 14));
    });
    const player = { ...right(s - 90), x: x + 60, vx: 0, vz: 0, r: 1 },
      gaps = () => [1, 2].map((i) => Math.hypot(list[i].x - list[i - 1].x, list[i].z - list[i - 1].z));
    return { traffic, player, barrier: right(s - 5), list, gaps, crossing: { x, z } };
  };
  it('stays a line, however long the train needs, and goes on when the barrier is up', () => {
    const { traffic, player, barrier, list, gaps, crossing } = line();
    for (let t = 0; t < 60; t += 0.05) {
      traffic.update(0.05, t, player, [], 0, [barrier]);
      expect(Math.min(...gaps()), `after ${t} s`).toBeGreaterThan(5);
    }
    expect(Math.hypot(list[0].x - barrier.x, list[0].z - barrier.z)).toBeLessThan(6);
    for (let t = 0; t < 8; t += 0.05) traffic.update(0.05, t, player, [], 0, []);
    expect(Math.hypot(list[0].x - crossing.x, list[0].z - crossing.z)).toBeGreaterThan(20);
  });
  it('is not what it is when two cars only wait for each other', () => {
    const { traffic, player, list } = line();
    for (const d of list) Object.assign(d, { queue: 3 });
    // Nose to nose, and no barrier anywhere
    Object.assign(list[1], { x: list[0].x + Math.sin(list[0].yaw) * 5, z: list[0].z + Math.cos(list[0].yaw) * 5 });
    list[1].yaw = list[0].yaw + Math.PI;
    list[2].parked = true;
    for (let t = 0; t < 2; t += 0.05) traffic.update(0.05, t, player);
    expect(list.slice(0, 2).map((d) => (d as unknown as { queue: number }).queue)).toEqual([0, 0]);
  });
});

describe('the number of cars', () => {
  type Seen = Driver & { edge: (typeof NETWORK.edges)[0]; parked: boolean };
  const highway = NETWORK.edges.find((e) => e.road?.kind === 'highway' && e.length > 4000)!,
    onHighway = (d: Seen) => d.edge.road?.kind === 'highway';
  /** Lets somebody drive along the highway for some seconds. Calls `look` in every step. */
  const along = (
    traffic: CountryTraffic,
    v: number,
    seconds: number,
    look: (cars: Seen[], ahead: (d: Seen) => number, t: number) => void,
    lead?: { x: number; y: number; z: number; vx: number; vz: number; r: number },
  ) => {
    for (let t = 0; t < seconds; t += 0.05) {
      const { x, y, z, dx, dz } = NETWORK.along(highway, 900 + v * t),
        me = { x, y, z, vx: dx * v, vz: dz * v, r: 1 };
      if (lead) traffic.update(0.05, t, lead, [], 0, [], { others: [], around: [me], leads: true });
      else traffic.update(0.05, t, me);
      look(traffic.cars as Seen[], (d) => (d.x - x) * dx + (d.z - z) * dz, t);
    }
  };
  it('on the highway is right for somebody very fast: they meet one every second or two', () => {
    for (const lead of [undefined, { x: -240, y: 15, z: -540, vx: 0, vz: 0, r: 1 }]) {
      const before = new Map<object, number>();
      let passed = 0;
      along(
        new CountryTraffic(18),
        72,
        40,
        (cars, ahead, t) => {
          for (const d of cars) {
            const now = ahead(d);
            if (t > 8 && (before.get(d.visit) ?? -1) > 0 && now <= 0) passed++;
            before.set(d.visit, now);
          }
        },
        lead,
      );
      expect(passed, lead ? 'a friend of the one who leads' : 'alone').toBeGreaterThan(14);
      expect(passed).toBeLessThan(50);
    }
  });
  it('on other roads near the highway does not grow because of it', () => {
    const traffic = new CountryTraffic(18),
      at = onWay('Seagull Road', 0.5),
      player = { ...at, vx: 0, vz: 0, r: 1 };
    let most = 0;
    for (let t = 0; t < 60; t += 0.05) {
      traffic.update(0.05, t, player);
      most = Math.max(most, (traffic.cars as Seen[]).filter((d) => !onHighway(d)).length);
    }
    expect(most).toBeLessThan(12);
  });
  it('leaves somebody on a quiet road their own cars, while a friend is on the highway', () => {
    const traffic = new CountryTraffic(18),
      quiet = onWay('Pine Road', 0.5);
    let near = 0,
      steps = 0;
    for (let t = 0; t < 60; t += 0.05) {
      const { x, y, z, dx, dz } = NETWORK.along(highway, 300 + 60 * t);
      traffic.update(0.05, t, { x, y, z, vx: dx * 60, vz: dz * 60, r: 1 }, [], 0, [], {
        others: [],
        around: [{ ...quiet }],
        leads: true,
      });
      if (t < 20) continue;
      steps++;
      if (traffic.cars.some((d) => Math.hypot(d.x - quiet.x, d.z - quiet.z) < 400)) near++;
    }
    expect(near / steps).toBeGreaterThan(0.5);
  });
});

describe('two on a winding road', () => {
  it('do not brake for each other in a bend, because their lanes never meet', () => {
    const a = new Driver(0),
      b = new Driver(1),
      traffic = new CountryTraffic(2),
      list = (traffic as unknown as { list: (Driver & Record<string, unknown>)[] }).list;
    // The tightest bend of a road without a junction nearby
    let best = { turn: 0, edge: NETWORK.edges[0], s: 0 };
    for (const edge of NETWORK.edges)
      if (edge.road && edge.length > 160 && !edge.road.oneWay && edge.road.kind === 'road')
        for (let s = 60; s < edge.length - 60; s += 4) {
          const p = NETWORK.along(edge, s - 14),
            q = NETWORK.along(edge, s + 14),
            turn = Math.acos(Math.min(1, p.dx * q.dx + p.dz * q.dz));
          if (turn > best.turn) best = { turn, edge, s };
        }
    expect(best.turn).toBeGreaterThan(0.5);
    const put = (d: (typeof list)[0], way: 1 | -1) => {
      const s = best.s - way * 26,
        { x, y, z, dx, dz } = NETWORK.along(best.edge, s),
        lane = best.edge.lane * way;
      Object.assign(d, { edge: best.edge, way, s, parked: false, speed: 9, x: x - dz * lane, y, z: z + dx * lane });
      d.yaw = Math.atan2(dx * way, dz * way);
    };
    put(list[0], 1);
    put(list[1], -1);
    // Two lines that cross ahead of them: that is what their headings look like in the bend.
    Object.assign(a, { x: 0, z: -14, yaw: 0, speed: 8 });
    Object.assign(b, { x: 14, z: 0, yaw: -Math.PI / 2, speed: 8 });
    expect(Math.min(a.givesWay(b), b.givesWay(a))).toBeLessThan(10);
    const asked = vi.spyOn(Driver.prototype, 'givesWay').mockReturnValue(0);
    for (let t = 0; t < 1; t += 0.05)
      traffic.update(0.05, t, { x: list[0].x + 60, y: list[0].y, z: list[0].z, vx: 0, vz: 0, r: 1 });
    expect(asked).not.toHaveBeenCalled();
    asked.mockRestore();
  });
});

describe('a long car', () => {
  /** A bus across the road, 14 m ahead; its middle is `aside` metres beside the lane, and its nose points to the lane. */
  const bus = (aside: number) => ({ x: aside, y: 0, z: 14, vx: 0, vz: 0, r: 1.4, long: { x: -1.9, z: 0 } });
  it('makes others wait when only its nose is in their way', () => {
    const d = new Driver(0);
    d.speed = 9.5;
    expect(d.behind(bus(2.8), 6.5)).toBe(Infinity);
    expect(d.behindAll(bus(2.8), 6.5)).toBeLessThan(9.5);
    expect(d.behindAll(bus(6), 6.5)).toBe(Infinity);
  });
});

describe('at a junction of the island', () => {
  it('everybody has decided long before, and on every computer the same', () => {
    const drive = () => {
      const t = new CountryTraffic(1),
        edge = NETWORK.edges.find(
          (e) => e.road?.kind === 'road' && !e.road.oneWay && e.length > 80 && e.b.edges.length > 2 && !e.b.crossing,
        )!,
        d = t.everyCar[0] as unknown as Record<string, unknown> & {
          s: number;
          x: number;
          z: number;
          edge: unknown;
          indicates: number;
        },
        start = NETWORK.along(edge, edge.length - 60);
      Object.assign(d, {
        edge,
        way: 1,
        s: edge.length - 60,
        parked: false,
        yaw: Math.atan2(start.dx, start.dz),
        speed: 8,
      });
      Object.assign(d, { x: start.x - start.dz * edge.lane, y: start.y, z: start.z + start.dx * edge.lane });
      const signals: number[] = [];
      for (let k = 0; k < 1500 && d.edge === edge; k++) {
        t.update(1 / 60, k / 60, { x: start.x + 60, y: start.y, z: start.z + 60, vx: 0, vz: 0, r: 1 }, [], 0, [], {
          others: [],
          around: [],
          leads: false,
        });
        signals.push(d.indicates);
      }
      return { left: d.edge !== edge, to: d.edge, signals };
    };
    const [a, b] = [drive(), drive()];
    expect(a.left).toBe(true);
    expect(a.to).toBe(b.to);
    // One signal at most, and it stays until the junction.
    const said = a.signals.filter((s, i) => s !== a.signals[i - 1]);
    expect(said.length).toBeLessThanOrEqual(2);
  });
});

describe('the roads of somebody else', () => {
  it('hold no cars that the other one does not have', () => {
    const mine = new CountryTraffic(36),
      theirs = new CountryTraffic(36),
      at = onWay('Seagull Road', 0.5);
    for (let i = 0; i < 300; i++) theirs.update(1 / 10, at as never, true as never, [] as never);
    const rows = theirs.pack(),
      last = rows.find((row) => row.length);
    expect(last).toBeDefined();
    mine.follow([...Array.from({ length: 35 }, () => []), last!]);
    expect(mine.cars).toHaveLength(1);
    mine.follow(Array.from({ length: 24 }, () => []));
    expect(mine.cars).toHaveLength(0);
  });
});
