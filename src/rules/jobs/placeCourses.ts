import { HOME, land, NETWORK, type Node, type Point, pathLength, route, type Spot } from '../../world/plan';
import type { Course } from './courses';

/** Three rounds that get longer: how far the corners are from the middle of the village, and the medal speeds. */
const ROUNDS: (Pick<Course, 'id' | 'name' | 'about' | 'speeds'> & { reach: number; every: number })[] = [
  {
    id: 'near',
    name: 'Village Dash',
    about: 'Once around the houses. The neighbours are watching!',
    reach: 330,
    every: 130,
    speeds: [12, 9.5, 7],
  },
  {
    id: 'middle',
    name: 'Round Trip',
    about: 'Out of the village and back in time for lunch.',
    reach: 850,
    every: 190,
    speeds: [15, 12, 9],
  },
  {
    id: 'far',
    name: 'The Long Way Round',
    about: 'As far as the map goes. Better take a sandwich.',
    reach: 1700,
    every: 230,
    speeds: [17, 13.5, 10],
  },
];
/** Gates stand this far from a crossing, and the start as far from other rings. */
const CLEAR = 16,
  START_CLEAR = 35;

const isStreet = (n: Node) => n.edges.some((e) => e.road?.kind === 'road' || e.road?.kind === 'village');

/** Points along a path, one after every `every` metres, with the direction of driving. */
function* walk(path: readonly Point[], every: number) {
  let left = every;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      long = Math.hypot(b.x - a.x, b.z - a.z);
    for (; left <= long; left += every) {
      const t = left / long;
      yield { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
    }
    left -= long;
  }
}

/** Race courses on the roads of a real place. Nobody drew them, so they are found: from the pizza around three corners. */
export function placeCourses(): Course[] {
  const nodes = [...NETWORK.nodes.values()].filter(isStreet),
    crossings = nodes.filter((n) => n.edges.length > 2),
    courses: Course[] = [];
  const goodGate = (p: Point) =>
    !land.roads.overAt(p.x, p.z, 4) && crossings.every((n) => Math.hypot(n.x - p.x, n.z - p.z) > CLEAR);
  for (const { reach, every, ...about } of ROUNDS) {
    const corners: Node[] = [];
    for (let k = 0; k < 3; k++) {
      const angle = 0.7 + (k * Math.PI * 2) / 3 + reach / 900,
        x = HOME.x + Math.sin(angle) * reach,
        z = HOME.z + Math.cos(angle) * reach,
        away = (n: Node) => Math.hypot(n.x - x, n.z - z);
      corners.push(nodes.reduce((a, b) => (away(b) < away(a) ? b : a)));
    }
    if (new Set(corners).size < 3) continue;
    const path = corners.flatMap((c, k) => route(c, corners[(k + 1) % 3]).slice(k ? 1 : 0)),
      steps = [...walk(path, 5)],
      first = steps.findIndex(
        (p) =>
          goodGate(p) &&
          Math.hypot(p.x - HOME.arrive.x, p.z - HOME.arrive.z) > START_CLEAR &&
          courses.every((c) => Math.hypot(p.x - c.start.x, p.z - c.start.z) > START_CLEAR),
      );
    if (first < 0 || pathLength(path) < reach * 2) continue;
    const gates: Spot[] = [];
    let since = 0;
    for (const p of steps.slice(first + 1)) {
      since += 5;
      if (since < every || !goodGate(p)) continue;
      since = 0;
      gates.push({ ...p, label: about.name });
    }
    if (gates.length < 4) continue;
    const { x, z, yaw } = steps[first],
      { lane } = NETWORK.nearest({ x, z }).edge,
      start = { x: x - Math.cos(yaw) * lane, z: z + Math.sin(yaw) * lane, yaw, label: about.name };
    courses.push({ ...about, start, gates, lap: true });
  }
  return courses;
}
