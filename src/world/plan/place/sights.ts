import { LANE, ROAD_HALF } from '../grid';
import { land } from '../island/land';
import { chance } from '../island/noise';
import type { Place, Stand } from '../island/places';
import { PLOT, Plants } from '../island/plants';
import type { Star } from '../types';
import { chosenPlace } from './chosen';
import { isWet, type Named, planPlace, stopBeside, streetNear } from './country';
import type { Use } from './format';
import { inVillage } from './village';

const LOOK: Record<Use, [icon: string, name: string, hint: string]> = {
  church: ['⛪', 'The church', 'Look for a tower and listen for bells.'],
  school: ['🏫', 'The school', 'Somebody has homework to do there.'],
  kindergarten: ['🧸', 'The kindergarten', 'Small chairs, loud songs.'],
  fire: ['🚒', 'The fire station', 'Red doors, big engines.'],
  police: ['🚓', 'The police station', 'Better drive slowly there.'],
  doctor: ['🩺', 'The doctor', 'For scratched knees and hiccups.'],
  food: ['🍽️', 'Somewhere to eat', 'Follow your nose.'],
  fuel: ['⛽', 'The petrol station', 'Glug, glug, glug.'],
  repair: ['🔧', 'The car workshop', 'They know every noise a car can make.'],
  shop: ['🛒', 'The shop', 'Somebody has run out of milk.'],
  public: ['📚', 'A house for everybody', 'Everybody may go in there.'],
};
/** How many places and stars there are to find at most. */
const PLACES = 16,
  STARS = 20;
/** So many metres before a place the car stands after a jump. */
const ARRIVE = 24;

/**
 * On the street, so many metres before something, in the lane that leads there. Not right in front of it: there may be a
 * ring, and a job would begin at once.
 */
export function standBefore(x: number, z: number, metres: number): Stand | undefined {
  const street = streetNear(x, z),
    stop = stopBeside(x, z);
  if (!street || !stop) return undefined;
  const { road, s, dx, dz } = street,
    { points, length, half } = road,
    side = Math.sin(stop.yaw!) * dx + Math.cos(stop.yaw!) * dz > 0 ? 1 : -1,
    // Where the street begins too close behind, one comes from the other end.
    turned =
      side > 0 ? (s > metres + 6 || s > length / 2 ? 1 : -1) : length - s > metres + 6 || s < length / 2 ? -1 : 1,
    way = road.oneWay ? 1 : turned,
    from = Math.min(length - 5, Math.max(5, s - way * metres)),
    i = Math.max(
      1,
      points.findIndex((p) => p.s >= from),
    ),
    a = points[i - 1],
    b = points[i],
    long = b.s - a.s || 1,
    t = (from - a.s) / long,
    fx = ((b.x - a.x) / long) * way,
    fz = ((b.z - a.z) / long) * way,
    lane = half * (LANE / ROAD_HALF);
  return {
    x: a.x + (b.x - a.x) * t - fz * lane,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t + fx * lane,
    yaw: Math.atan2(fx, fz),
  };
}
const idOf = ({ use, name, building }: Named) =>
  `${use}-${(name ?? `${Math.round(building.x)}-${Math.round(building.z)}`)
    .normalize('NFD')
    .replace(/ł/gi, 'l')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase()}`;

/** What there is to find on the map of a real place: its church, its school, its shops. */
export function placeSights(): Place[] {
  const all: Place[] = [],
    { named } = planPlace(),
    order = Object.keys(LOOK) as Use[];
  // One of each kind first, then the others
  const turn = (n: Named) => named.filter((o) => o.use === n.use).indexOf(n) * 20 + order.indexOf(n.use);
  for (const n of [...named].sort((a, b) => turn(a) - turn(b))) {
    const { x, z } = n.building,
      stop = stopBeside(x, z),
      arrive = standBefore(x, z, ARRIVE),
      id = idOf(n),
      [icon, name, hint] = LOOK[n.use];
    if (!arrive || !stop || all.length >= PLACES || all.some((p) => p.id === id || Math.hypot(p.x - x, p.z - z) < 30))
      continue;
    // So close that one has to be in front of it
    const reach = Math.hypot(stop.x - x, stop.z - z) + 12;
    all.push({ id, icon, name: n.name ?? name, hint, x, z, reach, arrive });
  }
  return all;
}

/**
 * A number for the save, made of the place in steps of 10 m. When a map is made again, its list of stars may have another
 * order, and a found one has to stay found.
 */
const starId = (x: number, z: number) => (Math.round(x / 10) + 1000) * 10_000 + Math.round(z / 10) + 1000;

/** Stars beside field tracks, behind houses and at the ends of roads: spread over the whole map. */
export function placeStars(): Star[] {
  const { taken, trees, buildings } = planPlace(),
    plants = new Plants(taken, trees),
    /** Nothing solid within a few metres. */
    clear = (x: number, z: number) =>
      buildings.every((b) => Math.hypot(b.x - x, b.z - z) > Math.hypot(b.w, b.d) / 2 + 3) &&
      [-1, 0, 1].every((i) =>
        [-1, 0, 1].every((j) =>
          plants
            .plot(Math.floor(x / PLOT) + i, Math.floor(z / PLOT) + j)
            .every((p) => Math.hypot(p.x - x, p.z - z) > 3.5),
        ),
      );
  const spots = land.roads.roads
      .filter((r) => r.length > 90 && r.kind !== 'motorway' && r.kind !== 'slip')
      .flatMap((road) => {
        // Chance belongs to the place, so that a new street elsewhere on the map moves no star here.
        const middle = road.points[road.points.length >> 1],
          luck = (n: number) => chance(Math.round(middle.x / 10), Math.round(middle.z / 10), 55 + n),
          i = Math.floor(road.points.length * (0.3 + luck(1) * 0.4)),
          p = road.points[i],
          q = road.points[i + 1] ?? p,
          l = Math.hypot(q.x - p.x, q.z - p.z) || 1,
          off = (road.half + 6 + luck(2) * 14) * (luck(3) < 0.5 ? -1 : 1),
          x = p.x - ((q.z - p.z) / l) * off,
          z = p.z + ((q.x - p.x) / l) * off;
        return p.over || isWet(x, z) || !clear(x, z) || land.roads.near(x, z, 2)
          ? []
          : [{ x, y: land.height(x, z) + 1.3, z, id: starId(x, z) }];
      }),
    chosen: Star[] = [];
  // Always the one that is furthest from all the others
  while (spots.length && chosen.length < STARS) {
    const room = (s: Star) =>
        Math.min(...chosen.map((c) => Math.hypot(c.x - s.x, c.z - s.z)), inVillage(s.x, s.z) ? 1e5 : 1e4),
      best = spots.reduce((a, b) => (room(b) > room(a) ? b : a));
    chosen.push(best);
    spots.splice(spots.indexOf(best), 1);
  }
  return chosen;
}
/** Everybody knows where the pizza is. */
export function placeHome(): Place {
  const { pizzeria } = planPlace().roles,
    { name } = chosenPlace()!;
  return {
    id: 'home',
    icon: '🍕',
    name,
    hint: '',
    x: pizzeria.x,
    z: pizzeria.z,
    reach: 60,
    arrive: standBefore(pizzeria.x, pizzeria.z, ARRIVE)!,
  };
}
