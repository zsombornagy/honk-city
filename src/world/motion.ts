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
