import { describe, expect, it } from 'vitest';
import type { CarInput } from '../src/core/controls';
import { CarPhysics } from '../src/vehicles/carPhysics';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { coast, ford, freshWater, land, makeGround, makeLayout, riverPoints, shore } from '../src/world/plan';
import { KERB } from '../src/world/plan/grid';
import { SEA, SHALLOWS } from '../src/world/plan/island/shape';

const layout = makeLayout(),
  ground = makeGround(layout),
  DT = 1 / 120,
  gas: CarInput = { steer: 0, gas: 1, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false };
/** Places in the middle of the river, with the direction across it, away from bridges and from the sea. */
const crossings = riverPoints.slice(4, -12).flatMap((p, i) => {
  const q = riverPoints[i + 5],
    long = Math.hypot(q.x - p.x, q.z - p.z),
    [ax, az] = [(q.z - p.z) / long, -(q.x - p.x) / long];
  const free = [-34, -17, 0, 17, 34].every((s) => {
    const [x, z] = [p.x + ax * s, p.z + az * s];
    return !land.roads.near(x, z, 6) && !land.roads.overAt(x, z, 6);
  });
  return free ? [{ ...p, ax, az }] : [];
});
/** From one bank to the other at full gas. Returns what happened on the way. */
function cross(spec: (typeof CAR_SPECS)[0], { x, z, ax, az }: (typeof crossings)[0]) {
  const car = new CarPhysics(spec, ground);
  car.place(x - ax * 38, z - az * 38, Math.atan2(ax, az));
  car.vx = ax * 14;
  car.vz = az * 14;
  let wet = 0,
    deepest = 0,
    swims = false,
    fastest = 0,
    t = 0;
  for (; t < 40 && (car.x - x) * ax + (car.z - z) * az < 32; t += DT) {
    // On its line, whatever the bank does to the car
    car.yaw = Math.atan2(ax, az);
    car.step(gas, DT);
    const kind = ground.surface(car.x, car.z, car.y);
    swims ||= kind === 'water';
    if (kind !== 'ford') continue;
    wet += DT;
    if (wet > 1.5) fastest = Math.max(fastest, car.speed);
    deepest = Math.max(deepest, (freshWater(car.x, car.z) ?? -99) - car.y);
  }
  return { t, wet, deepest, swims, fastest };
}

describe('the river', () => {
  it('has places to cross it all along', () => {
    expect(crossings.length).toBeGreaterThan(8);
  });
  it('can be driven through by every car, slowly, and nobody has to swim', () => {
    for (const [i, spec] of CAR_SPECS.entries()) {
      const { t, wet, deepest, swims, fastest } = cross(spec, crossings[(i * 5) % crossings.length]);
      expect(swims, spec.id).toBe(false);
      expect(t, spec.id).toBeLessThan(20);
      expect(wet, spec.id).toBeGreaterThan(1);
      // The wheels are in the water, and the seats are not.
      expect(deepest, spec.id).toBeGreaterThan(0.35);
      expect(deepest, spec.id).toBeLessThan(0.75);
      expect(fastest, spec.id).toBeLessThan(16);
    }
  });
  it('is deep below a bridge, because no car fits between the gravel and the deck', () => {
    const tracks = [...land.roads.roads, ...(land.roads.rails ? [land.roads.rails.track] : [])];
    let below = 0;
    for (const { points, half } of tracks)
      for (const [i, p] of points.entries()) {
        const q = points[i + 1];
        if (!q || p.over !== 'bridge') continue;
        const long = Math.hypot(q.x - p.x, q.z - p.z),
          [rx, rz] = [(q.z - p.z) / long, -(q.x - p.x) / long];
        for (let s = -half - 5; s <= half + 5; s += 1) {
          const [x, z] = [p.x + rx * s, p.z + rz * s],
            // Down there, and not on the deck
            low = p.y - 6;
          const water = ford(x, z);
          // Where a bridge is high over the water, every car fits below it.
          if (water === undefined || land.roads.near(x, z, 3) || p.y - water > 4) continue;
          below++;
          expect(ground.surface(x, z, low), `${x.toFixed(0)} ${z.toFixed(0)}`).not.toBe('ford');
        }
      }
    // It has really looked at the river.
    expect(below).toBeGreaterThan(100);
  });
});

describe('the shallows', () => {
  const walk = (x: number, z: number, dx: number, dz: number, far: number) =>
    Array.from({ length: far }, (_, s) => ({
      s,
      kind: ground.surface(x + dx * s, z + dz * s),
      y: ground.height(x + dx * s, z + dz * s),
    }));
  it.each([
    ['the lake', 96, -760, 0, -1],
    ['the sea in the south of Honk City', 84, 296, 0, 1],
    ['the sea at the coast of the island', 1375, 40, 1, 0],
  ])('of %s can be driven into, and only further out it is deep', (_, x, z, dx, dz) => {
    const way = walk(x, z, dx, dz, 110),
      wet = way.filter(({ kind }) => kind === 'ford'),
      deep = way.findIndex(({ kind }) => kind === 'water');
    // Dry, then shallow, then deep, and nothing in between
    expect(way[0].kind).not.toBe('ford');
    // At the headland in the south the coast falls away fastest. Even there is room for a car to turn.
    expect(wet.length).toBeGreaterThan(12);
    expect(wet.length).toBeLessThan(45);
    expect(way.findIndex(({ kind }) => kind === 'ford')).toBeLessThan(deep);
    expect(way.slice(deep).every(({ kind }) => kind === 'water')).toBe(true);
    // No step that a car would fall down or bump against
    for (let i = 1; i < deep; i++) expect(Math.abs(way[i].y - way[i - 1].y), `after ${i} m`).toBeLessThan(0.45);
  });
  it('leave deep water in the narrowest strait, or nobody would need the bridges', () => {
    let narrowest = Infinity;
    for (let x = -700; x < 700; x += 7)
      for (let z = -700; z < 700; z += 7) {
        const [city, island] = [shore(x, z), -coast(x, z)];
        if (city > 0 && island > 0) narrowest = Math.min(narrowest, city + island);
      }
    expect(narrowest).toBeGreaterThan(2 * SHALLOWS + 10);
  });
  it('do not make a way from Honk City to the island: for that there are bridges', () => {
    for (const [x, z, dx, dz] of [
      [0, -262, 0, -1],
      [262, 0, 1, 0],
      [-262, 0, -1, 0],
    ])
      expect(walk(x, z, dx, dz, 260).some(({ kind }) => kind === 'water')).toBe(true);
  });
  it('are in the pond of the park as well, and one gets out again', () => {
    const lake = layout.blocks.find((b) => b.kind === 'lake')!,
      car = new CarPhysics(CAR_SPECS[0], ground);
    expect(ground.surface(lake.x, lake.z)).toBe('ford');
    car.place(lake.x, lake.z, 0);
    for (let t = 0; t < 12; t += DT) car.step(gas, DT);
    expect(Math.hypot(car.x - lake.x, car.z - lake.z)).toBeGreaterThan(22);
  });
  it('are deep beside the low ends of the bridges of Honk City, where no car fits below the deck', () => {
    let seen = 0;
    for (const { points, half } of land.roads.roads)
      for (const p of points) {
        if (p.over !== 'bridge' || p.y - SEA > 4) continue;
        for (let a = 0; a < 6.28; a += 0.4) {
          const [x, z] = [p.x + Math.sin(a) * (half + 3), p.z + Math.cos(a) * (half + 3)],
            out = shore(x, z);
          if (out < 6 || out > 27 || land.roads.near(x, z, 3) || !land.roads.overAt(x, z, 5)) continue;
          // The sand before the water is no water.
          if (ground.height(x, z, -1) > SEA - 0.3) continue;
          seen++;
          expect(ground.surface(x, z, -1), `${x.toFixed(0)} ${z.toFixed(0)}`).not.toBe('ford');
        }
      }
    expect(seen).toBeGreaterThan(20);
  });
  it('are nowhere called water where the ground is dry', () => {
    for (let x = -330; x < 330; x += 3)
      for (let z = -330; z < 330; z += 3) {
        const out = shore(x, z);
        if (out < 4 || out > 9 || ground.surface(x, z, -1) !== 'water') continue;
        expect(ground.height(x, z, -1), `${x} ${z}`).toBeLessThan(SEA);
      }
  });
  it('end where they end everywhere, also at the mouth of the river', () => {
    let beyond = 0;
    for (let x = 380; x < 580; x += 4)
      for (let z = 380; z < 580; z += 4)
        if (coast(x, z) < -SHALLOWS) {
          beyond++;
          expect(ford(x, z), `${x} ${z}`).toBeUndefined();
        }
    expect(beyond).toBeGreaterThan(100);
  });
  it('know how high their water is, for things that float and for the plane', () => {
    const lake = layout.blocks.find((b) => b.kind === 'lake')!;
    expect(ground.waterLevel(lake.x, lake.z)).toBeCloseTo(KERB + 0.12);
    expect(ground.below(lake.x, lake.z, 60)).toEqual({ y: KERB + 0.12, water: true });
    expect(ground.waterLevel(84, 328)).toBe(SEA);
  });
  it('have the wheels under water and the seats above it', () => {
    const lake = layout.blocks.find((b) => b.kind === 'lake')!;
    for (const [x, z, water] of [
      // The sea at Honk City, the pond of its park, and the big lake
      [84, 313 + 15, SEA],
      [lake.x, lake.z, KERB + 0.12],
      ...[790, 795].map((out) => [96, -out, freshWater(96, -out)!]),
    ]) {
      const deep = water - ground.height(x, z);
      expect(ground.surface(x, z), `${x} ${z}`).toBe('ford');
      expect(deep, `${x} ${z}`).toBeGreaterThan(0.35);
      expect(deep, `${x} ${z}`).toBeLessThan(0.75);
    }
  });
  it('are left again by every car that turns around', () => {
    for (const spec of CAR_SPECS) {
      const car = new CarPhysics(spec, ground);
      // Fifteen metres out, with the nose to the beach
      car.place(84, 313 + 15, Math.PI);
      expect(ground.surface(car.x, car.z, car.y)).toBe('ford');
      for (let t = 0; t < 15; t += DT) car.step(gas, DT);
      expect(ground.surface(car.x, car.z, car.y), spec.id).not.toBe('ford');
      expect(car.z, spec.id).toBeLessThan(306);
    }
  });
});
