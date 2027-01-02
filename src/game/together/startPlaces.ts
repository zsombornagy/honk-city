import type { MatchState } from '../../link/messages';
import { COURSES } from '../../rules/jobs';
import { type Edge, NETWORK, route, type Stand } from '../../world/plan';

/** The robber is so many metres in front of the first police cars. */
const LEAD = 34;
/** Metres between two rows of cars at a start. */
const ROW = 9;
/** Streets that are long enough for everybody. */
const LONG_ENOUGH = 60;

/** Where cops and robbers can begin: the number of a street. */
export function pickStreet(chance: () => number = Math.random): number {
  const good = NETWORK.edges.filter(
    ({ length, road }) =>
      length > LONG_ENOUGH && (!road || (!road.oneWay && (road.kind === 'street' || road.kind === 'village'))),
  );
  return good[Math.floor(chance() * good.length)].id;
}
/** `s` metres along the edge, in the right or in the left lane, looking the way it is driven. */
function standOn(edge: Edge, s: number, way: number, side: number): Stand {
  const { x, y, z, dx, dz } = NETWORK.along(edge, Math.min(edge.length - 4, Math.max(4, s)));
  return {
    x: x - dz * way * edge.lane * side,
    y,
    z: z + dx * way * edge.lane * side,
    yaw: Math.atan2(dx * way, dz * way),
  };
}
const rowOf = (slot: number) => Math.floor(slot / 2) * ROW,
  sideOf = (slot: number) => (slot % 2 ? -1 : 1);

/** With paint everybody begins in the sky over Honk City, on a circle, and looks to its middle. */
export const SKY = { around: 340, high: 170, higher: 22 };
export function inTheSky(match: MatchState, me: number): Stand {
  const slot = Math.max(0, match.players.indexOf(me)),
    a = (slot / Math.max(1, match.players.length)) * Math.PI * 2;
  return {
    x: Math.sin(a) * SKY.around,
    // Not all at one height, or they would meet in the middle.
    y: SKY.high + slot * SKY.higher,
    z: Math.cos(a) * SKY.around,
    yaw: a + Math.PI,
  };
}
/** All in one street. Whoever is "it" stands behind the others and looks at their backs. */
export function behindTheOthers({ place, players, robber }: MatchState, me: number): Stand | undefined {
  const edge = NETWORK.edges[place];
  if (!edge) return undefined;
  if (me === robber) return standOn(edge, ROW, 1, 1);
  const slot = players.filter((id) => id !== robber).indexOf(me);
  return standOn(edge, ROW + LEAD - rowOf(slot), 1, sideOf(slot));
}
/** All in rows in one street, and nobody is special. */
export function inRows({ place, players }: MatchState, me: number): Stand | undefined {
  const edge = NETWORK.edges[place],
    slot = Math.max(0, players.indexOf(me));
  return edge && standOn(edge, ROW * 2 - rowOf(slot), 1, sideOf(slot));
}
/** Cops and robbers: the police look at the back of the robber. */
export function behindTheRobber({ place, players, robber }: MatchState, me: number): Stand | undefined {
  const edge = NETWORK.edges[place];
  if (!edge) return undefined;
  if (me === robber) return standOn(edge, ROW * 1.5 + LEAD, 1, 1);
  const slot = players.filter((id) => id !== robber).indexOf(me);
  return standOn(edge, ROW * 1.5 - rowOf(slot), 1, sideOf(slot));
}
/** In rows before the start of a course, looking to its first gate. */
export function onTheCourse({ course: id, players }: MatchState, me: number): Stand | undefined {
  const course = COURSES.find((c) => c.id === id);
  if (!course) return undefined;
  const { edge, s } = NETWORK.nearest(course.start),
    { x, z, dx, dz } = NETWORK.along(edge, s),
    to = route(course.start, course.gates[0])[1] ?? course.gates[0],
    way = (to.x - x) * dx + (to.z - z) * dz < 0 ? -1 : 1,
    slot = players.indexOf(me);
  return standOn(edge, s - way * rowOf(slot), way, sideOf(slot));
}
