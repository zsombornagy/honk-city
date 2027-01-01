import { describe, expect, it } from 'vitest';
import { CarPhysics } from '../src/vehicles/carPhysics';
import { CAR_SPECS, carSpec } from '../src/vehicles/catalog';
import { land, makeGround, makeLayout, NETWORK, route } from '../src/world/plan';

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
