import { type Contact, type MovingBody, outlineOf } from '../../world/motion';

/** The car of a player, as far as the others can bump into it. */
export interface Bumper extends MovingBody {
  mass: number;
}
/** Of a short car, `outlineOf` only knows the middle. Here a nose would then be two metres inside of the other car, so every car has a length. */
export function bumperOf(
  spec: { length: number; width: number; mass: number },
  at: Parameters<typeof outlineOf>[1],
): Bumper {
  const body = outlineOf(spec, at),
    reach = spec.length / 2 - body.r;
  return { ...body, long: { x: Math.sin(at.yaw) * reach, z: Math.cos(at.yaw) * reach }, mass: spec.mass };
}
/** Cars bounce a little. */
const BOUNCE = 1.35;
/** One car on the bridge and one below it do not touch, in metres. */
const LEVEL = 2;
/**
 * From here on, in metres, two cars stand inside of each other, for example on the same spot after a jump on the map. Two computers see the cars a little differently, so with less than this neither side counts as the nearer one.
 */
const INSIDE = 0.3;
/**
 * From this speed on, in m/s, two cars that are deep in each other have not stood there before: they have come so far since the last picture. On a slow
 * computer that is more than two metres.
 */
const FAST = 8;
/** So far, in metres, and in such steps, one looks back to where they have met. */
const BACK = 5,
  STEP = 0.25;
/** Less than a hair, in metres. It is only what is left over from calculating, and a car that was just pushed out would touch for ever. */
const TOUCH = 1e-6;

export interface Flat {
  x: number;
  z: number;
}
const NOTHING: Flat = { x: 0, z: 0 };
const dot = (a: Flat, b: Flat) => a.x * b.x + a.z * b.z;
const clip = (v: number) => Math.max(-1, Math.min(1, v));

/** The shortest way from any point of one middle line to any point of the other. `c` leads from the middle of `b` to that of `a`. */
function between(c: Flat, a: Flat, b: Flat): Flat {
  const from = (s: number, t: number): Flat => ({ x: c.x + a.x * s - b.x * t, z: c.z + a.z * s - b.z * t }),
    aa = dot(a, a) || 1,
    bb = dot(b, b) || 1,
    cross = a.x * b.z - a.z * b.x;
  if (Math.abs(cross) > 1e-9) {
    const s = (b.x * c.z - b.z * c.x) / cross,
      t = (a.x * c.z - a.z * c.x) / cross;
    if (Math.abs(s) <= 1 && Math.abs(t) <= 1) return NOTHING;
  }
  // They do not cross, so the shortest way begins or ends at one of the four ends.
  const ways = [1, -1].flatMap((end) => [
    from(end, clip((dot(c, b) + end * dot(a, b)) / bb)),
    from(clip((end * dot(a, b) - dot(c, a)) / aa), end),
  ]);
  return ways.reduce((p, q) => (dot(q, q) < dot(p, p) ? q : p));
}

/**
 * A crash at full speed. Seen from here the cars are already in each other, and the shortest way out would be to the side: they would slip past
 * each other without a scratch. So this goes back along the way they came, to the place where they have only just touched.
 */
function whereTheyMet(c: Flat, a: Flat, b: Flat, v: Flat, reach: number, before?: Flat): Contact | undefined {
  const speed = Math.hypot(v.x, v.z);
  if (speed < FAST) return undefined;
  const x = v.x / speed,
    z = v.z / speed;
  let most = BACK;
  if (dot(c, v) >= 0) {
    // Either their middles have passed each other since the last look, or they part already, and going back would lead right through each other. Only
    // those who came nearer at the last look and did not touch have crashed.
    if (!before || dot(before, v) >= 0) return undefined;
    const last = between(before, a, b);
    most = Math.hypot(c.x - before.x, c.z - before.z);
    if (Math.hypot(last.x, last.z) < reach) return undefined;
  }
  for (let back = STEP; back <= most; back += STEP) {
    const way = between({ x: c.x - x * back, z: c.z - z * back }, a, b),
      d = Math.hypot(way.x, way.z);
    if (d < reach / 2) continue;
    const nx = way.x / d,
      nz = way.z / d;
    return { nx, nz, depth: reach - d + back * Math.max(0, -(x * nx + z * nz)) };
  }
  return undefined;
}

/**
 * Which way `low`, the car with the lower number, has to go, and how far. The other one goes the other way. Both computers calculate it for
 * the same two cars in the same order, so they come to the same answer.
 *
 * A car is everything that is nearer than its radius to its middle line: a box with round ends. An earlier version had three circles for each car. A long bus
 * then got caught between the circles of another one and never came out.
 */
function wayOut(low: Bumper, high: Bumper, before?: Flat): Contact | undefined {
  const c = { x: low.x - high.x, z: low.z - high.z },
    [a, b] = [low.long ?? NOTHING, high.long ?? NOTHING],
    reach = low.r + high.r,
    way = between(c, a, b),
    d = Math.hypot(way.x, way.z);
  if (d >= reach - TOUCH) return undefined;
  if (d < reach / 2) {
    const met = whereTheyMet(c, a, b, { x: low.vx - high.vx, z: low.vz - high.vz }, reach, before);
    if (met) return met;
  }
  if (d > INSIDE) return { nx: way.x / d, nz: way.z / d, depth: reach - d };
  // Inside of each other: out to the side of one of them, whichever is nearer. With no real difference it is the side of `low`.
  let best: Contact | undefined;
  for (const { x, z } of [a, b]) {
    const long = Math.hypot(x, z),
      n = long ? { x: z / long, z: -x / long } : { x: 1, z: 0 },
      off = dot(c, n),
      depth = reach + Math.abs(dot(a, n)) + Math.abs(dot(b, n)) - Math.abs(off),
      side = off < -INSIDE ? -1 : 1;
    if (!best || depth < best.depth - INSIDE) best = { nx: n.x * side, nz: n.z * side, depth };
  }
  return best;
}

/** Slower than this, in m/s, nobody has jumped. */
const FALLS = 2.5;
/** Somebody comes down on the roof of somebody else. */
export const landsOn = (
  me: { x: number; y: number; z: number; vy: number; airborne: boolean },
  other: { x: number; y: number; z: number },
): boolean =>
  me.airborne &&
  me.vy < -FALLS &&
  me.y - other.y > 0.7 &&
  me.y - other.y < 2.6 &&
  Math.hypot(me.x - other.x, me.z - other.z) < 2.2;

export interface PlayerContact extends Contact {
  /** How fast they hit each other; less than nothing when they part already. */
  speed: number;
  /** What the crash adds to the speed of each of them. */
  mine: { vx: number; vz: number };
  theirs: { vx: number; vz: number };
}

/**
 * Where the cars of two players touch: (nx, nz) points from the other one to the own car. Both computers calculate this for the same two
 * cars and come to the same end, and each of them moves only its own car. `lower`: the own number is the lower one. `before`: the
 * way from the other one to the own one at the last look.
 */
export function playersTouch(mine: Bumper, other: Bumper, lower = true, before?: Flat): PlayerContact | undefined {
  if (Math.abs(mine.y - other.y) > LEVEL) return undefined;
  const out = lower ? wayOut(mine, other, before) : wayOut(other, mine, before && { x: -before.x, z: -before.z });
  if (!out) return undefined;
  const nx = lower ? out.nx : -out.nx,
    nz = lower ? out.nz : -out.nz,
    speed = -((mine.vx - other.vx) * nx + (mine.vz - other.vz) * nz),
    force = (Math.max(0, speed) * BOUNCE) / (mine.mass + other.mass),
    push = (mass: number) => ({ vx: nx * force * mass, vz: nz * force * mass });
  return { nx, nz, depth: out.depth, speed, mine: push(other.mass), theirs: push(-mine.mass) };
}
