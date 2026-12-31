import { clamp, wrapAngle } from '../../core/math';
import { LANE, type Point } from './grid';
import { NETWORK } from './network';

/** Metres between two arrows. */
const APART = 4.5;
/** As far as arrows lie on the road. */
const REACH = 50;
/** Metres before and after an arrow that decide where it points: that makes corners round. */
const ROUND = 4;
/** No car can turn in a smaller circle, so the arrows do not either. */
const CIRCLE = 4.2;
/** Who turns around aims at a place so far along the lane. More than the circle, or it could go round it for ever. */
const AIM = 6;
const STEP = 0.5;
/** Further from the middle of the road than this, the way to the road is a part of the way. */
const OFF_ROAD = 9;
/** There are never more arrows than this. */
export const MOST_ARROWS = Math.ceil(REACH / APART) + 1;

/** An arrow on the road. `strength` is 0..1: they appear out of nothing in the distance and are gone in front of the car. */
export interface Arrow extends Point {
  yaw: number;
  strength: number;
  /** Counts the arrows from the target, so each one keeps its number while the car drives. */
  id: number;
}

const between = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);

/** The same line, so many metres further to the right, at every point its own. */
export function toTheRight(line: readonly Point[], metres: (i: number) => number): Point[] {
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
      k = even < 0.3 ? 0 : metres(i) / even;
    return { x: p.x + (a.x + b.x) * k, z: p.z + (a.z + b.z) * k };
  });
}

/**
 * The line that arrows follow: the right lane, all the way. It lies still. Where an arrow is depends only on the way and
 * never on the car, or all of them would tremble whenever somebody does not drive exactly along.
 */
export class Guide {
  private readonly ends: number[] = [0];

  /** `middle` has the same points in the middle of the road, for the maps. */
  constructor(
    private readonly points: readonly Point[],
    private readonly middle: readonly Point[] = points,
  ) {
    for (let i = 1; i < points.length; i++) this.ends.push(this.ends[i - 1] + between(points[i - 1], points[i]));
  }
  /** Makes a lane out of a way from `route`, which runs in the middle of the road. */
  static along(path: readonly Point[]): Guide {
    if (path.length < 2) return new Guide([]);
    const from = path[0],
      to = path.at(-1)!,
      start = NETWORK.nearest(from),
      end = NETWORK.nearest(to);
    const middle: Point[] = [start.at];
    for (const p of [...path.slice(1, -1), end.at]) if (between(p, middle.at(-1)!) > 0.5) middle.push(p);
    const last = middle.length - 1,
      known = middle.map((p, i) => (i === 0 ? start.edge.lane : i === last ? end.edge.lane : NETWORK.laneAt(p)));
    // Where roads meet, the narrower one counts.
    const lane = toTheRight(middle, (i) => known[i] ?? Math.min(known[i - 1] ?? LANE, known[i + 1] ?? LANE));
    // Copies, because the car and a thief drive on, and the guide lies still.
    const add = (where: 'unshift' | 'push', { x, z }: Point) => {
      for (const line of [lane, middle]) line[where]({ x, z });
    };
    if (start.d > OFF_ROAD) add('unshift', from);
    if (end.d > OFF_ROAD) add('push', to);
    return new Guide(lane, middle);
  }
  get length() {
    return this.ends.at(-1)!;
  }
  /** The place so many metres from the start. */
  at(s: number): Point {
    const { points, ends } = this;
    let low = 1,
      high = points.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (ends[middle] < s) low = middle + 1;
      else high = middle;
    }
    const a = points[low - 1],
      b = points[low],
      t = clamp((s - ends[low - 1]) / (ends[low] - ends[low - 1] || 1), 0, 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  }
  /** The points in the middle of the road that come after so many metres. */
  after(s: number): Point[] {
    return this.middle.filter((_, i) => this.ends[i] > s);
  }
  /** The direction of the way there, round in corners. */
  yaw(s: number): number {
    const a = this.at(s - ROUND),
      b = this.at(s + ROUND);
    return Math.atan2(b.x - a.x, b.z - a.z);
  }
  /** Where along the guide this place is, and how far beside it. Looks only between two places, because a way may cross itself. */
  nearest(p: Point, from: number, to: number): { s: number; d: number } {
    const { points, ends } = this;
    let best = { s: 0, d: Infinity };
    for (let i = 1; i < points.length; i++) {
      if (ends[i] < from) continue;
      if (ends[i - 1] > to) break;
      const a = points[i - 1],
        b = points[i],
        long = ends[i] - ends[i - 1];
      if (!long) continue;
      const along = ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / long,
        s = clamp(ends[i - 1] + along, Math.max(from, ends[i - 1]), Math.min(to, ends[i])),
        d = between(p, this.at(s));
      if (d < best.d) best = { s, d };
    }
    return best;
  }
  /** Arrows that begin so many metres from the start and end `before` metres before the end. `shift` moves them along. */
  arrows(from: number, before: number, shift = 0): Arrow[] {
    const all: Arrow[] = [];
    if (this.points.length < 2) return all;
    const { length } = this,
      last = Math.min(from + REACH, length - before);
    // Counted from the target, so that a new way with the same end has the same arrows.
    for (let id = Math.floor((length + shift - from) / APART); ; id--) {
      const s = length + shift - id * APART;
      if (s > last) return all;
      const a = this.at(s - ROUND),
        b = this.at(s),
        c = this.at(s + ROUND);
      all.push({
        x: (a.x + 2 * b.x + c.x) / 4,
        z: (a.z + 2 * b.z + c.z) / 4,
        yaw: this.yaw(s),
        strength: clamp(Math.min((s - from) / 3, (from + REACH - s) / 14), 0, 1),
        id,
      });
    }
  }
  /** Arrows from a car that looks the wrong way, around and back into the lane like a car would drive. */
  turnBack(from: Point & { yaw: number }, start: number, before: number): Arrow[] {
    const all: Arrow[] = [];
    let { x, z, yaw } = from,
      s = start,
      due = 0;
    for (let done = 0; done < REACH; done += STEP) {
      while (s < this.length && between(this.at(s), { x, z }) < AIM) s += STEP;
      const aim = this.at(Math.min(s, this.length)),
        far = between(aim, { x, z });
      if (s >= this.length && far < Math.max(before, STEP)) break;
      yaw += clamp(wrapAngle(Math.atan2(aim.x - x, aim.z - z) - yaw), -STEP / CIRCLE, STEP / CIRCLE);
      if (done >= due) {
        all.push({ x, z, yaw: wrapAngle(yaw), strength: clamp((REACH - done) / 14, 0, 1), id: -all.length });
        due += APART;
      }
      x += Math.sin(yaw) * STEP;
      z += Math.cos(yaw) * STEP;
    }
    return all;
  }
}
