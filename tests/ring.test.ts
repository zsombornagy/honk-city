import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CarPhysics } from '../src/vehicles/carPhysics';
import { CAR_SPECS, carSpec } from '../src/vehicles/catalog';
import { CountryTraffic } from '../src/world/countryTraffic';
import type { Driver } from '../src/world/driver';
import { land, makeGround, makeLayout, NETWORK, PLACES, route } from '../src/world/plan';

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

const ring = ['East', 'South', 'Bay', 'North'].map(
    (name) => land.roads.roads.find((r) => r.name === `Whoosh Ring ${name}`)!,
  ),
  points = ring.flatMap((r) => r.points.slice(1)),
  ground = makeGround(makeLayout()),
  GRAVITY = 14,
  KMH_300 = 300 / 3.6;
/** Three places in a row, `reach` points apart. */
const triples = (reach: number) =>
  points.map((b, i) => [points.at(i - reach)!, b, points[(i + reach) % points.length]]);

describe('the highway around the island', () => {
  it('is one ring of about ten kilometres, in one direction', () => {
    ring.forEach((road, i) => {
      expect(road.oneWay && road.kind === 'highway').toBe(true);
      expect(road.to).toBe(ring[(i + 1) % ring.length].from);
    });
    const long = ring.reduce((sum, r) => sum + r.length, 0);
    expect(long).toBeGreaterThan(10_000);
    expect(long).toBeLessThan(12_000);
  });
  it('has the island on its right, and so every exit', () => {
    for (const road of land.roads.roads.filter((r) => r.to.startsWith('ring') && r.kind === 'road')) {
      const end = road.points.at(-1)!,
        { edge, s } = NETWORK.nearest({ x: points[40].x, z: points[40].z });
      expect(edge.length > s).toBe(true);
      const [a, , b] = triples(3).reduce((best, t) =>
          Math.hypot(t[1].x - end.x, t[1].z - end.z) < Math.hypot(best[1].x - end.x, best[1].z - end.z) ? t : best,
        ),
        from = road.points.at(-6)!,
        right = -(b.z - a.z) * (from.x - end.x) + (b.x - a.x) * (from.z - end.z);
      expect(right, road.name).toBeGreaterThan(0);
    }
  });
  it('has bends that the fastest car can take at 300 km/h', () => {
    const grip = Math.max(...CAR_SPECS.map((s) => s.grip));
    for (const [a, b, c] of triples(5)) {
      const turn = Math.abs((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x)),
        ab = Math.hypot(b.x - a.x, b.z - a.z),
        bc = Math.hypot(c.x - b.x, c.z - b.z),
        ac = Math.hypot(c.x - a.x, c.z - a.z),
        radius = turn ? (ab * bc * ac) / (2 * turn) : Infinity;
      expect(KMH_300 ** 2 / radius, `${b.x.toFixed()} ${b.z.toFixed()}`).toBeLessThan(grip * 0.85);
    }
  });
  it('throws nobody into the air on its bridges', () => {
    for (const [a, b, c] of triples(4)) {
      const ab = Math.hypot(b.x - a.x, b.z - a.z),
        bc = Math.hypot(c.x - b.x, c.z - b.z),
        bow = (b.y - a.y) / ab - (c.y - b.y) / bc;
      expect((KMH_300 ** 2 * bow) / ((ab + bc) / 2)).toBeLessThan(GRAVITY * 0.8);
    }
  });
  it('is dry, all of it, and a car on it stands on the road', () => {
    for (const p of points) {
      expect(p.y).toBeGreaterThan(5);
      expect(ground.height(p.x, p.z, p.y)).toBeCloseTo(p.y, 0);
      expect(ground.surface(p.x, p.z, p.y)).toBe('road');
    }
  });
  it('can be reached from the city, and leads back to it', () => {
    const middle = ring[3].points[Math.floor(ring[3].points.length / 2)];
    for (const [from, to] of [
      [{ x: 0, z: 100 }, middle],
      [middle, { x: 0, z: 100 }],
    ])
      expect(route(from, to, { x: 0, z: 1 }).length).toBeGreaterThan(5);
  });
});

describe('who drives there', () => {
  const highway = NETWORK.edges.filter((e) => e.road?.kind === 'highway');
  it('finds the place on the map in every lane', () => {
    const place = PLACES.find((p) => p.id === 'ring')!;
    for (const lane of [-6.45, -2.15, 2.15, 6.45]) {
      const near = Math.min(
        ...highway.flatMap((e) =>
          e.points.map(({ s }) => {
            const { x, z, dx, dz } = NETWORK.along(e, s);
            return Math.hypot(x - dz * lane - place.x, z + dx * lane - place.z);
          }),
        ),
      );
      expect(near, `${lane}`).toBeLessThan(place.reach - 10);
    }
  });
  it('is never sent against the traffic, not even just behind an exit', () => {
    for (const [edge, to] of highway.map((e, i) => [e, highway[(i + 2) % 4].points[60]] as const))
      for (const s of [25, 120, 800]) {
        const at = NETWORK.along(edge, s),
          // The exit that was missed: the road that ends at the beginning of this piece
          exit = land.roads.roads.find((r) => r.to === edge.a.id && r.kind === 'road')!.points[3];
        for (const goal of [to, exit]) {
          const [, a, b] = route(at, goal, { x: at.dx, z: at.dz }),
            next = b && Math.hypot(a.x - at.x, a.z - at.z) < 3 ? b : a,
            ahead = (next.x - at.x) * at.dx + (next.z - at.z) * at.dz;
          expect(ahead, `${edge.name} ${s} m behind the exit`).toBeGreaterThan(0);
        }
      }
  });
  it('has traffic in the middle of its lanes, fast, and a free lane beside it', () => {
    const traffic = new CountryTraffic(5),
      list = (traffic as unknown as { list: (Driver & Record<string, unknown>)[] }).list,
      [edge] = highway.filter((e) => e.length > 4000);
    list.forEach((d, i) => {
      const at = NETWORK.along(edge, 400 + i * 60);
      Object.assign(d, { edge, way: 1, s: 400 + i * 60, parked: false, speed: 12 });
      Object.assign(d, { x: at.x - at.dz * 4, y: at.y, z: at.z + at.dx * 4, yaw: Math.atan2(at.dx, at.dz) });
    });
    const offs = new Set<string>();
    for (let t = 0; t < 30; t += 0.05) {
      const { x, y, z } = list[0];
      traffic.update(0.05, t, { x: x + 80, y, z, vx: 0, vz: 0, r: 1 });
      if (t < 12) continue;
      for (const d of list.filter((d) => !d.parked)) {
        const p = NETWORK.along(d.edge as (typeof highway)[0], d.s as number),
          off = -(d.x - p.x) * p.dz + (d.z - p.z) * p.dx,
          lane = [-6.45, -2.15, 2.15, 6.45].reduce((a, b) => (Math.abs(b - off) < Math.abs(a - off) ? b : a));
        expect(Math.abs(off - lane), `${off.toFixed(1)}`).toBeLessThan(1);
        expect(lane).not.toBe(-6.45);
        offs.add(`${lane}`);
      }
    }
    expect(offs.size).toBeGreaterThan(1);
    // 80 km/h at least, and nobody slows down for an exit that they do not take
    const there = list.filter((d) => !d.parked);
    expect(there.length).toBeGreaterThan(2);
    expect(Math.min(...there.map((d) => d.speed))).toBeGreaterThan(22);
  });
  it('leaves the jump on the south beach as it was, for every car', () => {
    for (const spec of CAR_SPECS) {
      const car = new CarPhysics(spec, ground);
      car.place(20, 244, -Math.PI / 2);
      car.vx = -18;
      let high = 0;
      for (let i = 0; i < 240 && car.x > -40; i++) {
        car.step(
          { steer: 0, gas: 1, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false },
          1 / 120,
        );
        high = Math.max(high, car.y);
        expect(car.bumped, spec.id).toBe(0);
      }
      expect(high, spec.id).toBeGreaterThan(1.5);
    }
  });
});

describe('the cars for it', () => {
  /** Full gas on a flat road: kilometres an hour after so many metres. */
  const after = (id: string, metres: number) => {
    const car = new CarPhysics(carSpec(id), { height: () => 0, surface: () => 'road' });
    while (car.z < metres)
      car.step({ steer: 0, gas: 1, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false }, 1 / 120);
    return car.speed * 3.6;
  };
  it('reach 300 km/h, but only after a long run-up', () => {
    expect(after('needle', 2500)).toBeGreaterThan(300);
    expect(after('needle', 800)).toBeLessThan(290);
    // A street in the city
    expect(after('needle', 120)).toBeLessThan(200);
    for (const id of ['streak', 'booster']) expect(after(id, 2500)).toBeGreaterThan(after('comet', 2500) + 40);
  });
  it('do not jump across all lanes when somebody touches the wheel', () => {
    const aside = (id: string, kmh: number) => {
      const car = new CarPhysics(carSpec(id), { height: () => 0, surface: () => 'road' });
      car.vz = kmh / 3.6;
      for (let i = 0; i < 60; i++)
        car.step(
          { steer: 0.1, gas: 0.6, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false },
          1 / 120,
        );
      return Math.abs(car.x);
    };
    expect(aside('needle', 300)).toBeLessThan(1);
    // And still gets somewhere
    expect(aside('needle', 300)).toBeGreaterThan(0.1);
  });
});
