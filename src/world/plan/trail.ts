import { clamp, wrapAngle } from '../../core/math';
import type { Point } from './grid';
import { NETWORK } from './network';

/** Metres between two arrows. */
const APART = 4.5;
/** As far as arrows lie on the road. */
const REACH = 50;
/** No car can turn in a smaller circle, so the arrows do not either. */
const CIRCLE = 4.2;
/** The arrows aim at a place so far along the lane. More than the circle, or they could go round it for ever. */
const AIM = 6;
const STEP = 0.5;
/** Further from the middle of the road than this, the way to the road is a part of the way. */
const OFF_ROAD = 9;

/** The line that arrows follow: the right lane, all the way. */
export type Guide = readonly Point[];
/** An arrow on the road. `size` is 0..1: they grow in the distance and shrink in front of the car. */
export interface Arrow extends Point {
  yaw: number;
  size: number;
  /** Counts the arrows from the target, so each one keeps its number while the car drives. */
  id: number;
}

const between = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);

/** Makes a lane out of a way from `route`, which runs in the middle of the road. */
export function guideTo(path: readonly Point[]): Guide {
  if (path.length < 2) return [];
  const from = path[0],
    to = path.at(-1)!,
    start = NETWORK.nearest(from),
    end = NETWORK.nearest(to);
  const middle: Point[] = [start.at];
  for (const p of [...path.slice(1, -1), end.at]) if (between(p, middle.at(-1)!) > 0.5) middle.push(p);
  const lane = toTheRight(middle, start.edge.lane);
  if (start.d > OFF_ROAD) lane.unshift(from);
  if (end.d > OFF_ROAD) lane.push(to);
  return lane;
}

/** The same line, so many metres further to the right. */
export function toTheRight(line: readonly Point[], metres: number): Point[] {
  const sides = line.slice(1).map((p, i) => {
    const long = between(line[i], p);
    return { x: -(p.z - line[i].z) / long, z: (p.x - line[i].x) / long };
  });
  return line.map((p, i) => {
    const a = sides[i - 1] ?? sides[i],
      b = sides[i] ?? a;
    if (!a) return p;
    // In a corner both sides count. Where the way turns around there is no such place.
    const even = 1 + a.x * b.x + a.z * b.z,
      k = even < 0.3 ? 0 : metres / even;
    return { x: p.x + (a.x + b.x) * k, z: p.z + (a.z + b.z) * k };
  });
}

/** A place on a guide, by the metres from its start. The metres must not get smaller from question to question. */
function walkAlong(guide: Guide) {
  const ends = [0];
  for (let i = 1; i < guide.length; i++) ends.push(ends[i - 1] + between(guide[i - 1], guide[i]));
  let piece = 1;
  const at = (s: number): Point => {
    while (piece < guide.length - 1 && ends[piece] < s) piece++;
    const a = guide[piece - 1],
      b = guide[piece],
      t = clamp((s - ends[piece - 1]) / (ends[piece] - ends[piece - 1] || 1), 0, 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  };
  return { at, total: ends.at(-1)! };
}
/** Metres of the guide that lie behind the car. The guide is some moments old, and the car is further by now. */
function gone(guide: Guide, from: Point): number {
  const { at, total } = walkAlong(guide);
  let s = 0,
    nearest = Infinity;
  for (let k = 0; k <= Math.min(total, REACH); k += STEP) {
    const d = between(at(k), from);
    if (d < nearest) {
      nearest = d;
      s = k;
    }
  }
  // Finer than a step, or the arrows would tremble.
  const again = walkAlong(guide),
    here = again.at(s),
    next = again.at(Math.min(total, s + STEP)),
    long = between(here, next);
  if (long < 0.01) return s;
  return clamp(
    s + ((from.x - here.x) * (next.x - here.x) + (from.z - here.z) * (next.z - here.z)) / long,
    Math.max(0, s - STEP),
    Math.min(total, s + STEP),
  );
}
/** Metres from the car to the end of the guide. */
export const metresLeft = (guide: Guide, from: Point): number =>
  guide.length < 2 ? 0 : walkAlong(guide).total - gone(guide, from);

/**
 * Arrows from `from`, which is a place in front of the car that looks to `yaw`, along the guide. They bend back into the lane
 * like a car would, also when the way leads behind the car. They stop `before` metres before the end. `shift` moves all of
 * them along the way: a target that drives away must not pull the arrows with it.
 */
export function layArrows(guide: Guide, from: Point & { yaw: number }, before = 0, shift = 0): Arrow[] {
  if (guide.length < 2) return [];
  const { at, total } = walkAlong(guide);
  let s = gone(guide, from);

  // Counted from the target, the arrows stay where they are while the car drives over them.
  const rest = total - s + shift,
    arrows: Arrow[] = [];
  let { x, z, yaw } = from,
    id = Math.floor(rest / APART),
    due = rest - id * APART;
  for (let done = 0; done < REACH; done += STEP) {
    while (s < total && between(at(s), { x, z }) < AIM) s += STEP;
    const aim = at(Math.min(s, total)),
      far = between(aim, { x, z });
    if (s >= total && far < Math.max(before, STEP)) break;
    const turn = wrapAngle(Math.atan2(aim.x - x, aim.z - z) - yaw);
    yaw += clamp(turn, -STEP / CIRCLE, STEP / CIRCLE);
    if (due < STEP) {
      const size = Math.min(1, (done + due) / 3, (REACH - done - due) / 14);
      arrows.push({ x: x + Math.sin(yaw) * due, z: z + Math.cos(yaw) * due, yaw: wrapAngle(yaw), size, id });
      due += APART;
      id--;
    }
    due -= STEP;
    x += Math.sin(yaw) * STEP;
    z += Math.cos(yaw) * STEP;
  }
  return arrows;
}
/** There are never more than this. */
export const MOST_ARROWS = Math.ceil(REACH / APART) + 1;
