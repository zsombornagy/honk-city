import { Group } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { PlaceCountry } from '../src/world/plan/place/country';
import { type PlaceMap, readPlace } from '../src/world/plan/place/format';
import { village } from './fixtures/village';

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

/** The game as it is on the map of a real place: every file is loaded again after the map was chosen. */
async function there(map: PlaceMap) {
  vi.resetModules();
  (await import('../src/world/plan/place/chosen')).choosePlace(map);
  const plan = await import('../src/world/plan'),
    { stopBeside } = await import('../src/world/plan/place/country'),
    { COURSES, Job, JOBS } = await import('../src/rules/jobs'),
    { makeColliders } = await import('../src/world/colliders'),
    { addIslandColliders } = await import('../src/world/island'),
    layout = plan.makeLayout(),
    walls = makeColliders(layout);
  addIslandColliders(walls);
  return { plan, stopBeside, COURSES, Job, JOBS, layout, walls, country: plan.planCountry() as PlaceCountry };
}
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('a map file', () => {
  it('is read as it is', () => {
    const map = village();
    expect(readPlace(JSON.parse(JSON.stringify(map)))).toEqual(map);
  });
  const broken: [string, (m: PlaceMap) => unknown][] = [
    ['This is not a map', () => null],
    ['This is not a map', () => ({ type: 'FeatureCollection' })],
    ['newer game', (m) => ({ ...m, version: 2 })],
    ['no proper id', (m) => ({ ...m, id: '__proto__' })],
    ['no proper id', ({ id: _, ...m }) => m],
    ['no proper id', (m) => ({ ...m, id: null })],
    ['no proper id', (m) => ({ ...m, id: 123 })],
    ['no proper id', (m) => ({ ...m, id: ['abc'] })],
    ['too big', (m) => ({ ...m, land: { ...m.land, east: 90_000 } })],
    ['too small', (m) => ({ ...m, land: { west: -50, east: 50, north: -50, south: 50 } })],
    ['hills', (m) => ({ ...m, heights: { ...m.heights, values: m.heights.values.slice(1) } })],
    ['hills', (m) => ({ ...m, heights: { ...m.heights, values: m.heights.values.map(() => Number.NaN) } })],
    ['no roads', (m) => ({ ...m, roads: [] })],
    ['road of the map', (m) => ({ ...m, roads: [{ ...m.roads[0], to: 99 }] })],
    ['road of the map', (m) => ({ ...m, roads: [{ ...m.roads[0], kind: 'canal' }] })],
    ['no streets', (m) => ({ ...m, roads: m.roads.filter((r) => r.kind === 'dirt') })],
    ['no houses', (m) => ({ ...m, buildings: [] })],
    ['house of the map', (m) => ({ ...m, buildings: [{ ...m.buildings[0], w: -4 }] })],
    ['river', (m) => ({ ...m, rivers: [{ wide: 10, line: [[0, 0]] }] })],
  ];
  it('may have a number for a name, as long as it is a text', () => {
    expect(readPlace({ ...village(), id: '123' }).id).toBe('123');
  });
  it.each(broken)('says “%s” when something is wrong', (text, spoil) => {
    expect(() => readPlace(spoil(village()))).toThrow(text);
  });
  it('has to be chosen before the world is planned', async () => {
    vi.resetModules();
    const { choosePlace, chosenPlace } = await import('../src/world/plan/place/chosen');
    chosenPlace();
    expect(() => choosePlace(village())).toThrow('too late');
  });
});

describe('a village that does not exist', () => {
  let world: Awaited<ReturnType<typeof there>>;
  beforeAll(async () => {
    world = await there(village());
  });

  it('is not Honk City', () => {
    const { plan, layout, JOBS } = world;
    expect([plan.HONK_CITY, plan.MAP_ID, plan.MAP_NAME]).toEqual([false, 'nowhere', 'Nowhere']);
    expect(plan.NETWORK.edges.every((e) => e.road)).toBe(true);
    expect([layout.blocks, layout.buildings, layout.props]).toEqual([[], [], []]);
    expect(JOBS.map((j) => j.id)).not.toContain('post');
    expect(plan.atHonkCity(0, 0)).toBe(false);
  });
  it('is an island: sea all around, and land under every house', () => {
    const { plan, country } = world,
      { west, east, north, south } = plan.WORLD;
    for (let k = 0; k <= 1; k += 0.05) {
      const x = west + (east - west) * k,
        z = north + (south - north) * k;
      for (const [u, v] of [
        [x, north],
        [x, south],
        [west, z],
        [east, z],
      ])
        expect(plan.wildHeight(u, v)).toBeLessThan(plan.SEA);
    }
    for (const b of country.buildings) expect(b.y, `${b.kind} at ${b.x}, ${b.z}`).toBeGreaterThan(1);
  });
  it('has its houses beside the roads, and drops one that stands on a road', () => {
    const { plan, country } = world,
      wanted = village().buildings;
    expect(country.buildings.length).toBeLessThan(wanted.length);
    expect(country.buildings.length).toBeGreaterThan(wanted.length * 0.8);
    for (const b of country.buildings)
      for (const [i, j] of [
        [0, 0],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const a = (i * b.w) / 2,
          o = (j * b.d) / 2,
          c = Math.cos(b.yaw!),
          s = Math.sin(b.yaw!);
        expect(plan.land.roads.near(b.x + a * c + o * s, b.z - a * s + o * c, 0.5), b.stop.label).toBeUndefined();
      }
  });
  it('gives every job a building, real ones first', () => {
    const { roles, named } = world.country;
    expect(roles.school.stop.label).toBe('Little School');
    expect(roles.pizzeria.sign).toBe('SOUP HOUSE');
    // Nobody here has one of these: a house was taken.
    for (const role of ['hospital', 'policeStation', 'fireStation', 'garage'] as const)
      expect(roles[role].kind).toBe(role);
    expect(named.find((n) => n.use === 'church')!.building).toMatchObject({ w: 14, d: 26 });
  });
  it('has rings on the streets that do not lie on each other, and nothing in them', () => {
    const { plan, layout, JOBS, walls } = world,
      rings = [...JOBS.map((j) => ({ id: j.id, ...j.startsAt(layout) })), { id: 'garage', ...layout.garage.stop }];
    for (const [i, a] of rings.entries()) {
      expect(plan.NETWORK.nearest(a).d, a.id).toBeLessThan(4);
      expect(walls.hit(a.x, a.z, 1.2, plan.land.height(a.x, a.z) + 0.5), a.id).toBeUndefined();
      for (const b of rings.slice(i + 1)) expect(apart(a, b), `${a.id} and ${b.id}`).toBeGreaterThan(20);
    }
  });
  it('begins on the street, and not in a ring', () => {
    const { plan, layout, JOBS, walls } = world,
      stands = [layout.start, ...[plan.HOME, ...plan.PLACES].map((p) => p.arrive)];
    for (const { x, y, z } of stands) {
      expect(plan.NETWORK.nearest({ x, z }).d).toBeLessThan(4);
      expect(Math.abs(plan.land.height(x, z, y + 1) - y)).toBeLessThan(0.5);
      expect(walls.hit(x, z, 1.4, y + 0.5)).toBeUndefined();
    }
    const { x, y, z, yaw } = layout.start,
      way = plan.route({ x, z }, layout.pizzeria.stop, { x: Math.sin(yaw), z: Math.cos(yaw) });
    expect(y).toBeGreaterThan(0);
    // Straight ahead, without turning around
    expect(plan.pathLength(way)).toBeLessThan(60);
    for (const j of JOBS) expect(apart(layout.start, j.startsAt(layout)), j.id).toBeGreaterThan(12);
  });
  it('plans every job there', () => {
    const { layout, JOBS, Job } = world;
    for (const definition of JOBS)
      for (let round = 0; round < 5; round++) {
        const job = new Job(definition, { layout, from: definition.startsAt(layout), level: round });
        expect(job.stops.length, definition.id).toBeGreaterThan(0);
        for (const { spot } of job.stops) expect(Number.isFinite(spot.x + spot.z), definition.id).toBe(true);
        if (definition.id !== 'thief') expect(job.length, definition.id).toBeGreaterThan(200);
      }
  });
  it('has races around the village, with gates on the road and not on a crossing', () => {
    const { plan, COURSES } = world;
    expect(COURSES.length).toBeGreaterThan(0);
    expect(new Set(COURSES.map((c) => c.id)).size).toBe(COURSES.length);
    const crossings = [...plan.NETWORK.nodes.values()].filter((n) => n.edges.length > 2);
    for (const { gates } of COURSES)
      for (const g of gates) {
        expect(plan.NETWORK.nearest(g).d).toBeLessThan(1);
        for (const n of crossings) expect(apart(n, g)).toBeGreaterThan(15);
      }
  });
  it('hides stars and places that a car can get to', () => {
    const { plan, walls } = world;
    expect(plan.ISLAND_STARS.length).toBeGreaterThan(5);
    for (const { x, y, z } of plan.ISLAND_STARS) {
      expect(plan.freshWater(x, z)).toBeUndefined();
      expect(plan.coast(x, z)).toBeGreaterThan(5);
      expect(Math.abs(y - 1.3 - plan.land.height(x, z))).toBeLessThan(0.3);
      expect(walls.hit(x, z, 1.5, y - 0.8), `star at ${x}, ${z}`).toBeUndefined();
      expect(plan.NETWORK.nearest({ x, z }).d).toBeLessThan(40);
    }
    expect(plan.PLACES.map((p) => p.name).sort()).toEqual([
      'Little School',
      'Soup House',
      'Święty Józef',
      'Żabka & Sons',
    ]);
  });
  it('has rivers that never flow uphill, and lie lower than the land beside them', () => {
    const { plan } = world,
      [river] = plan.placeWaters!.rivers;
    for (const [i, p] of river.points.entries()) {
      // Near the coast the land goes down to the beach, and the river has to go with it.
      if (i && plan.coast(river.points[i - 1].x, river.points[i - 1].z) > 60)
        expect(p.level).toBeLessThanOrEqual(river.points[i - 1].level + 1e-6);
      if (plan.coast(p.x, p.z) > 40) expect(plan.wildHeight(p.x, p.z)).toBeLessThan(p.level);
    }
    const [pond] = plan.placeWaters!.ponds;
    expect(plan.freshWater(185, 150)).toBe(pond.level);
    expect(plan.freshWater(250, 150)).toBeUndefined();
  });
  it('carries the road over the river and over the motorway', () => {
    const { plan } = world,
      street = plan.NETWORK.edges.filter((e) => e.name === 'Long Street'),
      top = street.flatMap((e) => e.points).reduce((a, b) => (Math.abs(b.x - 580) < Math.abs(a.x - 580) ? b : a)),
      m1 = plan.NETWORK.edges.find((e) => e.name === 'M1')!,
      below = m1.points.reduce((a, b) => (Math.abs(b.z) < Math.abs(a.z) ? b : a));
    expect(top.y - below.y).toBeGreaterThan(4.5);
    expect(plan.land.height(-392, 48)).toBeGreaterThan(plan.freshWater(-392, 90)!);
  });
  it('has nothing standing in a lane', () => {
    const { plan, walls } = world,
      bad = new Set<string>();
    for (const edge of plan.NETWORK.edges)
      for (let s = 0; s <= edge.length; s += 2)
        for (const side of [-1, 1]) {
          const { x, y, z, dx, dz } = plan.NETWORK.along(edge, s),
            at = { x: x - dz * edge.lane * side, z: z + dx * edge.lane * side };
          if (walls.hit(at.x, at.z, 1.2, y + 0.5)) bad.add(`${edge.name} at ${Math.round(at.x)}, ${Math.round(at.z)}`);
        }
    expect([...bad]).toEqual([]);
  });

  it('sends nobody the wrong way down a motorway', async () => {
    const { plan } = world,
      m1 = plan.NETWORK.edges.filter((e) => e.name === 'M1'),
      { CountryTraffic } = await import('../src/world/countryTraffic'),
      traffic = new CountryTraffic(14),
      me = { x: 580, y: 0, z: 200, vx: 0, vz: 0, r: 1 };
    let seen = 0;
    for (let t = 0; t < 90; t += 1 / 20) {
      traffic.update(1 / 20, t, me);
      for (const c of traffic.cars) {
        const { edge, s, d } = plan.NETWORK.nearest(c);
        if (!m1.includes(edge) || d > 3 || Math.abs(c.y - plan.NETWORK.along(edge, s).y) > 2) continue;
        const { dx, dz } = plan.NETWORK.along(edge, s);
        expect(Math.sin(c.yaw) * dx + Math.cos(c.yaw) * dz).toBeGreaterThan(0);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(100);
  });
  it('lets the thief drive on the streets and away from the player', async () => {
    const { plan } = world,
      { makeEscape } = await import('../src/game/pursuit/escape'),
      me = { x: 60, z: 20 };
    for (let round = 0; round < 12; round++) {
      const run = makeEscape(),
        car = run.begin(me);
      expect(apart(car, me)).toBeGreaterThan(60);
      const been = new Set<string>();
      for (let step = 0; step < 900; step++) {
        const to = run.aim(car, me),
          far = apart(to, car);
        expect(far).toBeLessThan(30);
        car.x += ((to.x - car.x) / (far || 1)) * Math.min(far, 0.8);
        car.z += ((to.z - car.z) / (far || 1)) * Math.min(far, 0.8);
        const { d, edge } = plan.NETWORK.nearest(car);
        expect(d).toBeLessThan(edge.half + 3);
        been.add(`${Math.round(car.x / 40)},${Math.round(car.z / 40)}`);
      }
      expect(been.size, 'it went somewhere').toBeGreaterThan(6);
    }
  });
  it('turns the wrong way into a one-way road only when there is no other way', () => {
    const { plan } = world,
      [m1] = plan.NETWORK.edges.filter((e) => e.name === 'M1'),
      a = plan.NETWORK.along(m1, 200),
      b = plan.NETWORK.along(m1, 400);
    expect(plan.pathLength(plan.route(a, b))).toBeCloseTo(200, -1);
    // The only way there is back along the same road.
    expect(plan.route(b, a).length).toBeGreaterThan(1);
  });
});

it('Honk City is there again when no map is chosen', async () => {
  vi.resetModules();
  const plan = await import('../src/world/plan');
  expect([plan.HONK_CITY, plan.MAP_ID, plan.placeWaters]).toEqual([true, 'honkCity', undefined]);
});

describe('places that are different', () => {
  it('gets its police station in a big house, when there is no real one', async () => {
    const map = village(),
      big = { x: -175, z: -45, w: 30, d: 18, yaw: 0, kind: 'house' as const };
    const { country } = await there({ ...map, buildings: [...map.buildings, big] });
    const { roles } = country;
    expect(Object.values(roles).some((b) => apart(b, big) < 27)).toBe(true);
  });
  it('stops in the direction of a one-way street, on both sides of it', async () => {
    const map = village(),
      roads = map.roads.map((r) => (r.name === 'Pear Lane' ? { ...r, oneWay: true } : r));
    const { plan, stopBeside } = await there({ ...map, roads });
    const { standBefore } = await import('../src/world/plan/place/sights');
    let seen = 0;
    for (const { x, z, address } of map.buildings) {
      if (!address?.startsWith('Pear Lane')) continue;
      for (const s of [stopBeside(x, z)!, standBefore(x, z, 24)!]) {
        const { edge, s: at } = plan.NETWORK.nearest(s);
        if (edge.name !== 'Pear Lane') continue;
        const { dx, dz } = plan.NETWORK.along(edge, at);
        expect(Math.sin(s.yaw!) * dx + Math.cos(s.yaw!) * dz).toBeGreaterThan(0.9);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(5);
  });
  it('is refused when it has too few houses for the jobs', async () => {
    const map = village(),
      houses = map.buildings.filter((b) => b.address);
    const { layout } = await there({ ...map, buildings: houses.slice(0, 24) });
    expect(layout.homes.length).toBeGreaterThanOrEqual(12);
    await expect(there({ ...map, buildings: houses.slice(0, 14) })).rejects.toThrow('too few houses');
  });
  it('keeps its stars when the map is made again with a new street', async () => {
    const map = village(),
      ids = async (m: PlaceMap) => (await there(m)).plan.ISLAND_STARS.map((s) => s.id!);
    const before = await ids(map),
      street = { name: 'New Lane', kind: 'dirt' as const, from: 9, to: 0, via: [[-690, 250]] as [number, number][] };
    const after = await ids({ ...map, roads: [street, ...map.roads] });
    expect(new Set(before).size).toBe(before.length);
    expect(before.filter((id) => !after.includes(id))).toEqual([]);
  });
  it('has dry islands in its ponds', async () => {
    const map = village(),
      box = (r: number): [number, number][] => [
        [-650 - r, -250 - r],
        [-650 + r, -250 - r],
        [-650 + r, -250 + r],
        [-650 - r, -250 + r],
      ];
    const { plan } = await there({ ...map, ponds: [box(60)], islands: [box(20)] });
    expect(plan.freshWater(-650, -250)).toBeUndefined();
    expect(plan.freshWater(-650, -210)).toBeDefined();
    expect(plan.land.height(-650, -250)).toBeGreaterThan(plan.freshWater(-650, -210)!);
  });
  it('has no very big cat that nobody can see', async () => {
    await there(village());
    const { Cats } = await import('../src/world/hideouts/cats'),
      { HIDEOUTS } = await import('../src/world/plan'),
      all = new Cats([], () => undefined);
    let met = 0;
    all.onGiant = () => met++;
    const { x, z } = HIDEOUTS.bigCat;
    for (let t = 0; t < 20; t += 0.1) all.update(0.1, { x, y: 0, z, r: 1, vx: 0, vz: 0 });
    all.honk(x, z);
    expect(met).toBe(0);
  });
});

describe('a road that is strange', () => {
  it('without any length does no harm', async () => {
    const map = village();
    map.nodes.push([201, -450], [201, -450]);
    map.roads.push({ name: 'Nothing', kind: 'village', from: map.nodes.length - 2, to: map.nodes.length - 1, via: [] });
    const { plan } = await there(readPlace(JSON.parse(JSON.stringify(map)))),
      edge = plan.NETWORK.edges.find((e) => e.name === 'Nothing')!,
      { x, y, z } = plan.NETWORK.along(edge, 0);
    expect([x, y, z].every(Number.isFinite), `${[x, y, z]}`).toBe(true);
    expect(edge.points.every((p) => Number.isFinite(p.y))).toBe(true);
  });
  it('that ends where it begins is driven in the direction that was chosen', async () => {
    const map = village(),
      via: [number, number][] = [
        [-740, -100],
        [-620, -180],
        [-580, -50],
      ];
    map.roads.push({ name: 'Around', kind: 'village', from: 0, to: 0, via, oneWay: true });
    const { NETWORK, pathLength } = (await there(map)).plan,
      loop = NETWORK.edges.find((e) => e.name === 'Around')!,
      next = loop.a.edges.find((e) => e !== loop)!,
      on = (edge: typeof loop, s: number) => ({ edge, s, at: NETWORK.along(edge, s), d: 0 }),
      there60 = on(next, next.a === loop.a ? 60 : next.length - 60),
      out = NETWORK.way(on(loop, loop.length * 0.2), there60),
      // Into the loop, to a place shortly before its end: not backwards through the end either.
      back = NETWORK.way(there60, on(loop, loop.length * 0.8));
    expect(pathLength(out)).toBeGreaterThan(loop.length * 0.8);
    expect(pathLength(back)).toBeGreaterThan(loop.length * 0.8);
  });
});
