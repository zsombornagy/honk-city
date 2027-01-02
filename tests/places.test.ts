import { describe, expect, it } from 'vitest';
import { IN_HONK_CITY } from '../src/rules/goals';
import { COURSES, Job, jobById, RACES } from '../src/rules/jobs';
import { makeColliders } from '../src/world/colliders';
import { addIslandColliders } from '../src/world/island';
import {
  atHonkCity,
  freshWater,
  ISLAND_STARS,
  land,
  makeLayout,
  NETWORK,
  PLACES,
  pathLength,
  planCountry,
  route,
} from '../src/world/plan';

const layout = makeLayout(),
  walls = makeColliders(layout);
addIslandColliders(walls);

describe('places to find', () => {
  it('have names of their own, and a road to arrive on with nothing in the way', () => {
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
    for (const { id, arrive } of PLACES) {
      expect(land.surface(arrive.x, arrive.z, arrive.y + 1), id).toMatch(/road|dirt/);
      expect(Math.abs(land.height(arrive.x, arrive.z, arrive.y + 1) - arrive.y), id).toBeLessThan(0.6);
      expect(walls.hit(arrive.x, arrive.z, 1.6, arrive.y + 0.5), id).toBeUndefined();
    }
  });
  it('can be seen from a road that leads there', () => {
    for (const { id, x, z, reach } of PLACES) expect(NETWORK.nearest({ x, z }).d, id).toBeLessThan(reach);
  });
});

describe('the stars of the island', () => {
  it('are as many as the goals say, and so are the places and races', () => {
    expect({
      stars: layout.stars.length + ISLAND_STARS.length,
      places: PLACES.length,
      races: RACES.length,
    }).toEqual(IN_HONK_CITY);
  });
  it('lie where a car can get', () => {
    const bad: string[] = [];
    ISLAND_STARS.forEach(({ x, y, z }, i) => {
      const name = `star ${i} at ${Math.round(x)}, ${Math.round(z)}`,
        floor = land.height(x, z, y),
        steep = Math.max(
          Math.abs(land.height(x + 3, z, y) - land.height(x - 3, z, y)),
          Math.abs(land.height(x, z + 3, y) - land.height(x, z - 3, y)),
        );
      if (Math.abs(y - 1.3 - floor) > 0.3) bad.push(`${name}: ${(y - 1.3 - floor).toFixed(1)} m over the ground`);
      if (steep / 6 > 0.45) bad.push(`${name}: too steep, ${(steep / 6).toFixed(2)}`);
      if (walls.hit(x, z, 2, y - 0.8)) bad.push(`${name}: something stands there`);
      if (freshWater(x, z) !== undefined && !land.roads.overAt(x, z)) bad.push(`${name}: in the water`);
      if (floor < 0 || atHonkCity(x, z)) bad.push(`${name}: in the sea`);
    });
    expect(bad).toEqual([]);
  });
  it('are not next to each other', () => {
    ISLAND_STARS.forEach((a, i) =>
      ISLAND_STARS.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(40)),
    );
  });
});

describe('the roads of the island', () => {
  it('have nothing standing in a lane, not even on bridges and in gates', () => {
    const bad = new Set<string>();
    for (const edge of NETWORK.edges)
      if (edge.road)
        for (let s = 0; s <= edge.length; s += 1.5)
          for (const side of [-1, 1]) {
            const { x, y, z, dx, dz } = NETWORK.along(edge, s),
              at = { x: x - dz * edge.lane * side, z: z + dx * edge.lane * side };
            if (walls.hit(at.x, at.z, 1.25, y + 0.5))
              bad.add(`${edge.name} at ${Math.round(at.x / 4) * 4}, ${Math.round(at.z / 4) * 4}`);
          }
    expect([...bad]).toEqual([]);
  });
  it('lead to every house', () => {
    const bad = planCountry().buildings.filter(({ stop, sign, kind }) => {
      // A station has a yard of its own, see train.test.ts.
      if (kind === 'windmill' || kind === 'statue' || kind === 'station') return false;
      const { d, edge } = NETWORK.nearest(stop);
      return d > edge.half || walls.hit(stop.x, stop.z, 1.6, land.height(stop.x, stop.z) + 0.5) || sign === '';
    });
    expect(bad.map((b) => `${b.kind} ${b.stop.label}: ${Math.round(b.stop.x)}, ${Math.round(b.stop.z)}`)).toEqual([]);
  });
});

describe('races on the island', () => {
  it.each(COURSES.map((c) => [c.name, c] as const))('%s follows the road from gate to gate', (_, course) => {
    let at = course.start,
      sum = 0;
    for (const gate of course.gates) {
      const way = pathLength(route(at, gate));
      // Nobody should have to turn around or take a long way between two gates.
      expect(way).toBeLessThan(520);
      sum += way;
      at = gate;
    }
    expect(sum).toBeGreaterThan(500);
  });
});

describe('jobs on the island', () => {
  it.each(['post', 'eggs', 'hikers'])('%s leads far away and can be done in time', (id) => {
    const job = jobById(id);
    for (let level = 0; level < 12; level++) {
      const from = job.startsAt(layout),
        round = new Job(job, { layout, from, level });
      let at = from;
      while (!round.done) {
        const { spot } = round.stop;
        expect(land.surface(spot.x, spot.z, (spot.y ?? 1e4) + 1), `${id}: ${spot.label}`).toMatch(/road|dirt/);
        expect(round.limit * 8).toBeGreaterThan(pathLength(route(at, spot)));
        at = spot;
        round.arrive();
      }
      expect(round.earned).toBeGreaterThan(10);
    }
  });
});
