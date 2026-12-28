/** A car as far as people, things and other cars care: a circle that moves. */
export interface MovingBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
}

/** Two cars that touch. (nx, nz) points from the other car to the player, `depth` is how far they overlap. */
export interface Contact {
  nx: number;
  nz: number;
  depth: number;
}
