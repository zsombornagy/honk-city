import { clamp, lerp } from '../../../core/math';
import { roadBed, wildHeight } from '../nature';
import { type Dot, nearestOn, through } from './curve';
import { smoothstep } from './noise';
import type { Road, RoadPoint } from './roadNet';

/** The railway goes once around the middle of the island and ends where it begins. First the coast, then east, then along the lake. */
const LINE: Dot[] = [
  [60, -434],
  [150, -431],
  [260, -442],
  [400, -452],
  [523, -450],
  [660, -438],
  [800, -424],
  [900, -421],
  [985, -430],
  [1052, -462],
  [1092, -525],
  [1108, -620],
  [1122, -720],
  [1130, -800],
  [1126, -885],
  [1108, -975],
  [1050, -1056],
  [955, -1095],
  [860, -1096],
  [760, -1092],
  [600, -1088],
  [430, -1082],
  [250, -1086],
  [80, -1080],
  [-50, -1050],
  [-130, -990],
  [-164, -910],
  [-165, -830],
  [-164, -740],
  [-157, -650],
  [-130, -570],
  [-97, -505],
  [-55, -453],
];
/** The river is crossed between these. */
const BRIDGE: { from: Dot; to: Dot } = { from: [482, -451], to: [566, -447] };

/**
 * Every station lies beside a road that crosses the rails: `way` is on which side of that road, seen in the direction of the line, and `side`
 * is 1 when its houses are on the right of the rails.
 */
export const STOPS = [
  { name: 'Honk Bridge', icon: '🌉', road: 'North Bridge', way: -1, side: -1 },
  { name: 'Tootopolis', icon: '🏙️', road: 'Tower Road', way: -1, side: 1 },
  { name: 'Old Crumbleton', icon: '🏰', road: 'Mill Road', way: 1, side: -1 },
  { name: 'Cactus Halt', icon: '🌵', road: 'Sandy Road', way: 1, side: 1 },
  { name: 'Lake Splosh', icon: '🌊', road: 'Lake Road', way: -1, side: 1 },
  { name: 'Cabbage Corner', icon: '🥬', road: 'Cabbage Road', way: -1, side: 1 },
] as const;
/** From the middle of the road to the middle of the station, and half of a platform. The train must not stand on the road. */
const TO_STATION = 46;
export const PLATFORM_HALF = 25;
/** The yard beside the platform: how far its middle is from the rails, half of its width, and half of its length without the round ends. */
export const YARD_OUT = 13.5;
const YARD_HALF = 7.5,
  YARD_LONG = 16;
/** Half of the short way from the yard to the road. */
const DRIVE_HALF = 3.5;

/** Half of the bed of stones. */
export const TRACK_HALF = 2;
/** Metres between two points, and how steep a train can climb. */
const STEP = 5,
  STEEPEST = 0.034;
/** The rails on the bridge are so many metres higher than the banks of the river. */
const OVER_BANK = 1.1;
/** So many metres before and behind a road the rails are as high as the road. */
const LEVEL = 7;
/** Rails cannot lean: so many metres of the road on both sides of them are level, and further out it finds back to its own height. */
const ROAD_LEVEL = 5,
  ROAD_BLEND = 34;

/** Where a road crosses the rails on the ground. */
export interface TrackCrossing {
  x: number;
  y: number;
  z: number;
  /** Metres along the rails, and along the road. */
  s: number;
  roadS: number;
  road: Road;
}

export interface Rails {
  track: Road;
  crossings: TrackCrossing[];
  /** Metres along the rails to the middle of each of the `STOPS`. */
  stops: number[];
  /** For each station the place in front of it, and the way from there to the road. */
  yards: Road[];
}

/** Makes a road level where it crosses the rails, and leaves its ends and its bridges as they are. */
function levelRoad({ road: { points, length }, roadS, y }: TrackCrossing) {
  for (const way of [-1, 1]) {
    const side = points.filter((p) => (p.s - roadS) * way > 0),
      fixed = side.filter((p) => p.over || p.s === 0 || p.s === length).map((p) => Math.abs(p.s - roadS)),
      room = Math.min(ROAD_BLEND, ...fixed);
    for (const p of side) {
      const d = Math.abs(p.s - roadS);
      if (d < room) p.y = lerp(y, p.y, smoothstep(ROAD_LEVEL, room, d));
    }
  }
}

/** The rails, as a road that no car knows of: it shapes the land in the same way. It meets the roads at their height, and
 * makes them level there. */
export function layTrack(roads: readonly Road[]): Rails {
  const line = through(LINE, STEP, true);
  line.push(line[0]);
  let s = 0;
  const points: RoadPoint[] = line.map((p, i) => {
      if (i) s += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z);
      return { x: p.x, z: p.z, y: roadBed(p.x, p.z), s, over: undefined };
    }),
    length = s,
    n = points.length - 1;
  const closest = ([x, z]: Dot) =>
    points.reduce(
      (best, p, i) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(points[best].x - x, points[best].z - z) ? i : best),
      0,
    );
  const from = closest(BRIDGE.from),
    to = closest(BRIDGE.to),
    // Over both banks, which are higher than the land behind them. Otherwise the beam would lie in the ground.
    deck = Math.max(...points.slice(from, to + 1).map((p) => wildHeight(p.x, p.z))) + OVER_BANK,
    crossings: TrackCrossing[] = [];
  for (const road of roads)
    for (let i = 1; i < road.points.length; i++)
      for (let j = 1; j <= n; j++) {
        const a = road.points[i - 1],
          b = road.points[i],
          c = points[j - 1],
          d = points[j],
          rx = b.x - a.x,
          rz = b.z - a.z,
          sx = d.x - c.x,
          sz = d.z - c.z,
          cross = rx * sz - rz * sx;
        if (!cross || Math.abs(c.x - a.x) + Math.abs(c.z - a.z) > 40) continue;
        const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / cross,
          u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / cross;
        if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
        crossings.push({
          x: a.x + rx * t,
          z: a.z + rz * t,
          y: lerp(a.y, b.y, t),
          s: lerp(c.s, d.s, u),
          roadS: lerp(a.s, b.s, t),
          road,
        });
      }
  crossings.sort((a, b) => a.s - b.s);
  crossings.forEach(levelRoad);
  /** Around the end of the line it goes on at the beginning. */
  const between = (a: number, b: number) => {
      const d = Math.abs(a - b);
      return Math.min(d, length - d);
    },
    stops = STOPS.map((stop) => {
      const crossing = crossings.find((c) => c.road.name === stop.road)!;
      return { y: crossing.y, s: (crossing.s + stop.way * TO_STATION + length) % length };
    }),
    // Level at the road, and all along the station beside it
    fixed = points.map(
      (p, i) =>
        // The bridge is one straight beam.
        (i >= from && i <= to ? deck : undefined) ??
        crossings.find((c) => between(c.s, p.s) < c.road.half + LEVEL)?.y ??
        stops.find((t) => between(t.s, p.s) < PLATFORM_HALF + LEVEL)?.y,
    );
  for (let round = 0; round < 400; round++) {
    const y = points.map((p) => p.y);
    for (let i = 0; i < n; i++)
      points[i].y = fixed[i] ?? (y[(i + n - 1) % n] + y[i] * 2 + y[i + 1 === n ? 0 : i + 1]) / 4;
    // In the first rounds only smoother, then also not steeper than allowed, from both sides
    if (round > 60) {
      const limit = (i: number, j: number) => {
        if (fixed[i] !== undefined) return;
        const most = (length / n) * STEEPEST;
        points[i].y = clamp(points[i].y, points[j].y - most, points[j].y + most);
      };
      for (let k = 0; k < 2 * n; k++) limit((k + 1) % n, k % n);
      for (let k = 2 * n; k > 0; k--) limit((k - 1) % n, k % n);
    }
    points[n].y = points[0].y;
  }
  for (let i = from; i < to; i++) points[i].over = 'bridge';
  const track: Road = {
    id: -1,
    name: 'Railway',
    kind: 'dirt',
    half: TRACK_HALF,
    from: '',
    to: '',
    points,
    length,
    oneWay: false,
  };
  /** A piece of flat ground that is shaped like a road. */
  const paved = (name: string, half: number, line: { x: number; y: number; z: number }[]): Road => {
    let s = 0;
    const points = line.map((p, i): RoadPoint => {
      if (i) s += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z);
      return { ...p, s, over: undefined };
    });
    return { ...track, name, kind: 'lane', half, points, length: s };
  };
  const yards = STOPS.flatMap(({ name, side, way, road: roadName }, i): Road[] => {
    const { s, y } = stops[i],
      at = (along: number) => {
        const p = onTrack(track, s - way * along);
        return { x: p.x - p.dz * YARD_OUT * side, z: p.z + p.dx * YARD_OUT * side, y };
      },
      { road, x, z } = crossings.find((c) => c.road.name === roadName)!,
      end = at(YARD_LONG),
      // Out on the road, on the side of the houses and as far from the rails as the middle of the yard
      { dx, dz } = onTrack(track, s - way * TO_STATION),
      gate = road.points.reduce((best, p) => {
        const off = (q: RoadPoint) =>
          Math.hypot(q.x - x, q.z - z) > 40 ? Infinity : Math.abs(((q.x - x) * -dz + (q.z - z) * dx) * side - YARD_OUT);
        return off(p) < off(best) ? p : best;
      }),
      // The last metres are as high as the road, or one would drive against its edge.
      far = Math.hypot(gate.x - end.x, gate.z - end.z),
      k = (road.half + 2.5) / far,
      kerb = { x: lerp(gate.x, end.x, k), y: gate.y, z: lerp(gate.z, end.z, k) };
    return [
      paved(
        name,
        YARD_HALF,
        [-1, -0.5, 0, 0.5, 1].map((k) => at(k * YARD_LONG)),
      ),
      paved(name, DRIVE_HALF, [
        end,
        { x: (end.x + kerb.x) / 2, y: (end.y + kerb.y) / 2, z: (end.z + kerb.z) / 2 },
        kerb,
        gate,
      ]),
    ];
  });
  return { track, crossings, stops: stops.map((t) => t.s), yards };
}

/** A place on the rails, and the direction there. Behind the end it goes on at the beginning. */
export function onTrack({ points, length }: Road, s: number) {
  const at = ((s % length) + length) % length;
  let low = 1,
    high = points.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (points[middle].s < at) low = middle + 1;
    else high = middle;
  }
  const p = points[low - 1],
    q = points[low],
    long = q.s - p.s,
    t = (at - p.s) / long;
  return {
    x: lerp(p.x, q.x, t),
    y: lerp(p.y, q.y, t),
    z: lerp(p.z, q.z, t),
    dx: (q.x - p.x) / long,
    dy: (q.y - p.y) / long,
    dz: (q.z - p.z) / long,
  };
}

/** Metres along the rails that are nearest to a place, and how far away they are. */
export function alongTrack({ points }: Road, x: number, z: number): { s: number; d: number } {
  let best = { s: 0, d: Infinity };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      { d, t } = nearestOn(a.x, a.z, b.x, b.z, x, z);
    if (d < best.d) best = { d, s: lerp(a.s, b.s, t) };
  }
  return best;
}
