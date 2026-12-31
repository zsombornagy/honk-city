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

/** Everybody has a place of their own at the start: in cops and robbers one looks at the back of the robber. */
export function startPlace(match: MatchState, me: number): Stand | undefined {
  if (match.game === 'cops') {
    const edge = NETWORK.edges[match.place];
    if (!edge) return undefined;
    if (me === match.robber) return standOn(edge, ROW * 1.5 + LEAD, 1, 1);
    const slot = match.players.filter((id) => id !== match.robber).indexOf(me);
    return standOn(edge, ROW * 1.5 - rowOf(slot), 1, sideOf(slot));
  }
  const course = COURSES.find((c) => c.id === match.course);
  if (!course) return undefined;
  const { edge, s } = NETWORK.nearest(course.start),
    { x, z, dx, dz } = NETWORK.along(edge, s),
    to = route(course.start, course.gates[0])[1] ?? course.gates[0],
    way = (to.x - x) * dx + (to.z - z) * dz < 0 ? -1 : 1,
    slot = match.players.indexOf(me);
  return standOn(edge, s - way * rowOf(slot), way, sideOf(slot));
}
