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
/** The part of a car that is nearest to a place. */
export const nearestTo = (circles: MovingBody[], x: number, z: number): MovingBody =>
  circles.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));

/** Two cars that touch. (nx, nz) points from the other car to the player, `depth` is how far they overlap. */
export interface Contact {
  nx: number;
  nz: number;
  depth: number;
}
