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
export function circlesOf({ x, z, long }: MovingBody): { x: number; z: number }[] {
  return long
    ? [
        { x, z },
        { x: x + long.x, z: z + long.z },
        { x: x - long.x, z: z - long.z },
      ]
    : [{ x, z }];
}

/** Two cars that touch. (nx, nz) points from the other car to the player, `depth` is how far they overlap. */
export interface Contact {
  nx: number;
  nz: number;
  depth: number;
}
