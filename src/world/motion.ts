/** A car as far as people, things and other cars care: a circle that moves. */
export interface MovingBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  /** Only long cars: from the middle to a second circle at the nose. A third one is at the tail. */
  long?: { x: number; z: number };
}
/** The circles that a body is made of. */
export function circlesOf(body: MovingBody): MovingBody[] {
  const { x, z, long } = body;
  if (!long) return [body];
  return [0, 1, -1].map((end) => ({ ...body, x: x + long.x * end, z: z + long.z * end, long: undefined }));
}
/** Longer cars than this, in metres, need more than one circle for their shape. */
const LONG = 5;
/** What others can touch of a car. A bus is more than its middle. */
export function outlineOf(
  { length, width }: { length: number; width: number },
  { x, y, z, vx, vz, yaw }: Omit<MovingBody, 'r' | 'long'> & { yaw: number },
): MovingBody {
  const r = width * 0.6,
    reach = length / 2 - r;
  return {
    x,
    y,
    z,
    vx,
    vz,
    r,
    long: length > LONG ? { x: Math.sin(yaw) * reach, z: Math.cos(yaw) * reach } : undefined,
  };
}
/** The whole car from bumper to bumper, as somebody sees it who looks from the side. `outlineOf` is a single circle for most cars, which is enough to bump into them. */
export function wholeOf(
  { length, width }: { length: number; width: number },
  { x, y, z, vx, vz, yaw }: Omit<MovingBody, 'r' | 'long'> & { yaw: number },
): MovingBody {
  const r = width / 2,
    reach = length / 2 - r;
  return { x, y, z, vx, vz, r, long: { x: Math.sin(yaw) * reach, z: Math.cos(yaw) * reach } };
}
/** Metres of air between two bodies, whichever way they stand. Less than nothing when they touch. */
export function gapBetween(a: MovingBody, b: MovingBody): number {
  const gaps = circlesOf(a).flatMap((p) => circlesOf(b).map((q) => Math.hypot(p.x - q.x, p.z - q.z) - p.r - q.r));
  return Math.min(...gaps);
}
/** The part of a car that is nearest to a place. */
export const nearestTo = (circles: MovingBody[], x: number, z: number): MovingBody =>
  circles.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));

/** Two cars that touch. (nx, nz) points from the other car to the player, `depth` is how far they overlap. */
export interface Contact {
  nx: number;
  nz: number;
  depth: number;
}
/** Where a body is deepest in a car, which others feel as two circles. `end` is 1 for its front and -1 for its tail, and `x`, `z` is the way from the middle of that circle. */
export function deepestTouch(
  body: MovingBody,
  { length, width }: { length: number; width: number },
  { x, z, yaw }: { x: number; z: number; yaw: number },
): (Contact & { end: 1 | -1; x: number; z: number }) | undefined {
  let best: (Contact & { end: 1 | -1; x: number; z: number }) | undefined;
  for (const circle of circlesOf(body))
    for (const end of [-1, 1] as const) {
      const dx = circle.x - (x + Math.sin(yaw) * end * length * 0.25),
        dz = circle.z - (z + Math.cos(yaw) * end * length * 0.25),
        far = Math.hypot(dx, dz) || 0.01,
        depth = body.r + width * 0.6 - far;
      if (depth > 0 && (!best || depth > best.depth)) best = { nx: dx / far, nz: dz / far, depth, end, x: dx, z: dz };
    }
  return best;
}
