import { describe, expect, it } from 'vitest';
import type { CarInput } from '../src/core/controls';
import { TOO_DEEP } from '../src/game/pursuit/roadCar';
import { SHARED_DEPTH } from '../src/game/stunts';
import { carParts } from '../src/vehicles/carParts';
import { CarPhysics, drownsAt } from '../src/vehicles/carPhysics';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { tuned } from '../src/vehicles/tuning';
import { coast, ford, freshWater, land, makeGround, makeLayout, riverPoints, shore } from '../src/world/plan';
import { KERB } from '../src/world/plan/grid';
import { DEEPEST, SEA, SHALLOWS, seaDepth } from '../src/world/plan/island/shape';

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
          // The last sand before the water is no water.
          if (ground.height(x, z, low) > water - 0.3) continue;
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
    // To its middle, behind which the other shore begins
    ['the lake', 96, -760, 0, -1, 140],
    ['the sea in the south of Honk City', 84, 296, 0, 1, 260],
    // Up to a small island far out
    ['the sea at the coast of the island', 1375, 40, 1, 0, 190],
  ])('of %s can be driven into, and only further out it is deep', (_, x, z, dx, dz, far) => {
    const way = walk(x, z, dx, dz, far),
      wet = way.filter(({ kind }) => kind === 'ford'),
      deep = way.findIndex(({ kind }) => kind === 'water');
    // Dry, then shallow, then deep, and nothing in between
    expect(way[0].kind).not.toBe('ford');
    // At the headland in the south the coast falls away fastest. Even there is room for a car to turn.
    expect(wet.length).toBeGreaterThan(60);
    expect(wet.length).toBeLessThan(170);
    // It gets deeper bit by bit, and never shallower again.
    const depth = wet.map(({ s }) => ground.depth(x + dx * s, z + dz * s, 0));
    expect(Math.max(...depth)).toBeGreaterThan(2);
    for (let i = 10; i < depth.length; i++) expect(depth[i], `after ${i} m`).toBeGreaterThan(depth[i - 1] - 0.02);
    expect(way.findIndex(({ kind }) => kind === 'ford')).toBeLessThan(deep);
    // Further out nobody finds ground again, however high the car is.
    for (const { s, kind } of way.slice(deep))
      expect(kind === 'water' || ground.depth(x + dx * s, z + dz * s, 0) > 3.1, `${s} m out`).toBe(true);
    // No step that a car would fall down or bump against
    for (let i = 1; i < deep; i++) expect(Math.abs(way[i].y - way[i - 1].y), `after ${i} m`).toBeLessThan(0.45);
  });
  it('leave deep water in the narrowest strait, or nobody would need the bridges', () => {
    let narrowest = Infinity,
      crossed = 0;
    for (let x = -700; x < 700; x += 7)
      for (let z = -700; z < 700; z += 7) {
        const [city, island] = [shore(x, z), -coast(x, z)];
        if (city <= 0 || island <= 0) continue;
        narrowest = Math.min(narrowest, city + island);
        // In the middle of every strait it is too deep for everybody.
        if (Math.abs(city - island) < 6 && seaDepth(x, z) < DEEPEST) crossed++;
      }
    expect(narrowest).toBeGreaterThan(2 * SHALLOWS + 10);
    expect(crossed).toBe(0);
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
        if (seaDepth(x, z) >= DEEPEST) {
          beyond++;
          expect(ford(x, z), `${x} ${z}`).toBeUndefined();
        }
    expect(beyond).toBeGreaterThan(30);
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

describe('deep water', () => {
  const SHORE = { x: 1380, z: 40 };
  /** From the coast of the island straight out to the open sea, at full gas. Returns how far somebody gets before the water is over the roof, and how fast they are on the way. */
  const out = (spec: (typeof CAR_SPECS)[0]) => {
    const car = new CarPhysics(spec, ground);
    car.place(SHORE.x, SHORE.z, Math.PI / 2);
    const speeds: [deep: number, speed: number][] = [];
    for (let t = 0; t < 120; t += DT) {
      car.yaw = Math.PI / 2;
      car.step(gas, DT);
      if (ground.surface(car.x, car.z, car.y) === 'water' || car.depth > drownsAt(spec)) break;
      speeds.push([car.depth, car.speed]);
    }
    return { far: car.x - SHORE.x, speeds, car };
  };
  it('can be driven into much further than the shallows, by every car', () => {
    for (const spec of CAR_SPECS) expect(out(spec).far, spec.id).toBeGreaterThan(SHALLOWS + 30);
  });
  it('makes a car slower the deeper it is, until it only crawls', () => {
    for (const spec of CAR_SPECS) {
      const { speeds } = out(spec),
        at = (share: number) => speeds.find(([deep]) => deep > drownsAt(spec) * share)?.[1] ?? 0,
        [shallow, half, deep] = [speeds.filter(([d]) => d > 0.4 && d < 0.57).at(-1)![1], at(0.65), at(0.95)];
      expect(half, spec.id).toBeLessThan(shallow * 0.75);
      expect(deep, spec.id).toBeLessThan(half * 0.75);
      expect(deep, spec.id).toBeLessThan(4);
      expect(deep, spec.id).toBeGreaterThan(0.8);
    }
  });
  it('lets a high car further out, and stilts help', () => {
    const [low, truck] = ['streak', 'monster'].map((id) => CAR_SPECS.find((s) => s.id === id)!);
    expect(out(truck).far).toBeGreaterThan(out(low).far + 20);
    expect(out(tuned(low, { springs: 'high' })).far).toBeGreaterThan(out(low).far + 8);
  });
  it('lets everybody out again, from the deepest place where they can stand', () => {
    for (const spec of CAR_SPECS)
      for (const setup of [{}, { tyres: 'race', springs: 'low', engine: 'small' }]) {
        const built = tuned(spec, setup),
          { car } = out(built),
          back = new CarPhysics(built, ground);
        back.place(car.x - 2, car.z, -Math.PI / 2);
        for (let t = 0; t < 90 && ground.surface(back.x, back.z, back.y) === 'ford'; t += DT) {
          back.yaw = -Math.PI / 2;
          back.step(gas, DT);
        }
        expect(ground.surface(back.x, back.z, back.y), `${spec.id} ${JSON.stringify(setup)}`).not.toBe('ford');
      }
  });
  it('is over the roof before somebody is rescued, whatever they drive', () => {
    for (const spec of CAR_SPECS) {
      const { shell, cabin } = carParts(spec);
      let roof = 0;
      for (const g of [shell, cabin])
        if (g) roof = Math.max(roof, ...(g.attributes.position.array as Float32Array).filter((_, i) => i % 3 === 1));
      expect(drownsAt(spec), spec.id).toBeGreaterThan(Math.min(3, roof) - 0.05);
    }
  });
  it('is the same for everybody in a chase and in a game: nobody finds a place in it where the others cannot come', () => {
    for (const spec of CAR_SPECS) expect(drownsAt(spec), spec.id).toBeGreaterThan(SHARED_DEPTH);
    expect(TOO_DEEP).toBeGreaterThan(SHARED_DEPTH);
  });
  it('is forgotten as soon as a car is put somewhere else, or it would be rescued again and again', () => {
    const { car } = out(CAR_SPECS[0]);
    expect(car.depth).toBeGreaterThan(1);
    car.place(0, 0, 0);
    expect([car.depth, car.wading]).toEqual([0, false]);
  });
});
