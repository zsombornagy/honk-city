import type { Dot } from '../island/curve';
import type { Way } from '../island/drawing';
import type { PlaceMap, PlaceRoad } from './format';

/** Roads shorter than this climb evenly: there is no room for hills on them. */
const SHORT = 70;
/** A bridge over a road goes up on so many metres and is level then: one bridge often crosses several roads. */
const RAMP = 85;
const NAMELESS: Record<PlaceRoad['kind'], string> = {
  road: 'Main road',
  village: 'Side street',
  dirt: 'Field track',
  motorway: 'Motorway',
  slip: 'Motorway exit',
};
export const nodeId = (n: number) => `n${n}`;

/** The roads of a real place as the road net wants them. Names repeat: one street can have many pieces. */
export function placeWays(map: PlaceMap): { NODES: Record<string, { at: Dot }>; WAYS: Way[] } {
  const NODES: Record<string, { at: Dot }> = {};
  for (const [i, at] of map.nodes.entries()) NODES[nodeId(i)] = { at };
  const WAYS = map.roads.map((r): Way => {
    const line = [map.nodes[r.from], ...r.via, map.nodes[r.to]],
      length = line.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0);
    return {
      name: r.name || NAMELESS[r.kind],
      kind: r.kind,
      from: nodeId(r.from),
      to: nodeId(r.to),
      via: r.via,
      oneWay: r.oneWay,
      even: length < SHORT,
      // Real roads go up real hills: as steep as they are.
      steepest: 0.12,
      over: length < SHORT ? undefined : r.over?.map((o) => ({ kind: 'bridge', ...o, ramp: o.rise > 3 ? RAMP : 10 })),
    };
  });
  return { NODES, WAYS };
}
